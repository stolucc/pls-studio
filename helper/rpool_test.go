// R pool tests. The bridge checks run everywhere; the worker tests need
// Rscript (with jsonlite) and are skipped without it.

package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"testing"
	"time"
)

// The embedded bridge must be byte-identical to the app's (src/rengine/R):
// run `make sync-r` after changing the R code.
func TestBridge_InSyncWithApp(t *testing.T) {
	app, _ := filepath.Glob("../src/rengine/R/*.R")
	if len(app) == 0 {
		t.Skip("app sources not found")
	}
	var names []string
	for _, f := range app {
		names = append(names, filepath.Base(f))
	}
	sort.Strings(names)
	if fmt.Sprint(names) != fmt.Sprint(bridgeFiles()) {
		t.Fatalf("bridge files differ: app %v, helper %v", names, bridgeFiles())
	}
	h := sha256.New()
	for _, n := range names {
		data, err := os.ReadFile(filepath.Join("../src/rengine/R", n))
		if err != nil {
			t.Fatal(err)
		}
		embedded, _ := bridgeFS.ReadFile("rsrc/" + n)
		if string(embedded) != string(data) {
			t.Errorf("%s differs from the app's copy: run make sync-r", n)
		}
		fmt.Fprintf(h, "%s\n%s\n", strings.TrimSuffix(n, ".R"), data)
	}
	if got := hex.EncodeToString(h.Sum(nil)); got != bridgeHash() {
		t.Errorf("bridgeHash = %s, want %s", bridgeHash(), got)
	}
}

// The packages `setup` installs are those the app's bridge uses.
func TestRequiredPackages_MatchApp(t *testing.T) {
	src, err := os.ReadFile("../src/rengine/bridge.ts")
	if err != nil {
		t.Skip("app sources not found")
	}
	s := string(src)
	block := s[strings.Index(s, "export const R_PACKAGES"):strings.Index(s, "} as const;")]
	set := map[string]bool{}
	for _, m := range regexp.MustCompile(`'([A-Za-z][A-Za-z0-9.]*)'`).FindAllStringSubmatch(block, -1) {
		set[m[1]] = true
	}
	var want []string
	for k := range set {
		want = append(want, k)
	}
	sort.Strings(want)
	got := requiredPackages()
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Errorf("r/packages.txt = %v, want %v", got, want)
	}
}

func TestCallRequest_Validate(t *testing.T) {
	ok := callRequest{ID: "a-1", Fn: "ps_pls", Req: `{"x":1}`, Packages: []string{"cSEM", "data.table"}}
	if err := ok.validate(); err != nil {
		t.Fatalf("valid request rejected: %v", err)
	}
	bad := []callRequest{
		{ID: "a b", Fn: "ps_pls", Req: "{}"},
		{ID: "", Fn: "ps_pls", Req: "{}"},
		{ID: "a", Fn: "system", Req: "{}"},
		{ID: "a", Fn: "ps_pls(1); system", Req: "{}"},
		{ID: "a", Fn: "PS_pls", Req: "{}"},
		{ID: "a", Fn: "ps_pls", Req: "not json"},
		{ID: "a", Fn: "ps_pls", Req: "{}", Packages: []string{"cSEM; system('x')"}},
		{ID: "a", Fn: "ps_pls", Req: "{}", Packages: make([]string, 40)},
	}
	for i, b := range bad {
		if b.validate() == nil {
			t.Errorf("case %d accepted: %+v", i, b)
		}
	}
}

