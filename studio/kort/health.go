package main

// Is everything on the card still what was copied? And, once it is: taking the copy off the computer.

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// Sum is what a file was when it was copied.
type Sum struct {
	Size int64  `json:"s"`
	Hash string `json:"h"`
	Time int64  `json:"t"` // as the card keeps it
}
type Sums map[string]map[string]Sum // game → file → sum

var (
	errDiffers = errors.New("differs")
	errSteamOn = errors.New("steamopen")
	errInUse   = errors.New("inuse")
	errUnsafe  = errors.New("unsafe")
	errStore   = errors.New("uninstall") // not a fault: the store's own uninstaller is open now
)

func (e Entry) sumKey() string {
	if e.Kind == "lib" {
		return "lib" + e.Ref
	}
	return e.Dir
}
func (e Entry) place(root string) string {
	if e.Kind == "lib" {
		return filepath.Join(steamApps(root), "common", e.Dir)
	}
	return filepath.Join(root, folder, "games", e.Dir)
}
func sumFile(root string) string { return filepath.Join(root, folder, "check.json") }
func readSums(root string) Sums {
	s := Sums{}
	if st, e := os.Stat(sumFile(root)); e == nil && st.Size() < 64<<20 {
		b, _ := os.ReadFile(sumFile(root))
		if json.Unmarshal(b, &s) != nil || s == nil {
			s = Sums{}
		}
	}
	return s
}
func writeSums(root string, s Sums) error {
	b, _ := json.Marshal(s)
	return writeSafe(sumFile(root), b)
}

// coldHash reads a file from the card itself, not from what Windows still remembers of it.
func coldHash(ctx context.Context, p string, step func(int64)) (string, error) {
	f, e := openCold(p)
	if e != nil {
		return "", e
	}
	defer f.Close()
	h, b := sha256.New(), aligned()
	for {
		if e := ctx.Err(); e != nil {
			return "", e
		}
		n, e := f.Read(b)
		h.Write(b[:n])
		step(int64(n))
		if e == io.EOF {
			return hex.EncodeToString(h.Sum(nil)), nil
		}
		if e != nil {
			return "", e
		}
	}
}

// sameTime: cards keep times in steps of two seconds, and FAT32 in local time, so summer time moves them by an hour.
func sameTime(a, b int64) bool {
	d := a - b
	if d < 0 {
		d = -d
	}
	return d <= 3 || (d >= 3597 && d <= 3603)
}

const (
	fine    = iota
	changed // written to by a program after it was copied: a setting, a save, an update
	broken  // gone, unreadable, or other content while nobody wrote to it
)

func judge(ctx context.Context, p string, s Sum, step func(int64)) (int, error) {
	st, e := os.Stat(p)
	if e != nil {
		return broken, nil
	}
	h, e := coldHash(ctx, p, step)
	if ctx.Err() != nil {
		return 0, ctx.Err()
	}
	switch {
	case e != nil:
		return broken, nil
	case h == s.Hash:
		return fine, nil
	case !sameTime(st.ModTime().Unix(), s.Time):
		return changed, nil
	}
	return broken, nil
}

// Health is what the check found for one game.
type Health struct {
	N       int      `json:"n"`
	Title   string   `json:"title"`
	State   string   `json:"state"` // ok, bad, old (copied before KORT kept sums), key (nothing on the card)
	Files   int      `json:"files"`
	Changed int      `json:"changed"`
	Bad     []string `json:"bad"`
	Fix     bool     `json:"fix"` // this computer still has the game
}

func names(m map[string]Sum) []string {
	l := make([]string, 0, len(m))
	for k := range m {
		l = append(l, k)
	}
	sort.Strings(l)
	return l
}

// source finds the game on this computer that a game on the card was copied from.
func (e Entry) source(games []Game, root string) *Game {
	for i := range games {
		g := &games[i]
		if g.Store == e.Store && g.Twin != nil && within(g.Dir, root) {
			g = g.Twin
		}
		if g.Store != e.Store || within(g.Dir, root) {
			continue
		}
		if e.Kind == "rom" && g.Sys == e.Sys && filepath.Base(g.Ref) == e.File && isFile(g.Ref) || e.Kind != "rom" && g.Ref == e.Ref && isDir(g.Dir) {
			return g
		}
	}
	return nil
}
func (g Game) file(rel string) string {
	if g.Store == "rom" {
		return filepath.Join(filepath.Dir(g.Ref), rel)
	}
	return filepath.Join(g.Dir, rel)
}

