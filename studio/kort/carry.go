package main

// What a card needs on a computer that has never seen KORT: KORT itself, and RetroArch for the owner's dumps.

import (
	"bytes"
	"context"
	"encoding/json"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

var mark = []byte("KORT program, SefBlood, studio/kort") // how KORT knows its own file

func isKort(p string) bool {
	st, e := os.Stat(p)
	if e != nil || st.Size() > 64<<20 {
		return false
	}
	b, e := os.ReadFile(p)
	return e == nil && bytes.Contains(b, mark)
}

// putSelf lays KORT.exe on the card. A file of that name that isn't KORT is left alone.
func putSelf(root string) bool {
	me, to := selfExe(), filepath.Join(root, "KORT.exe")
	a, e := fileHash(me)
	if e != nil {
		return false
	}
	if isFile(to) {
		if b, _ := fileHash(to); a == b {
			return true
		}
		if !isKort(to) {
			return false
		}
	}
	sum, e := copyFile(context.Background(), me, to+".new", make([]byte, 1<<20), func(int64) {})
	if e != nil || sum != a || os.Rename(to+".new", to) != nil {
		os.Remove(to + ".new")
		return false
	}
	return true
}

// emuFiles: RetroArch itself, its libraries, the cores these games need, and the button layouts of controllers. No firmware.
func emuFiles(emu Emulators, games []Entry) (l []file) {
	need := map[string]bool{}
	for _, g := range games {
		if g.Kind == "rom" && emu.Own[g.Sys] == "" {
			if c := emu.core(g.Sys); c != "" {
				need[c] = true
			}
		}
	}
	if len(need) == 0 {
		return
	}
	dir := filepath.Dir(emu.RetroArch)
	add := func(p string) {
		if st, e := os.Stat(p); e == nil && st.Mode().IsRegular() {
			rel, _ := filepath.Rel(dir, p)
			if strings.EqualFold(p, emu.RetroArch) {
				rel = "retroarch.exe"
			}
			l = append(l, file{p, rel, st.Size()})
		}
	}
	add(emu.RetroArch)
	ds, _ := os.ReadDir(dir)
	for _, d := range ds {
		if strings.EqualFold(filepath.Ext(d.Name()), ".dll") {
			add(filepath.Join(dir, d.Name()))
		}
	}
	for c := range need {
		add(c)
	}
	filepath.WalkDir(filepath.Join(dir, "autoconfig"), func(p string, d fs.DirEntry, e error) error {
		if e == nil && d.Type().IsRegular() {
			add(p)
		}
		return nil
	})
	return
}

func cardEmu(root string) string { return filepath.Join(root, folder, "RetroArch") }

// putEmu copies what is missing and gives the hashes of everything that can run.
func putEmu(ctx context.Context, root string, l []file, step func(done, total int64, now string)) (map[string]string, error) {
	out := map[string]string{}
	var total, done int64
	for _, f := range l {
		total += f.size
	}
	buf := make([]byte, 1<<20)
	for _, f := range l {
		t, runs := filepath.Join(cardEmu(root), f.rel), !strings.EqualFold(filepath.Ext(f.rel), ".cfg")
		st, e := os.Stat(t)
		same := e == nil && st.Size() == f.size
		want, got := "", ""
		if runs {
			if want, e = fileHash(f.from); e != nil {
				return nil, errRead
			}
			if same {
				got, _ = fileHash(t)
			}
			same = same && want == got
		}
		if !same {
			if os.MkdirAll(filepath.Dir(t), 0o755) != nil {
				return nil, errWrite
			}
			if _, e := copyFile(ctx, f.from, t, buf, func(n int64) { step(done+n, total, "RetroArch") }); e != nil {
				return nil, errWrite
			}
		}
		if runs {
			out[filepath.ToSlash(f.rel)] = want
		}
		done += f.size
		step(done, total, "RetroArch")
	}
	return out, nil
}

// emuOn is the RetroArch on a card, if every program file of it is still what was signed with the card.
func (c Card) emuOn(root string) (m Emulators) {
	if root == "" || len(c.Emu) == 0 || c.Emu["retroarch.exe"] == "" {
		return
	}
	for n, h := range c.Emu {
		if !inside(n) {
			return
		}
		if x, e := fileHash(filepath.Join(cardEmu(root), filepath.FromSlash(n))); e != nil || x != h {
			return
		}
	}
	return Emulators{RetroArch: filepath.Join(cardEmu(root), "retroarch.exe")}
}

// equip gives a freshly written card what it needs elsewhere. Nothing of it is worth losing the card over, so a fault only goes into the log.
func (a *App) equip(ctx context.Context, root string, old, c *Card, emu Emulators, carry bool, step func(done, total int64, now string)) {
	if !putSelf(root) {
		a.say("KORT.exe not put on the card")
	}
	c.Emu = nil
	if !carry {
		return
	}
	l := emuFiles(emu, c.Games)
	var need int64
	for _, f := range l {
		need += f.size
	}
	for _, v := range volumes() {
		if v.Root == root && v.Free > 0 && v.Free < need+32<<20 {
			a.say("no room for RetroArch")
			return
		}
	}
	if len(l) == 0 { // no RetroArch on this computer: what came along on the card stays good
		if old != nil {
			c.Emu = old.Emu
		}
		return
	}
	m, e := putEmu(ctx, root, l, step)
	if e != nil {
		a.say("RetroArch not put on the card: %v", e)
		return
	}
	c.Emu = m
}

// near: the owner started KORT from this very card, so he has already said yes to what is on it.
func (a *App) open(root string) string {
	a.mu.Lock()
	s := a.slot(root)
	if s == nil || s.Card == nil || s.Busy {
		a.mu.Unlock()
		return "gone"
	}
	a.near[s.Card.print()] = true
	s.Mine = true
	x := *s
	a.touch()
	a.mu.Unlock()
	a.insert(x)
	return "ok"
}

// other asks a KORT that is already running to do something.
func other(dir, path string, body any) bool {
	var was struct{ Addr, Token string }
	b, e := os.ReadFile(filepath.Join(dir, "running.json"))
	if e != nil || json.Unmarshal(b, &was) != nil || !strings.HasPrefix(was.Addr, "127.0.0.1:") {
		return false
	}
	j, _ := json.Marshal(body)
	q, _ := http.NewRequest("POST", "http://"+was.Addr+path, bytes.NewReader(j))
	q.Header.Set("X-Kort", was.Token)
	r, e := (&http.Client{Timeout: 6 * time.Second}).Do(q)
	if e != nil {
		return false
	}
	r.Body.Close()
	return r.StatusCode == 200
}

// fromCard: KORT.exe was started on a card. It moves to the computer first, otherwise the card couldn't be taken out. true: this process is done.
func fromCard(dir, exe string, root string) bool {
	if other(dir, "/api/open", map[string]string{"root": root}) {
		return true
	}
	to := filepath.Join(dir, "KORT-"+version+".exe")
	if os.MkdirAll(dir, 0o700) != nil {
		return false
	}
	a, _ := fileHash(exe)
	if b, _ := fileHash(to); a != b {
		if sum, e := copyFile(context.Background(), exe, to, make([]byte, 1<<20), func(int64) {}); e != nil || sum != a {
			return false
		}
	}
	h, e := launch(Start{Exe: to, Args: `--card ` + strings.TrimRight(root, `\`), Dir: dir})
	closeHandle(h)
	return e == nil
}