func testPool(t *testing.T, workers int) *rPool {
	t.Helper()
	if _, err := exec.LookPath("Rscript"); err != nil {
		t.Skip("Rscript not available")
	}
	if exec.Command("Rscript", "-e", "stopifnot(requireNamespace('jsonlite', quietly = TRUE))").Run() != nil {
		t.Skip("jsonlite not installed")
	}
	p, err := newRPool(&config{RWorkers: workers}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := p.status(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(p.close)
	return p
}

// A necessary condition analysis needs base R only (no packages).
func ncaRequest(perm int) string { return ncaRequestN(60, perm) }

func ncaRequestN(n, perm int) string {
	x, y := make([]float64, n), make([]float64, n)
	for i := range x {
		x[i] = float64(i % 10)
		y[i] = float64((i*7)%10) * x[i] / 9
	}
	b, _ := json.Marshal(map[string]any{"data": map[string]any{"names": []string{"x", "y"}, "cols": [][]float64{x, y}}, "x": []string{"x"}, "y": "y", "permutations": perm, "missing": "casewise"})
	return string(b)
}

func TestRPool_RunsBridgeFunctionsAndReportsErrors(t *testing.T) {
	p := testPool(t, 2)
	ctx := context.Background()
	rep, err := p.call(ctx, &callRequest{ID: "nca", Fn: "ps_nca", Req: ncaRequest(0)})
	if err != nil || !rep.OK {
		t.Fatalf("ps_nca: %v %+v", err, rep)
	}
	var out struct {
		Y          string `json:"y"`
		Conditions []struct {
			CeFdh float64 `json:"ceFdh"`
		} `json:"conditions"`
	}
	if err := json.Unmarshal([]byte(rep.Result), &out); err != nil || out.Y != "y" || len(out.Conditions) != 1 {
		t.Fatalf("unexpected result %s (%v)", rep.Result[:min(200, len(rep.Result))], err)
	}
	// Exported scripts come back as text.
	exp, err := p.call(ctx, &callRequest{ID: "nca-x", Fn: "ps_nca", Req: ncaRequest(0), Export: true})
	if err != nil || !exp.OK || !strings.Contains(exp.Result, "nca_peers <- function") {
		t.Fatalf("export: %v %+v", err, exp)
	}
	// An R error (invalid request) is reported, and the worker stays usable.
	bad, err := p.call(ctx, &callRequest{ID: "bad", Fn: "ps_nca", Req: `{"x":["y"],"y":"y"}`})
	if err != nil || bad.OK || bad.Kind != "r_error" || bad.Message == "" {
		t.Fatalf("R error: %v %+v", err, bad)
	}
	// Only the bridge's entry points can be called: not unknown names, and not
	// internal helpers (ps_run evaluates its argument as R code).
	for _, fn := range []string{"ps_nope", "ps_helper_callable_not", "ps_run", "ps_json", "ps_script", "ps_expr", "ps_validate"} {
		r, err := p.call(ctx, &callRequest{ID: "u", Fn: fn, Req: "{}"})
		if err != nil || r.OK || r.Kind != "bad_request" {
			t.Fatalf("%s: %v %+v", fn, err, r)
		}
	}
	// Missing packages are named, not loaded.
	miss, err := p.call(ctx, &callRequest{ID: "m", Fn: "ps_nca", Req: ncaRequest(0), Packages: []string{"jsonlite", "notAPackage123"}})
	if err != nil || miss.Kind != "missing_packages" || len(miss.Packages) != 1 || miss.Packages[0] != "notAPackage123" {
		t.Fatalf("missing package: %v %+v", err, miss)
	}
	// Package versions.
	v, err := p.call(ctx, &callRequest{ID: "v", Fn: "ps_helper_packages", Req: "{}", Packages: []string{"jsonlite", "notAPackage123"}})
	if err != nil || v.Versions["jsonlite"] == nil || v.Versions["notAPackage123"] != nil {
		t.Fatalf("versions: %v %+v", err, v)
	}
}

func TestRPool_CancelKillsAndReplacesWorker(t *testing.T) {
	p := testPool(t, 1)
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		_, err := p.call(ctx, &callRequest{ID: "long", Fn: "ps_nca", Req: ncaRequestN(5000, 20000)})
		done <- err
	}()
	time.Sleep(1500 * time.Millisecond)
	cancel()
	select {
	case err := <-done:
		if err != errCancelled {
			t.Fatalf("expected errCancelled, got %v", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("cancel did not stop the calculation")
	}
	// The replacement worker answers.
	ctx2, cancel2 := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel2()
	rep, err := p.call(ctx2, &callRequest{ID: "after", Fn: "ps_nca", Req: ncaRequest(0)})
	if err != nil || !rep.OK {
		t.Fatalf("after cancel: %v %+v", err, rep)
	}
}

func TestRPool_ParallelCallsUseAllWorkers(t *testing.T) {
	p := testPool(t, 3)
	ctx := context.Background()
	errs := make(chan error, 6)
	for i := 0; i < 6; i++ {
		go func(i int) {
			rep, err := p.call(ctx, &callRequest{ID: fmt.Sprintf("p%d", i), Fn: "ps_nca", Req: ncaRequest(200)})
			if err != nil || !rep.OK {
				errs <- fmt.Errorf("call %d: %v %+v", i, err, rep)
				return
			}
			errs <- nil
		}(i)
	}
	for i := 0; i < 6; i++ {
		if err := <-errs; err != nil {
			t.Fatal(err)
		}
	}
}

// setup uses CRAN's binaries for the installed R (no compiling), reinstalls
// packages built for another R before loading anything, and names the
// packages that still fail, with R's reason.
func TestSetupRCode(t *testing.T) {
	for _, want := range []string{`install.packages.compile.from.source = "never"`, `lib = lib`, `Could not load `, `quit(status = 1)`,
		// packages built for another R are reinstalled before anything is loaded (loading them can crash R)
		`installed.packages(lib.loc = lib, fields = "Built"`, `built for another version of R`, `remove.packages(left, lib = lib)`} {
		if !strings.Contains(setupRCode, want) {
			t.Errorf("setup R code lacks %q", want)
		}
	}
	if _, err := exec.LookPath("Rscript"); err != nil {
		t.Skip("Rscript not available")
	}
	// The code parses as R.
	if out, err := exec.Command("Rscript", "--vanilla", "-e", "invisible(parse(text = commandArgs(TRUE)[1]))", setupRCode).CombinedOutput(); err != nil {
		t.Fatalf("setup code does not parse: %v %s", err, out)
	}
}

// A cSEM bootstrap through the helper on several cores of one R process
// (cSEM's multicore plan) gives exactly the single-core results.
func TestRPool_CSEMMulticoreBootstrapIsIdentical(t *testing.T) {
	p := testPool(t, 1)
	if exec.Command("Rscript", "-e", "stopifnot(requireNamespace('cSEM', quietly = TRUE))").Run() != nil {
		t.Skip("cSEM not installed")
	}
	req := multicoreRequest
	ctx := context.Background()
	one, err := p.call(ctx, &callRequest{ID: "c1", Fn: "ps_pls_boot", Req: req(1)})
	if err != nil || !one.OK {
		t.Fatalf("1 core: %v %+v", err, one)
	}
	four, err := p.call(ctx, &callRequest{ID: "c4", Fn: "ps_pls_boot", Req: req(4)})
	if err != nil || !four.OK {
		t.Fatalf("4 cores: %v %+v", err, four)
	}
	if one.Result != four.Result {
		t.Fatalf("results differ:\n1: %.300s\n4: %.300s", one.Result, four.Result)
	}
	script, err := p.call(ctx, &callRequest{ID: "c4x", Fn: "ps_pls_boot", Req: req(4), Export: true})
	if err != nil || !strings.Contains(script.Result, "cores <- 4") {
		t.Fatalf("script: %v", err)
	}
}

// Cancelling a multicore cSEM bootstrap kills the forked R processes too, and
// the pool keeps serving (a replacement worker starts).
func TestRPool_CancelKillsForkedChildren(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("process groups: unix")
	}
	p := testPool(t, 1)
	if exec.Command("Rscript", "-e", "stopifnot(requireNamespace('cSEM', quietly = TRUE))").Run() != nil {
		t.Skip("cSEM not installed")
	}
	var w *rWorker
	select {
	case w = <-p.free:
		p.free <- w
	default:
		t.Fatal("no free worker")
	}
	pgid := w.cmd.Process.Pid
	req := strings.Replace(multicoreRequest(4), `"samples":300`, `"samples":200000`, 1)
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { _, err := p.call(ctx, &callRequest{ID: "big", Fn: "ps_pls_boot", Req: req}); done <- err }()
	// Wait until the bootstrap has forked its workers.
	deadline := time.Now().Add(30 * time.Second)
	for time.Now().Before(deadline) && countGroup(pgid) < 3 {
		time.Sleep(200 * time.Millisecond)
	}
	if n := countGroup(pgid); n < 3 {
		t.Fatalf("expected forked R processes, found %d in the group", n)
	}
	cancel()
	if err := <-done; err != errCancelled {
		t.Fatalf("cancel: %v", err)
	}
	time.Sleep(time.Second)
	if n := countGroup(pgid); n != 0 {
		t.Fatalf("%d R processes left after cancelling", n)
	}
	ctx2, cancel2 := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel2()
	if rep, err := p.call(ctx2, &callRequest{ID: "after", Fn: "ps_nca", Req: ncaRequest(0)}); err != nil || !rep.OK {
		t.Fatalf("after cancel: %v %+v", err, rep)
	}
	if _, live, err := p.status(); live != 1 || err != nil {
		t.Fatalf("status after replacement: %d %v", live, err)
	}
}

// countGroup counts the processes of a process group (ps; unix).
func countGroup(pgid int) int {
	out, _ := exec.Command("ps", "-A", "-o", "pgid=").Output()
	n := 0
	for _, f := range strings.Fields(string(out)) {
		if f == strconv.Itoa(pgid) {
			n++
		}
	}
	return n
}

// multicoreRequest: a two-construct cSEM bootstrap (300 samples) on `cores` cores.
func multicoreRequest(cores int) string {
	items := func(pre string) []string { return []string{pre + "1", pre + "2", pre + "3"} }
	cols := map[string][]float64{}
	names := []string{}
	for _, pre := range []string{"x", "y"} {
		for _, n := range items(pre) {
			names = append(names, n)
			v := make([]float64, 120)
			for i := range v {
				f := float64((i*7919+len(n)*31)%97) / 97
				if pre == "y" {
					f = 0.6*float64((i*7919+31)%97)/97 + 0.4*float64((i*104729+len(n)*17)%89)/89
				}
				v[i] = f
			}
			cols[n] = v
		}
	}
	data := [][]float64{}
	for _, n := range names {
		data = append(data, cols[n])
	}
	b, _ := json.Marshal(map[string]any{"kind": "pls", "package": "cSEM", "missing": "casewise",
		"options": map[string]any{"scheme": "path", "consistent": false, "tolerance": 1e-7, "maxIter": 300, "approach": "PLS-PM"},
		"data":    map[string]any{"names": names, "cols": data},
		"model": map[string]any{"constructs": []map[string]any{{"name": "X", "type": "factor", "mode": "A", "indicators": items("x")}, {"name": "Y", "type": "factor", "mode": "A", "indicators": items("y")}},
			"paths": []map[string]any{{"from": "X", "to": "Y"}}, "moderations": []any{}},
		"boot": map[string]any{"samples": 300, "seed": 5, "confidence": 0.95}, "cores": cores})
	return string(b)
}

// The system cleans its temporary folder of old files while a helper keeps running: a worker started afterwards
// (here: the replacement of a cancelled one) still gets the bridge.
func TestRPool_ReplacementWorkerSurvivesTempCleanup(t *testing.T) {
	p := testPool(t, 1)
	if err := os.RemoveAll(p.dir); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		_, err := p.call(ctx, &callRequest{ID: "long", Fn: "ps_nca", Req: ncaRequestN(5000, 20000)})
		done <- err
	}()
	time.Sleep(1500 * time.Millisecond)
	cancel()
	if err := <-done; err != errCancelled {
		t.Fatalf("expected errCancelled, got %v", err)
	}
	ctx2, cancel2 := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel2()
	rep, err := p.call(ctx2, &callRequest{ID: "after", Fn: "ps_nca", Req: ncaRequest(0)})
	if err != nil || !rep.OK {
		t.Fatalf("after the cleanup: %v %+v", err, rep)
	}
}

// fakeRWorker speaks the R worker's protocol (r/worker.R) without R. Its
// replies do not start a new line: ps_noisy writes text without a newline
// before its reply, as a child process or compiled code may; ps_mute never
// answers; ps_slowdie ends the process. While the file named by
// FAKE_R_BROKEN exists, a worker does not start.
const fakeRWorker = `import json, os, sys, time
MARK = "\x1ePSH\x1e"
def reply(o):
    sys.stdout.write(MARK + json.dumps(o) + "\n"); sys.stdout.flush()
broken = os.environ.get("FAKE_R_BROKEN", "")
if broken and os.path.exists(broken):
    reply({"ready": False, "message": "R is broken"}); sys.exit(1)
reply({"ready": True, "r": "fake R"})
for line in sys.stdin:
    req = json.loads(line)
    fn = req.get("fn")
    if fn == "ps_mute":
        continue
    if fn == "ps_slowdie":
        time.sleep(0.3)
        sys.exit(3)
    if fn == "ps_noisy":
        sys.stdout.write("output without a newline ")
    reply({"id": req["id"], "ok": True, "result": "{}"})
`

// fakeRPool starts a pool of `workers` fake R workers (the configured "Rscript" runs fakeRWorker).
func fakeRPool(t *testing.T, workers int) *rPool {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("the fake Rscript is a shell script")
	}
	py := python3(t)
	dir := t.TempDir()
	worker := filepath.Join(dir, "fake_worker.py")
	if err := os.WriteFile(worker, []byte(fakeRWorker), 0o600); err != nil {
		t.Fatal(err)
	}
	script := filepath.Join(dir, "Rscript")
	if err := os.WriteFile(script, []byte("#!/bin/sh\nexec '"+py+"' -I '"+worker+"' \"$@\"\n"), 0o700); err != nil {
		t.Fatal(err)
	}
	p, err := newRPool(&config{Rscript: script, RWorkers: workers}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := p.status(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(p.close)
	return p
}

func TestReplyIn(t *testing.T) {
	for _, c := range []struct {
		line, reply string
		ok          bool
	}{
		{replyMark + `{"id":"a"}`, `{"id":"a"}`, true},
		{`child output` + replyMark + `{"id":"a"}`, `{"id":"a"}`, true},
		{`stray ` + replyMark + ` more` + replyMark + `{"id":"a"}`, `{"id":"a"}`, true},
		{`ordinary output`, ``, false},
		{``, ``, false},
	} {
		reply, ok := replyIn(c.line)
		if reply != c.reply || ok != c.ok {
			t.Errorf("replyIn(%q) = %q, %v; want %q, %v", c.line, reply, ok, c.reply, c.ok)
		}
	}
}

// A reply after output that did not end its line is still read (it used to be dropped, and the call waited forever).
func TestRPool_ReadsAReplyAfterUnterminatedOutput(t *testing.T) {
	p := fakeRPool(t, 1)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	rep, err := p.call(ctx, &callRequest{ID: "n1", Fn: "ps_noisy", Req: "{}"})
	if err != nil || !rep.OK || rep.ID != "n1" {
		t.Fatalf("noisy call: %+v %v", rep, err)
	}
}

// A worker that stops answering does not hold the call (and its worker) forever.
func TestRPool_GivesUpOnAWorkerThatStopsAnswering(t *testing.T) {
	p := fakeRPool(t, 1)
	p.callTimeout = 300 * time.Millisecond
	done := make(chan error, 1)
	go func() {
		_, err := p.call(context.Background(), &callRequest{ID: "m1", Fn: "ps_mute", Req: "{}"})
		done <- err
	}()
	select {
	case err := <-done:
		if !errors.Is(err, errNoReply) {
			t.Fatalf("want errNoReply, got %v", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("the call still waits for a worker that does not answer")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if rep, err := p.call(ctx, &callRequest{ID: "m2", Fn: "ps_ok", Req: "{}"}); err != nil || !rep.OK {
		t.Fatalf("after the replacement: %+v %v", rep, err)
	}
}

// When the last worker dies and cannot be restarted, the calls waiting for a worker get an error instead of
// waiting forever; once R works again, a later call starts a worker.
func TestRPool_WaitersWakeWhenThePoolEmptiesAndItRecovers(t *testing.T) {
	broken := filepath.Join(t.TempDir(), "broken")
	t.Setenv("FAKE_R_BROKEN", broken)
	p := fakeRPool(t, 1)
	p.restartBackoff = 10 * time.Millisecond
	p.recoveryInterval = 200 * time.Millisecond
	if err := os.WriteFile(broken, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	dying := make(chan error, 1)
	go func() {
		_, err := p.call(context.Background(), &callRequest{ID: "d1", Fn: "ps_slowdie", Req: "{}"})
		dying <- err
	}()
	time.Sleep(100 * time.Millisecond) // (the worker is busy: the next call waits for it)
	waiting := make(chan error, 1)
	go func() {
		_, err := p.call(context.Background(), &callRequest{ID: "w1", Fn: "ps_ok", Req: "{}"})
		waiting <- err
	}()
	if err := <-dying; err == nil {
		t.Fatal("the dying call succeeded")
	}
	select {
	case err := <-waiting:
		if err == nil || !strings.Contains(err.Error(), "R is broken") {
			t.Fatalf("want the start error, got %v", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("the waiting call still waits although no worker is left")
	}
	if _, live, err := p.status(); live != 0 || err == nil {
		t.Fatalf("status: %d workers, %v", live, err)
	}
	if err := os.Remove(broken); err != nil {
		t.Fatal(err)
	}
	time.Sleep(p.recoveryInterval)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if rep, err := p.call(ctx, &callRequest{ID: "r1", Fn: "ps_ok", Req: "{}"}); err != nil || !rep.OK {
		t.Fatalf("after R works again: %+v %v", rep, err)
	}
	if _, live, err := p.status(); live != 1 || err != nil {
		t.Fatalf("status after recovering: %d workers, %v", live, err)
	}
}

// worker.R starts each reply on a line of its own, so output a child process wrote without a newline does not
// hide the reply's mark (for readers that look for it at the start of a line).
func TestWorkerR_ReplyStartsOnItsOwnLine(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("printf: unix")
	}
	if _, err := exec.LookPath("Rscript"); err != nil {
		t.Skip("Rscript not available")
	}
	if exec.Command("Rscript", "-e", "stopifnot(requireNamespace('jsonlite', quietly = TRUE))").Run() != nil {
		t.Skip("jsonlite not installed")
	}
	dir := t.TempDir()
	bridge := `ps_call <- function(fn, req_json, export = FALSE) get(fn)(req_json)
ps_noisy <- function(req_json) { system("printf 'child output'"); "{}" }
`
	if err := os.WriteFile(filepath.Join(dir, "common.R"), []byte(bridge), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "worker.R.txt"), workerR, 0o600); err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command("Rscript", "--vanilla", filepath.Join(dir, "worker.R.txt"), dir)
	cmd.Stdin = strings.NewReader(`{"id":"n1","fn":"ps_noisy","req":"{}"}` + "\n")
	out, err := cmd.Output()
	if err != nil {
		t.Fatalf("worker: %v\n%s", err, out)
	}
	if !strings.Contains(string(out), "child output") {
		t.Fatalf("the child's output is missing (the test checks nothing): %q", out)
	}
	for _, line := range strings.Split(string(out), "\n") {
		if strings.HasPrefix(line, replyMark) && strings.Contains(line, `"id":"n1"`) {
			return
		}
	}
	t.Fatalf("no reply line starts with the mark: %q", out)
}
