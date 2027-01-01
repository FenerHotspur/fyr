package main

// Saves of own dumps live on the card, so they travel with it. RetroArch is told so with a small extra settings file for this one start; its own settings stay as they are.
// After every game the saves are also copied to this computer, in case the card gets lost.

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var reSaveDir = regexp.MustCompile(`(?m)^\s*savefile_directory\s*=\s*"?([^"\r\n]*)"?`)

func stem(file string) string {
	n := filepath.Base(filepath.FromSlash(file))
	return strings.TrimSuffix(n, filepath.Ext(n))
}

// savesOf: the saves of one dump in a folder (and the folders right under it, which RetroArch makes per core).
func savesOf(dir, rom string) (l []string) {
	want := strings.ToLower(stem(rom)) + "."
	look := func(d string) (sub []string) {
		es, _ := os.ReadDir(d)
		for _, e := range es {
			if e.IsDir() {
				sub = append(sub, filepath.Join(d, e.Name()))
			} else if n := strings.ToLower(e.Name()); strings.HasPrefix(n, want) && n != strings.ToLower(filepath.Base(rom)) {
				switch x := filepath.Ext(n); {
				case x == ".srm", x == ".rtc", x == ".sav", x == ".mcr", x == ".mcd", strings.Contains(n[len(want)-1:], ".state"):
					l = append(l, filepath.Join(d, e.Name()))
				}
			}
		}
		return
	}
	for _, d := range look(dir) {
		if len(l) == 0 {
			look(d)
		}
	}
	return
}

// keepCopy copies a file only when it is different, and keeps the one that was there as .old.
func keepCopy(from, to string) bool {
	b, e := os.ReadFile(from)
	if e != nil || len(b) == 0 {
		return false
	}
	if was, e := os.ReadFile(to); e == nil {
		if bytes.Equal(was, b) {
			return true
		}
		os.Rename(to, to+".old")
	}
	return os.MkdirAll(filepath.Dir(to), 0o755) == nil && writeSafe(to, b) == nil
}

// savesOn gets the card ready for the saves of a dump and gives the extra settings file. "" when the card can't be written.
func (a *App) savesOn(root, id string, e Entry, emu Emulators) string {
	to := filepath.Join(root, folder, "saves", e.Sys)
	if os.MkdirAll(to, 0o755) != nil {
		return ""
	}
	if len(savesOf(to, e.File)) == 0 { // new here: bring what this computer has
		from := []string{filepath.Join(a.dir, "saves", id, e.Sys)}
		ra := filepath.Dir(emu.RetroArch)
		if b, er := os.ReadFile(filepath.Join(ra, "retroarch.cfg")); er == nil {
			if m := reSaveDir.FindSubmatch(b); m != nil {
				d := string(m[1])
				if strings.HasPrefix(d, ":") {
					d = filepath.Join(ra, filepath.FromSlash(strings.ReplaceAll(d[1:], `\`, "/")))
				}
				if filepath.IsAbs(d) {
					from = append(from, d)
				}
			}
		}
		for _, d := range append(from, filepath.Join(ra, "saves")) {
			if l := savesOf(d, e.File); len(l) > 0 {
				for _, f := range l {
					keepCopy(f, filepath.Join(to, filepath.Base(f)))
				}
				break
			}
		}
	}
	p := filepath.Join(a.dir, "saves.cfg")
	s := fmt.Sprintf("savefile_directory = \"%s\"\nsavestate_directory = \"%s\"\n", to, to)
	for _, k := range []string{"savefiles_in_content_dir", "savestates_in_content_dir", "sort_savefiles_enable", "sort_savestates_enable", "sort_savefiles_by_content_enable", "sort_savestates_by_content_enable", "config_save_on_exit"} {
		s += k + " = \"false\"\n" // the last one keeps these lines out of RetroArch's own settings
	}
	if writeSafe(p, []byte(s+"autosave_interval = \"10\"\n")) != nil {
		return ""
	}
	return p
}

// savesBack copies the saves of a card to this computer.
func (a *App) savesBack(root, id string, e Entry) {
	for _, f := range savesOf(filepath.Join(root, folder, "saves", e.Sys), e.File) {
		keepCopy(f, filepath.Join(a.dir, "saves", id, e.Sys, filepath.Base(f)))
	}
}
