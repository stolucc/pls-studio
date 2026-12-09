// Every entry point the R workers can be asked to run must be in the corpus of
// bridge calls that the injection check (injection_test.go,
// scripts/security/replay-injection.R) replays with payloads in every string
// and number: an entry point missing from it is never checked.
//
// The entry points are found as r/worker.R finds them: the ps_* functions of
// the bridge whose first argument is req_json. Here that is read from the
// sources (top-level `ps_x <- function(req_json`), so the test needs no R.

package main

import (
	"bufio"
	"encoding/json"
	"os"
	"regexp"
	"sort"
	"strings"
	"testing"
)

// corpusExempt lists entry points that genuinely take no user strings, so the
// injection check has nothing to replace in their requests. Each needs a
// comment saying why. Do not add an entry point here because recording a
// corpus call for it is inconvenient.
var corpusExempt = map[string]string{
	// (none yet)
}

var (
	entryPointDef = regexp.MustCompile(`(?m)^(ps_[a-z0-9_]+)\s*(?:<-|=)\s*function\s*\(\s*req_json\b`)
	// Definitions the pattern above cannot read: an entry point made by aliasing or assign() would be callable
	// (worker.R looks at the functions, not the source) but not listed.
	entryPointIndirect = regexp.MustCompile(`(?m)^(ps_[a-z0-9_]+)\s*(?:<-|=)\s*[A-Za-z_.][A-Za-z0-9_.:]*\s*$|assign\(\s*["']ps_`)
)

func bridgeEntryPoints(t *testing.T) []string {
	t.Helper()
	seen := map[string]bool{}
	for _, f := range bridgeFiles() {
		src, err := bridgeFS.ReadFile("rsrc/" + f)
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range entryPointDef.FindAllStringSubmatch(string(src), -1) {
			seen[m[1]] = true
		}
		if m := entryPointIndirect.FindString(string(src)); m != "" {
			t.Errorf("%s: %q defines a ps_* function this test cannot see as an entry point; define it with function(req_json, ...)", f, m)
		}
	}
	var names []string
	for n := range seen {
		names = append(names, n)
	}
	sort.Strings(names)
	return names
}

func TestBridge_EveryEntryPointIsInTheInjectionCorpus(t *testing.T) {
	file, err := os.Open("../scripts/security/corpus.jsonl")
	if os.IsNotExist(err) {
		t.Skip("scripts/security/corpus.jsonl not found (the helper outside the repository)")
	}
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	covered := map[string]bool{}
	sc := bufio.NewScanner(file)
	sc.Buffer(make([]byte, 1<<20), 256<<20) // (a call carries its data set)
	for line := 1; sc.Scan(); line++ {
		if strings.TrimSpace(sc.Text()) == "" {
			continue
		}
		var entry struct {
			Call string `json:"call"` // "ps_pls(req)"
		}
		if err := json.Unmarshal(sc.Bytes(), &entry); err != nil {
			t.Fatalf("corpus line %d: %v", line, err)
		}
		fn, _, _ := strings.Cut(entry.Call, "(")
		covered[strings.TrimSpace(fn)] = true
	}
	if err := sc.Err(); err != nil {
		t.Fatal(err)
	}

	entryPoints := bridgeEntryPoints(t)
	if len(entryPoints) == 0 {
		t.Fatal("no entry points found in the bridge: the pattern no longer matches its sources")
	}
	var missing []string
	for _, fn := range entryPoints {
		if !covered[fn] && corpusExempt[fn] == "" {
			missing = append(missing, fn)
		}
	}
	for fn := range corpusExempt {
		if covered[fn] {
			t.Errorf("%s is exempt but has corpus calls: remove it from corpusExempt", fn)
		}
	}
	if len(missing) > 0 {
		t.Errorf("%d of %d bridge entry points have no call in scripts/security/corpus.jsonl, so the injection check never tests them; record calls for them:\n%s",
			len(missing), len(entryPoints), strings.Join(missing, " "))
	}
}
