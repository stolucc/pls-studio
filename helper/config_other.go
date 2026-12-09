//go:build !windows

// Non-Windows stubs for the Windows-specific config-path hardening
// in config_windows.go. On Unix the existing os.Chmod(0600) on the
// file + os.MkdirAll(0700) on the dir do the right thing at the
// inode level, so these are no-ops.
//
// Kept as exported functions (not inlined #ifdef-style) so the
// call sites in config.go don't need build tags themselves — the
// linker picks the right implementation per GOOS.

package main

import "os"

func secureFileACL(_ string) error { return nil }

// tightenMode removes permission bits beyond mode from path: a config file or
// directory made by an older helper, a copy or an editor may be readable by
// others, and MkdirAll and reads leave an existing one as it is.
func tightenMode(path string, mode os.FileMode) error {
	info, err := os.Stat(path)
	if err != nil {
		return err
	}
	if info.Mode().Perm()&^mode == 0 {
		return nil
	}
	return os.Chmod(path, info.Mode().Perm()&mode)
}
func secureDirACL(_ string) error        { return nil }
func warnIfRoamingProfile(_ string) bool { return false }

// replaceFile renames src over dst (atomic on Unix, even while dst is open).
func replaceFile(src, dst string) error {
	return os.Rename(src, dst)
}

// readFile reads path (a rename over it never makes opening it fail on Unix).
func readFile(path string) ([]byte, error) {
	return os.ReadFile(path)
}
