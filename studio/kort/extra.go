package main

// Games from no store: a program of his own (a homebrew game, a port he built himself) or a single dump. He picks the file in a Windows dialog; the page never names a path.

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

type Extra struct {
	ID    string `json:"id"`
	Path  string `json:"path"`
	Title string `json:"title"`
	Sys   string `json:"sys,omitempty"`
}

var reOwn = regexp.MustCompile(`^[0-9a-f]{16}$`)

func isExe(p string) bool { return strings.EqualFold(filepath.Ext(p), ".exe") }

// crowded: a folder that holds more than one game, so it can't go onto a card as one.
func crowded(d string) bool {
	d = filepath.Clean(d)
	if filepath.Dir(d) == d {
		return true
	}
	l := append([]string{}, precious()...)
	if h, e := os.UserHomeDir(); e == nil {
		l = append(l, h)
		for _, n := range []string{"Desktop", "Downloads", "Documents", "OneDrive", `OneDrive\Desktop`, `OneDrive\Documents`} {
			l = append(l, filepath.Join(h, n))
		}
	}
	for _, p := range l {
		if p != "" && within(p, d) { // the folder itself, or one that has it inside
			return true
		}
	}
	return false
}

func (x Extra) game() (g Game, ok bool) {
	if !reOwn.MatchString(x.ID) || !isFile(x.Path) || (x.Sys != "" && systems[x.Sys].name == "") {
		return
	}
	if isExe(x.Path) {
		d := filepath.Dir(x.Path)
		if crowded(d) {
			return
		}
		return Game{Store: "own", Ref: x.ID, Title: x.Title, Dir: d, Exe: filepath.Base(x.Path), Sys: x.Sys, Full: true, Size: dirSize(d)}, true
	}
	if !romFile(x.Path) || x.Sys == "" {
		return
	}
	g = Game{Store: "rom", Ref: x.Path, Title: x.Title, Sys: x.Sys, Full: true}
	for _, n := range romParts(x.Path) {
		if st, e := os.Stat(filepath.Join(filepath.Dir(x.Path), n)); e == nil {
			g.Size += st.Size()
		}
	}
	return g, true
}

// withExtras adds them to the list. A dump he named himself wins over the same file found in a folder.
func withExtras(l []Game, xs []Extra) []Game {
	for _, x := range xs {
		g, ok := x.game()
		if !ok {
			continue
		}
		g.Key = g.Store + ":" + g.Ref
		for i := range l {
			if strings.EqualFold(l[i].Key, g.Key) {
				l = append(l[:i:i], l[i+1:]...)
				break
			}
		}
		l = append([]Game{g}, l...)
	}
	return l
}

// picked: what the page may know about the file he chose.
func picked(p string) map[string]any {
	d := filepath.Dir(p)
	m := map[string]any{"r": "ok", "exe": isExe(p), "file": filepath.Base(p), "title": romTitle(p), "sys": romSystem(p)}
	if isExe(p) {
		if crowded(d) {
			return map[string]any{"r": "crowded", "folder": filepath.Base(d)}
		}
		sizes.Delete(d)
		m["folder"], m["size"], m["title"] = filepath.Base(d), dirSize(d), romTitle(filepath.Base(d)+".x")
	} else if !romFile(p) {
		return map[string]any{"r": "nogame", "file": filepath.Base(p)}
	}
	return m
}

func (a *App) addExtra(title, sys string) (string, string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	x := Extra{newID(), a.picked, name(title), sys}
	g, ok := x.game()
	if a.picked == "" || !ok {
		return "nogame", ""
	}
	l := a.store.Settings.Extra
	for i := range l { // the same file again: only the new name counts
		if strings.EqualFold(l[i].Path, x.Path) {
			x.ID = l[i].ID
			l = append(l[:i:i], l[i+1:]...)
			break
		}
	}
	if g.Store == "own" {
		g.Ref = x.ID
	}
	a.store.Settings.Extra, a.games, a.picked = append(l, x), nil, ""
	a.save()
	a.touch()
	return "ok", g.Store + ":" + g.Ref
}