func checkCard(ctx context.Context, root string, c Card, games []Game, step func(done, total int64, now string)) (out []Health, err error) {
	s := readSums(root)
	var total, done int64
	for _, e := range c.Games {
		for _, f := range s[e.sumKey()] {
			total += f.Size
		}
	}
	for i, e := range c.Games {
		h := Health{N: i, Title: e.Title, State: "key", Bad: []string{}}
		if m := s[e.sumKey()]; e.Kind != "key" && len(m) == 0 {
			h.State = "old"
		} else if e.Kind != "key" {
			h.State, h.Files = "ok", len(m)
			for _, n := range names(m) {
				if !inside(n) {
					continue
				}
				k, er := judge(ctx, filepath.Join(e.place(root), filepath.FromSlash(n)), m[n], func(n int64) { done += n; step(done, total, e.Title) })
				if er != nil {
					return nil, er
				}
				if k == changed {
					h.Changed++
				} else if k == broken {
					h.State = "bad"
					h.Bad = append(h.Bad, n)
				}
			}
			h.Fix = h.State == "bad" && e.source(games, root) != nil
		}
		out = append(out, h)
	}
	step(total, total, "")
	return
}

// repair copies broken files again, but only if this computer still has exactly what was copied then.
func repair(ctx context.Context, root string, c Card, l []Health, games []Game, step func(done, total int64, now string)) error {
	s := readSums(root)
	var total, done int64
	for _, h := range l {
		for _, n := range h.Bad {
			total += s[c.Games[h.N].sumKey()][n].Size
		}
	}
	buf, left := make([]byte, 1<<20), false
	for _, h := range l {
		e := c.Games[h.N]
		g, m := e.source(games, root), s[e.sumKey()]
		for _, n := range h.Bad {
			if g == nil || !inside(n) {
				left = true
				continue
			}
			t := filepath.Join(e.place(root), filepath.FromSlash(n))
			if os.MkdirAll(filepath.Dir(t), 0o755) != nil {
				return errWrite
			}
			sum, er := copyFile(ctx, g.file(filepath.FromSlash(n)), t+".new", buf, func(n int64) { done += n; step(done, total, e.Title) })
			if er == nil && sum == m[n].Hash {
				if er = os.Rename(t+".new", t); er == nil {
					if sum, er = coldHash(ctx, t, func(int64) {}); er == nil && sum != m[n].Hash {
						er = errWrite
					}
				}
				if st, e2 := os.Stat(t); er == nil && e2 == nil {
					x := m[n]
					x.Time = st.ModTime().Unix()
					m[n] = x
					continue
				}
			}
			os.Remove(t + ".new")
			if ctx.Err() != nil {
				return ctx.Err()
			}
			left = true
		}
	}
	if writeSums(root, s) != nil {
		return errWrite
	}
	if left {
		return errRead
	}
	return nil
}

// ---- taking the copy off the computer ----

// within: p is the folder d, or lies in it.
func within(p, d string) bool {
	p, d = strings.ToLower(filepath.Clean(p)), strings.ToLower(filepath.Clean(d))
	return p == d || strings.HasPrefix(p, strings.TrimRight(d, `\/`)+string(filepath.Separator))
}

// mayRemove: a real folder of this one game, and nothing else that matters in it or around it.
func mayRemove(g Game, all []Game, root string, keep []string) bool {
	d := filepath.Clean(g.Dir)
	st, e := os.Lstat(d)
	if g.Store == "rom" || g.Store == "own" || e != nil || !st.IsDir() || !filepath.IsAbs(d) || filepath.Dir(d) == d || within(d, root) {
		return false
	}
	for _, k := range append(keep, root) {
		if k != "" && within(k, d) {
			return false
		}
	}
	for _, o := range all {
		if o.Key != g.Key && o.Dir != "" && (within(o.Dir, d) || within(d, o.Dir)) {
			return false
		}
	}
	return true
}

// sameOnCard: every file on the computer was copied as it is now, and its copy can be read back. The copy may have moved on since, when the game was played from the card.
func sameOnCard(ctx context.Context, root string, e Entry, g Game, step func(done, total int64, now string)) ([]file, error) {
	l, er := filesOf(g)
	if er != nil {
		return nil, er
	}
	m := readSums(root)[e.sumKey()]
	var total, done int64
	for _, f := range l {
		total += 2 * f.size
	}
	add := func(n int64) { done += n; step(done, total, e.Title) }
	for _, f := range l {
		h, er := coldHash(ctx, f.from, add)
		if er != nil {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			return nil, errRead
		}
		s, had := m[filepath.ToSlash(f.rel)]
		if !had {
			s = Sum{Hash: h}
			if st, e := os.Stat(filepath.Join(e.place(root), f.rel)); e == nil {
				s.Time = st.ModTime().Unix() // no sum from back then: only the very same content will do
			}
		}
		if h != s.Hash {
			return nil, errDiffers
		}
		k, er := judge(ctx, filepath.Join(e.place(root), f.rel), s, add)
		if er != nil {
			return nil, er
		}
		if k == broken {
			return nil, errDiffers
		}
	}
	if e.Kind == "full" {
		if h, er := fileHash(filepath.Join(e.place(root), filepath.FromSlash(e.File))); er != nil || h != e.Hash {
			return nil, errDiffers
		}
	}
	return l, nil
}

