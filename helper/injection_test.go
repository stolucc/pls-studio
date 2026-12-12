// The full injection check of the R bridge (scripts/security/replay-injection.R)
// on the committed corpus of bridge calls: every string and number of every
// request replaced by payloads, the generated R code parsed and searched for
// them. Slow (minutes, all cores), so it runs only with PS_INJECTION=1
// (`make security`); it needs R with the packages PLS Studio uses.

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestBridge_NoRCodeInjection(t *testing.T) {
	if os.Getenv("PS_INJECTION") != "1" {
		t.Skip("set PS_INJECTION=1 (make security) to run the full injection check")
	}
	if _, err := exec.LookPath("Rscript"); err != nil {
		t.Skip("Rscript not available")
	}
	cmd := exec.Command("Rscript", "scripts/security/replay-injection.R", "scripts/security/corpus.jsonl", "3")
	cmd.Dir = ".."
	out, err := cmd.CombinedOutput()
	t.Logf("%s", tail(string(out), 4000))
	if err != nil {
		t.Fatalf("injection check failed: %v", err)
	}
}

// The check itself: a bridge function that pastes an option into its code
// unquoted must be found, also when no recorded request carries the option
// (it is read through a variable, opts <- req$opts; opts$label).
func TestBridge_InjectionCheckFindsAnAbsentOption(t *testing.T) {
	if os.Getenv("PS_INJECTION") != "1" {
		t.Skip("set PS_INJECTION=1 (make security) to run the injection check")
	}
	if _, err := exec.LookPath("Rscript"); err != nil {
		t.Skip("Rscript not available")
	}
	dir := t.TempDir()
	bridge := filepath.Join(dir, "R")
	if err := os.Mkdir(bridge, 0o755); err != nil {
		t.Fatal(err)
	}
	sources, err := filepath.Glob(filepath.Join("..", "src", "rengine", "R", "*.R"))
	if err != nil || len(sources) == 0 {
		t.Fatalf("no bridge sources: %v", err)
	}
	for _, src := range sources {
		b, err := os.ReadFile(src)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(bridge, filepath.Base(src)), b, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	planted := `ps_planted <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  opts <- req$opts
  label <- opts$label %||% "x"
  ps_run(c(sprintf("y <- %s", ps_q(req$name)), sprintf("lab <- '%s'", label)), list())
}
`
	if err := os.WriteFile(filepath.Join(bridge, "zzz_planted.R"), []byte(planted), 0o644); err != nil {
		t.Fatal(err)
	}
	corpus := filepath.Join(dir, "corpus.jsonl")
	line := `{"call": "ps_planted(req)", "req": "{\"name\":\"a\",\"opts\":{\"n\":1}}"}` + "\n"
	if err := os.WriteFile(corpus, []byte(line), 0o644); err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command("Rscript", "scripts/security/replay-injection.R", corpus, "3", "^ps_planted$")
	cmd.Dir = ".."
	cmd.Env = append(os.Environ(), "PS_BRIDGE_DIR="+bridge)
	out, err := cmd.CombinedOutput()
	if err == nil {
		t.Fatalf("the check passed a bridge that injects an absent option:\n%s", out)
	}
	if !strings.Contains(string(out), "opts/label (absent)") {
		t.Fatalf("the check failed without naming the absent option:\n%s", out)
	}
}

func tail(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[len(s)-n:]
}
