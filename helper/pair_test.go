// Pairing-flow tests. Pin the single-use semantics: a code can only be
// consumed once, an expired code is invalid, no active window means
// every code is rejected.

package main

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

func TestPairStore_NoWindow_RejectsAnyCode(t *testing.T) {
	p := newPairStore()
	if p.consume("123456") {
		t.Fatal("empty pair store should reject all codes")
	}
}

func TestPairStore_RightCodeWithinWindow_AcceptsOnce(t *testing.T) {
	p := newPairStore()
	p.code = "123456"
	p.until = time.Now().Add(60 * time.Second)

	if !p.consume("123456") {
		t.Fatal("first consume of valid code should succeed")
	}
	// Second consume must fail — single-use.
	if p.consume("123456") {
		t.Fatal("second consume of same code should fail (single-use)")
	}
}

func TestPairStore_WrongCode_DoesNotInvalidateWindow(t *testing.T) {
	// A wrong guess should NOT close the window — otherwise an attacker
	// hammering /pair with garbage would deny pairing service.
	p := newPairStore()
	p.code = "123456"
	p.until = time.Now().Add(60 * time.Second)

	if p.consume("000000") {
		t.Fatal("wrong code should be rejected")
	}
	if !p.consume("123456") {
		t.Fatal("after wrong guess, right code should still be accepted")
	}
}

func TestPairStore_ExpiredWindow_RejectsCorrectCode(t *testing.T) {
	p := newPairStore()
	p.code = "123456"
	p.until = time.Now().Add(-1 * time.Second) // expired 1s ago

	if p.consume("123456") {
		t.Fatal("expired window should reject even the right code")
	}
}

func TestPairStore_BruteForceCap_ClosesWindow(t *testing.T) {
	// After maxPairAttempts wrong codes inside one window, the window
	// must slam shut so even the correct code stops working — the user
	// has to re-run `pls-studio-helper pair` to open a fresh one.
	p := newPairStore()
	p.code = "123456"
	p.until = time.Now().Add(60 * time.Second)

	for i := 0; i < maxPairAttempts; i++ {
		if p.consume("000000") {
			t.Fatalf("attempt %d: wrong code should be rejected", i)
		}
	}
	// Window should now be closed — even the right code fails.
	if p.consume("123456") {
		t.Fatal("after maxPairAttempts wrong codes, even the correct code should fail")
	}
}

func TestPairStore_WrongCodesBelowCap_StillAcceptCorrect(t *testing.T) {
	// Fumbling a typo or two shouldn't lock the user out. Up to
	// maxPairAttempts-1 wrong attempts the right code still works.
	p := newPairStore()
	p.code = "123456"
	p.until = time.Now().Add(60 * time.Second)

	for i := 0; i < maxPairAttempts-1; i++ {
		if p.consume("000000") {
			t.Fatalf("attempt %d: wrong code should be rejected", i)
		}
	}
	if !p.consume("123456") {
		t.Fatal("at maxPairAttempts-1 wrong attempts, correct code should still work")
	}
}

func TestPairStore_ConsumeSuccess_ResetsAttempts(t *testing.T) {
	// A successful consume closes the window AND resets the attempt
	// counter so the next window starts clean even if the previous one
	// had some wrong guesses.
	p := newPairStore()
	p.code = "111111"
	p.until = time.Now().Add(60 * time.Second)
	_ = p.consume("000000") // 1 wrong
	_ = p.consume("111111") // success
	if p.attempts != 0 {
		t.Fatalf("after successful consume, attempts should be 0, got %d", p.attempts)
	}
}

func TestPairStore_LoadFromFile_NewCodeResetsAttempts(t *testing.T) {
	// When the poller loads a window with a different code, the attempt
	// counter from the previous window must reset — otherwise a user who
	// fumbled the old code is instantly locked out of the new one.
	p := newPairStore()
	first := startPairingWindow(nil)
	p.loadFromFile()
	wrong := "000000"
	if first == wrong {
		wrong = "000001"
	}
	_ = p.consume(wrong)
	_ = p.consume(wrong)
	if p.attempts != 2 {
		t.Fatalf("setup: expected 2 attempts, got %d", p.attempts)
	}
	second := startPairingWindow(nil)
	for second == first {
		second = startPairingWindow(nil)
	}
	p.loadFromFile()
	if p.attempts != 0 {
		t.Fatalf("after new window, attempts should reset, got %d", p.attempts)
	}
	if !p.consume(second) {
		t.Fatal("the new window's code should be accepted")
	}
	if path, _ := pairLockPath(); fileExists(path) {
		t.Fatal("lock file should be removed after a successful pairing")
	}
}

// The poller reads the lock file while /pair consumes the code (which removes the file). A read that started
// before the consume must not store the window again afterwards: the used code would work a second time.
// (Before the file was read under the store's lock, this accepted a code twice in about 2% of the windows.)
func TestPairStore_PollerNeverReopensAConsumedWindow(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("USERPROFILE", os.Getenv("HOME"))
	p := newPairStore()
	replays := 0
	for i := 0; i < 2000; i++ {
		code := startPairingWindow(nil)
		p.loadFromFile()
		stop := make(chan struct{})
		done := make(chan struct{})
		go func() { // the 1 Hz poller, much faster
			defer close(done)
			for {
				select {
				case <-stop:
					return
				default:
					p.loadFromFile()
				}
			}
		}()
		accepted := p.consume(code)
		again := false
		for j := 0; j < 200 && accepted && !again; j++ {
			again = p.consume(code)
		}
		close(stop)
		<-done
		if !accepted {
			t.Fatalf("window %d: the code was not accepted", i)
		}
		if again {
			replays++
		}
	}
	if replays > 0 {
		t.Fatalf("a pairing code was accepted twice in %d of 2000 windows", replays)
	}
}

// A window closed by pairing stays closed even when its lock file cannot be removed.
func TestPairStore_EndedWindowStaysClosedWhenItsFileRemains(t *testing.T) {
	if runtime.GOOS == "windows" || os.Geteuid() == 0 {
		t.Skip("needs a directory the test cannot remove files from (unix, not root)")
	}
	t.Setenv("HOME", t.TempDir())
	p := newPairStore()
	code := startPairingWindow(nil)
	p.loadFromFile()
	dir := filepath.Join(os.Getenv("HOME"), ".pls-studio-helper")
	if err := os.Chmod(dir, 0o500); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(dir, 0o700) })
	if !p.consume(code) {
		t.Fatal("the code was not accepted")
	}
	p.loadFromFile() // (the file is still there)
	if p.consume(code) {
		t.Fatal("the used code was accepted again from the lock file left behind")
	}
}

func TestGeneratePairCode_FormatAndRange(t *testing.T) {
	// Smoke check: 6 digits, zero-padded.
	for i := 0; i < 200; i++ {
		c := generatePairCode()
		if len(c) != 6 {
			t.Fatalf("generatePairCode produced %q (len %d), expected 6 chars", c, len(c))
		}
		for _, r := range c {
			if r < '0' || r > '9' {
				t.Fatalf("generatePairCode produced non-digit %q in %q", r, c)
			}
		}
	}
}