// removeGame deletes exactly the files that were just compared, and then the empty folders. The folder is renamed first: that only works when nothing in it is in use.
func removeGame(g Game, l []file, aside string) error {
	d := filepath.Clean(g.Dir)
	away := d + ".kort-removing"
	if isDir(away) || os.Rename(d, away) != nil {
		return errInUse
	}
	if g.Store == "steam" {
		if e := os.Remove(filepath.Join(g.Lib, "appmanifest_"+g.Ref+".acf")); e != nil && !os.IsNotExist(e) {
			os.Rename(away, d)
			return errInUse
		}
	}
	if g.Item != "" { // Epic's note that the game is installed: kept aside, not thrown away
		if b, e := os.ReadFile(g.Item); e == nil && os.MkdirAll(aside, 0o700) == nil && writeSafe(filepath.Join(aside, filepath.Base(g.Item)), b) == nil {
			os.Remove(g.Item)
		}
	}
	for _, f := range l {
		p := filepath.Join(away, f.rel)
		if os.Remove(p) != nil {
			os.Chmod(p, 0o666)
			os.Remove(p)
		}
	}
	var dirs []string
	filepath.WalkDir(away, func(p string, x fs.DirEntry, e error) error {
		if e == nil && x.IsDir() {
			dirs = append(dirs, p)
		}
		return nil
	})
	for i := len(dirs) - 1; i >= 0; i-- {
		os.Remove(dirs[i])
	}
	sizes.Delete(g.Dir)
	if isDir(away) { // something was added meanwhile; that stays, under its old name
		os.Rename(away, d)
		return errInUse
	}
	return nil
}

// task runs one of the three jobs above for the card in a slot.
func (a *App) task(kind, root, id string, n int) string {
	games := a.scan(true)
	a.mu.Lock()
	defer a.mu.Unlock()
	s := a.slot(root)
	if s == nil || s.Card == nil || s.Card.ID != id || !a.trusts(*s.Card) || (kind == "remove" && (n < 0 || n >= len(s.Card.Games))) {
		return "gone"
	}
	if s.Busy || a.job.State == "work" || a.busy() {
		return "busy"
	}
	c, health := *s.Card, a.health
	if kind == "fix" && (a.healthID != id || len(health) != len(c.Games)) {
		return "gone"
	}
	ctx, stop := context.WithCancel(context.Background())
	s.Busy, a.stop, a.job = true, stop, Job{State: "work", Kind: kind, ID: id, N: n, Seq: a.job.Seq + 1}
	a.touch()
	var last time.Time
	step := func(d, t int64, now string) {
		if time.Since(last) > 120*time.Millisecond {
			last = time.Now()
			a.mu.Lock()
			a.job.Done, a.job.Total, a.job.Now = d, t, now
			a.touch()
			a.mu.Unlock()
		}
	}
	go func() {
		var e error
		switch kind {
		case "fix":
			if e = repair(ctx, root, c, health, games, step); e != nil {
				break
			}
			fallthrough
		case "check":
			health, e = checkCard(ctx, root, c, games, step)
		case "remove":
			e = a.remove(ctx, root, c.Games[n], games, step)
		}
		stop()
		a.mu.Lock()
		defer a.mu.Unlock()
		a.say("%s: %v", kind, e)
		a.job.State = "done"
		if e != nil {
			a.job.State = code(e)
		} else if kind != "remove" {
			a.health, a.healthID = health, id
		}
		if kind == "remove" {
			a.games = nil
		}
		if s := a.slot(root); s != nil {
			s.Busy = false
		}
		a.touch()
	}()
	return "ok"
}

func (a *App) remove(ctx context.Context, root string, e Entry, games []Game, step func(done, total int64, now string)) error {
	g := e.source(games, root)
	if (e.Kind != "full" && e.Kind != "lib") || g == nil {
		return errMissing
	}
	if !mayRemove(*g, games, root, append(precious(), a.dir)) {
		return errUnsafe
	}
	if g.Store == "steam" && steamOpen() {
		return errSteamOn
	}
	l, er := sameOnCard(ctx, root, e, *g, step)
	if er != nil {
		return er
	}
	if st, ok := uninstaller(*g); ok {
		if _, er := launch(st); er != nil {
			return errInUse
		}
		return errStore
	}
	if g.Store == "steam" && steamOpen() {
		return errSteamOn
	}
	a.say("remove %s (%d files)", g.Dir, len(l))
	return removeGame(*g, l, filepath.Join(a.dir, "removed"))
}
