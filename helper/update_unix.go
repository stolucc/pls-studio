//go:build !windows

package main

import (
	"fmt"
	"os"
	"path/filepath"
	"syscall"
)

// installBinary replaces exe atomically: the new file is written beside it and
// renamed over it (a running program keeps its old file open until it exits).
// A copy of the previous binary is kept (previousBinary) until the next start,
// for restoreBinary.
func installBinary(exe string, data []byte) error {
	tmp, err := writeBeside(filepath.Dir(exe), data)
	if err != nil {
		return err
	}
	old, err := previousBinary(exe)
	if err == nil {
		err = copyBinary(exe, old)
	}
	if err != nil {
		os.Remove(tmp)
		return fmt.Errorf("could not keep the previous helper: %w", err)
	}
	if err := os.Rename(tmp, exe); err != nil {
		os.Remove(tmp)
		return err
	}
	return nil
}

// previousBinary is where installBinary keeps the binary it replaces: exe.old
// beside it, except inside a macOS app bundle, where an extra file would be
// sealed into the bundle's signature (and break it once removed): there in the
// config directory.
func previousBinary(exe string) (string, error) {
	if appBundle(exe) == "" {
		return exe + ".old", nil
	}
	dir, err := configDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, filepath.Base(exe)+".old"), nil
}

// copyBinary copies the executable src to dst (written beside dst and renamed).
func copyBinary(src, dst string) error {
	data, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	tmp, err := writeBeside(filepath.Dir(dst), data)
	if err != nil {
		return err
	}
	if err := os.Rename(tmp, dst); err != nil {
		os.Remove(tmp)
		return err
	}
	return nil
}

// restoreBinary puts back the binary the last installBinary replaced.
func restoreBinary(exe string) error {
	old, err := previousBinary(exe)
	if err != nil {
		return err
	}
	return copyBinary(old, exe)
}

// restartInto replaces this process with the new binary, same arguments.
func restartInto(path string) error {
	return syscall.Exec(path, os.Args, os.Environ())
}

// cleanupAfterUpdate removes the previous binary an update kept (the helper
// that runs now started, so it is not needed to go back).
func cleanupAfterUpdate() {
	exe, err := os.Executable()
	if err != nil {
		return
	}
	if exe, err = filepath.EvalSymlinks(exe); err != nil {
		return
	}
	if old, err := previousBinary(exe); err == nil {
		_ = os.Remove(old)
	}
}
