package main

// KORT: a card in the slot starts the game. This file is the part that runs all the time: it watches the slots, keeps the shelf and serves the window.

import (
	"context"
	"crypto/rand"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const version = "0.9.0"

//go:embed ui/index.html
var page []byte

type Settings struct {
	Lang   string    `json:"lang"`
	Auto   bool      `json:"auto"`  // start the game when a card goes in
	Login  bool      `json:"login"` // start KORT when Windows starts
	Sound  bool      `json:"sound"`
	Paper  string    `json:"paper"`
	LabelW float64   `json:"labelW"`
	LabelH float64   `json:"labelH"`
	Covers bool      `json:"covers"` // look for covers on the internet
	Couch  bool      `json:"couch"`  // large, for a television
	Carry  bool      `json:"carry"`  // put RetroArch on cards with own dumps
	Intro  bool      `json:"intro"`  // the little show when a card goes in
	Roms   []string  `json:"roms"`   // folders with his own dumps
	Extra  []Extra   `json:"extra"`  // single games from no store
	Emu    Emulators `json:"emu"`
}
type Item struct { // one cartridge on the shelf
	Card
	Art    bool            `json:"art"`
	Played int             `json:"played"`
	Last   int64           `json:"last"`
	Log    map[string]*Log `json:"log,omitempty"`
}
type Store struct {
	Settings Settings `json:"settings"`
	Shelf    []Item   `json:"shelf"`
	Trusted  []string `json:"trusted"`
	Notes    []string `json:"notes"` // gift notes that were read
}
type Slot struct {
	Vol
	Card *Card `json:"card"`
	Mine bool  `json:"mine"`
	Busy bool  `json:"busy"`
}

// Scene is the last thing that happened at the slot; the window plays it.
type Scene struct {
	N     int    `json:"n"`
	What  string `json:"what"` // pick, ready, started, ask, missing, changed, playing, failed, out, outplaying
	Root  string `json:"root"`
	Game  int    `json:"game"` // which game on the card, from 0
	Card  *Card  `json:"card"`
	Shelf bool   `json:"shelf"` // the shelf knows this cartridge
	In    bool   `json:"in"`    // the card went in just now
	Note  bool   `json:"note"`  // it brings a note nobody read here yet
}
type Job struct {
	State string `json:"state"` // "", work, done, or an error code
	Done  int64  `json:"done"`
	Total int64  `json:"total"`
	Now   string `json:"now"`
	ID    string `json:"id"`
	Kind  string `json:"kind"` // make, check, fix, remove
	N     int    `json:"n"`
	Seq   int    `json:"seq"`
}

type App struct {
	mu       sync.Mutex
	dir      string
	secret   []byte
	token    string
	addr     string
	store    Store
	slots    []Slot
	scene    Scene
	job      Job
	stop     context.CancelFunc
	games    []Game
	v        int64
	wake     chan struct{}
	seen     time.Time // the window asked for something
	playing  *Play
	health   []Health // of the card that was checked last
	healthID string
	in       bool
	picked   string          // the file he chose last in the dialog
	near     map[string]bool // cards KORT was started from
	log      *os.File
}
type Play struct {
	ID, Root string
	Full     bool
	N        int
	Entry    Entry
	time     time.Duration // not yet in the log
	tick     time.Time
	h        uintptr
	store    string
	ref      string
	since    time.Time
}

func (a *App) say(f string, x ...any) {
	if a.log != nil {
		fmt.Fprintf(a.log, time.Now().Format("2006-01-02 15:04:05 ")+f+"\n", x...)
	}
}

// touch tells the window that something changed. Call with the lock held.
func (a *App) touch() { a.v++; close(a.wake); a.wake = make(chan struct{}) }

func (a *App) save() {
	b, _ := json.MarshalIndent(a.store, "", " ")
	if e := writeSafe(filepath.Join(a.dir, "shelf.json"), b); e != nil {
		a.say("shelf not saved: %v", e)
	}
}

func openApp(dir string) (*App, error) {
	if e := os.MkdirAll(filepath.Join(dir, "art"), 0o700); e != nil {
		return nil, e
	}
	keepLists = filepath.Join(dir, "names")
	a := &App{dir: dir, wake: make(chan struct{}), near: map[string]bool{}}
	lp := filepath.Join(dir, "kort.log")
	if st, e := os.Stat(lp); e == nil && st.Size() > 1<<20 {
		os.Rename(lp, lp+".old")
	}
	a.log, _ = os.OpenFile(lp, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	kp := filepath.Join(dir, "key")
	if b, e := os.ReadFile(kp); e == nil && len(b) == 32 {
		a.secret = b
	} else {
		a.secret = make([]byte, 32)
		rand.Read(a.secret)
		if e := writeSafe(kp, a.secret); e != nil {
			return nil, e
		}
	}
	a.store.Settings = Settings{Auto: true, Sound: true, Paper: "a4", LabelW: 19.5, LabelH: 25, Covers: true, Intro: true, Carry: true}
	sp := filepath.Join(dir, "shelf.json")
	if b, e := os.ReadFile(sp); e == nil {
		if json.Unmarshal(b, &a.store) != nil { // never throw a damaged shelf away
			os.Rename(sp, sp+"."+time.Now().Format("20060102-150405")+".bad")
			a.say("the shelf could not be read; kept aside")
		}
	}
	t := make([]byte, 24)
	rand.Read(t)
	a.token = hex.EncodeToString(t)
	a.store.Settings.Login = loginGet()
	if !isFile(a.store.Settings.Emu.RetroArch) {
		a.store.Settings.Emu.RetroArch = findRetroArch()
	}
	return a, nil
}

func (a *App) item(id string) *Item {
	for i := range a.store.Shelf {
		if a.store.Shelf[i].ID == id {
			return &a.store.Shelf[i]
		}
	}
	return nil
}

func (a *App) trusts(c Card) bool {
	if c.mine(a.secret) {
		return true
	}
	p := c.print()
	if a.near[p] {
		return true
	}
	for _, t := range a.store.Trusted {
		if t == p {
			return true
		}
	}
	return false
}

func (a *App) happen(what, root string, c *Card) {
	a.scene = Scene{N: a.scene.N + 1, What: what, Root: root, Card: c, Shelf: c != nil && a.item(c.ID) != nil, In: a.in, Note: c != nil && !a.knows(c)}
	a.say("%s %s", what, root)
	a.touch()
}

// look compares the slots with the last look. quiet: cards already in when KORT starts are shown, not started.
func (a *App) look(vols []Vol, quiet bool) {
	a.mu.Lock()
	old := map[string]Slot{}
	for _, s := range a.slots {
		old[s.Root] = s
	}
	var now []Slot
	var in []Slot
	diff := len(vols) != len(a.slots)
	for _, v := range vols {
		o, had := old[v.Root]
		delete(old, v.Root)
		s := Slot{Vol: v, Busy: o.Busy}
		if had && o.Busy {
			s.Card, s.Mine = o.Card, o.Mine
		} else if c, e := readCard(v.Root); e == nil {
			s.Card, s.Mine = &c, a.trusts(c)
			if !had || o.Card == nil || o.Card.ID != c.ID {
				in = append(in, s)
			}
		}
		diff = diff || !had || o.Free != v.Free || (o.Card == nil) != (s.Card == nil) || (s.Card != nil && o.Card.ID != s.Card.ID)
		now = append(now, s)
	}
	a.slots = now
	for _, o := range old {
		if o.Card == nil {
			continue
		}
		if p := a.playing; a.busy() && p.ID == o.Card.ID && p.Full {
			a.happen("outplaying", o.Root, o.Card)
		} else {
			a.happen("out", o.Root, o.Card)
		}
	}
	if diff {
		a.touch()
	}
	auto := a.store.Settings.Auto
	a.mu.Unlock()
	for _, s := range in {
		if quiet || !auto {
			a.mu.Lock()
			a.in = !quiet
			if a.trusts(*s.Card) {
				a.happen("ready", s.Root, s.Card)
			} else {
				a.happen("ask", s.Root, s.Card)
			}
			a.in = false
			a.mu.Unlock()
			if !quiet {
				a.show()
			}
			continue
		}
		a.insert(s)
	}
}

func (a *App) insert(s Slot) {
	a.mu.Lock()
	trusted, busy := a.trusts(*s.Card), a.busy()
	a.in = true
	a.mu.Unlock()
	if s.Card.mine(a.secret) && !isFile(filepath.Join(s.Root, "KORT.exe")) { // a card from before KORT came along
		putSelf(s.Root)
	}
	switch {
	case busy:
		a.tell("playing", s.Root, s.Card)
	case !trusted:
		a.tell("ask", s.Root, s.Card)
	default:
		if len(s.Card.Games) > 1 {
			a.tell("pick", s.Root, s.Card)
		} else {
			a.play(*s.Card, s.Root, 0)
		}
	}
	a.mu.Lock()
	a.in = false
	a.mu.Unlock()
	a.show()
}
func (a *App) tell(w, r string, c *Card) { a.mu.Lock(); a.happen(w, r, c); a.mu.Unlock() }

// play starts a cartridge. root is empty when it is started from the shelf.
func (a *App) play(c Card, root string, n int) string {
	if n < 0 || n >= len(c.Games) {
		return "gone"
	}
	g := c.Games[n]
	a.mu.Lock()
	emu := a.store.Settings.Emu
	a.mu.Unlock()
	if g.Kind == "rom" && emu.core(g.Sys) == "" && !isFile(emu.Own[g.Sys]) {
		if m := c.emuOn(root); m.core(g.Sys) != "" {
			emu = m
		}
	}
	more := ""
	if g.Kind == "rom" && root != "" && emu.Own[g.Sys] == "" && emu.core(g.Sys) != "" {
		if p := a.savesOn(root, c.ID, g, emu); p != "" {
			more = `--appendconfig "` + p + `" `
		}
	}
	st, e := g.start(root, a.scan(false), emu, more)
	if e == errMissing || e == errLib {
		st, e = g.start(root, a.scan(true), emu, more) // installed since the last look?
	}
	what := "started"
	switch {
	case e == errMissing:
		what = "missing"
	case e == errLib:
		what = "steamlib"
	case e == errEmu:
		what = "emulator"
	case e == errChange:
		what = "changed"
	case e != nil:
		what = "failed"
	}
	var h uintptr
	if e == nil {
		if h, e = launch(st); e != nil {
			a.say("start: %v", e)
			what = "failed"
		}
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if what == "started" {
		a.over()
		if h != 0 || g.Store == "steam" {
			a.playing = &Play{ID: c.ID, Root: root, Full: g.Kind != "key", h: h, store: g.Store, ref: g.Ref, since: time.Now(), tick: time.Now(), N: n, Entry: g}
		}
		if it := a.item(c.ID); it != nil {
			it.Played++
			it.Last = time.Now().UnixMilli()
			it.log(g.tag(), func(l *Log) { l.N++; l.Last = it.Last })
			a.save()
		}
	}
	a.happen(what, root, &c)
	a.scene.Game = n
	return what
}

// busy: a game is really running. One that Steam is still getting ready doesn't count, so another card can go in meanwhile.
func (a *App) busy() bool {
	p := a.playing
	return p != nil && ((p.h != 0 && alive(p.h)) || (p.h == 0 && steamRunning() == p.ref))
}

func (a *App) scan(fresh bool) []Game {
	a.mu.Lock()
	g := a.games
	a.mu.Unlock()
	if g != nil && !fresh {
		return g
	}
	a.mu.Lock()
	roms, extra := append([]string{}, a.store.Settings.Roms...), append([]Extra{}, a.store.Settings.Extra...)
	a.mu.Unlock()
	g = withExtras(allGames(places(), roms), extra)
	if g == nil {
		g = []Game{}
	}
	a.mu.Lock()
	a.games = g
	a.mu.Unlock()
	return g
}

// watch is the heartbeat.
func (a *App) watch(card string) {
	a.look(volumes(), true)
	if card != "" {
		a.open(card)
	}
	for range time.Tick(900 * time.Millisecond) {
		a.look(volumes(), false)
		a.mu.Lock()
		if p := a.playing; p != nil {
			on := false
			if p.h != 0 {
				on = alive(p.h)
			} else if p.store == "steam" { // Steam says which game is running; it needs a while to start one
				on = steamRunning() == p.ref || (time.Since(p.since) < 90*time.Second && steamRunning() == "0")
			}
			now := time.Now()
			if on && (p.h != 0 || steamRunning() == p.ref) {
				p.time += min(now.Sub(p.tick), 5*time.Second) // a sleeping computer doesn't play
				if p.time > time.Minute {
					a.bank()
				}
			}
			p.tick = now
			if !on {
				a.over()
				a.touch()
			}
		}
		a.mu.Unlock()
	}
}

var reArt = regexp.MustCompile(`^[0-9a-f]{16}$`)

func (a *App) artFile(id string) string { return filepath.Join(a.dir, "art", id+".jpg") }

func picture(s string, max int) ([]byte, bool) {
	if s == "" {
		return nil, true
	}
	i := strings.Index(s, ";base64,")
	if i < 0 || !strings.HasPrefix(s, "data:image/") {
		return nil, false
	}
	b, e := base64.StdEncoding.DecodeString(s[i+8:])
	ct := http.DetectContentType(b)
	return b, e == nil && len(b) <= max && (ct == "image/png" || ct == "image/jpeg")
}

func (c *Cover) tidy() {
	c.Sub, c.Num = cut(c.Sub, 60), cut(c.Num, 8)
}

func name(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > 80 {
		s = string(r[:80])
	}
	if s == "" {
		s = "KORT"
	}
	return s
}

func (a *App) slot(root string) *Slot {
	for i := range a.slots {
		if a.slots[i].Root == root {
			return &a.slots[i]
		}
	}
	return nil
}

func code(e error) string {
	for _, k := range []error{errDiffers, errSteamOn, errInUse, errUnsafe, errStore, errSpace, errFAT, errWrite, errRead, errCard, errMissing} {
		if errors.Is(e, k) {
			return k.Error()
		}
	}
	if errors.Is(e, context.Canceled) {
		return "cancelled"
	}
	return "other"
}

func (a *App) make(root, was, title, note, from string, want []Want, cov Cover, png, art []byte) string {
	all := map[string]Game{}
	for _, x := range a.scan(false) {
		all[x.Key] = x
	}
	find := func(k string) *Game {
		if g, ok := all[k]; ok {
			return &g
		}
		return nil
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	s := a.slot(root)
	if s == nil {
		return "gone"
	}
	if a.job.State == "work" || (a.busy() && a.playing.Root == root) {
		return "busy"
	}
	old := s.Card
	if was == "" {
		old = nil // the owner chose to start over
	} else if old == nil || old.ID != was || !a.trusts(*old) {
		return "gone"
	}
	before := s.Card
	ctx, stop := context.WithCancel(context.Background())
	clean := old == nil && before != nil && a.trusts(*before) // starting over: what KORT put in the card's Steam library goes too
	s.Busy, a.stop, a.job = true, stop, Job{State: "work", Kind: "make", Seq: a.job.Seq + 1}
	v, emu, carry := s.Vol, a.store.Settings.Emu, a.store.Settings.Carry
	a.touch()
	go func() {
		var last time.Time
		if clean {
			f, _ := dropLib(root, before.Games, func(string) bool { return false })
			v.Free += f
		}
		step := func(d, t int64, now string) {
			if time.Since(last) > 120*time.Millisecond || d == t {
				last = time.Now()
				a.mu.Lock()
				a.job.Done, a.job.Total, a.job.Now = d, t, now
				a.touch()
				a.mu.Unlock()
			}
		}
		c, e := writeCard(ctx, v, old, want, find, title, cov, png, a.secret, step)
		if e == nil {
			a.mu.Lock()
			d, t := a.job.Done, a.job.Total
			a.mu.Unlock()
			a.equip(ctx, root, old, &c, emu, carry, step)
			a.mu.Lock()
			a.job.Done, a.job.Total = d, t
			a.mu.Unlock()
			c.Mac = c.sign(a.secret)
			c.Note, c.From = note, from
			if note != "" { // somebody without KORT should be able to find it
				os.WriteFile(filepath.Join(root, folder, "KORT.url"), []byte("[InternetShortcut]\r\nURL=https://fenerhotspur.github.io/fyr/app/kort/\r\n"), 0o644)
			}
			e = putCard(root, c)
		}
		stop()
		a.mu.Lock()
		defer a.mu.Unlock()
		if e != nil {
			a.say("card not made: %v", e)
			a.job.State = code(e)
			if old != nil { // some games may be gone, the rest still work
				if left, e := readCard(root); e == nil {
					if it := a.item(left.ID); it != nil {
						it.Card.Games, it.Card.Mac = left.Games, left.Mac
						a.save()
					}
				}
			}
		} else {
			a.job.State, a.job.ID = "done", c.ID
			a.read(&c)
			if it := a.item(c.ID); it != nil {
				it.Card = c // the log stays
			} else {
				if before != nil { // the card was used again: its old place on the shelf goes to the new one
					a.drop(before.ID)
				}
				a.store.Shelf = append(a.store.Shelf, Item{Card: c})
			}
			if it := a.item(c.ID); len(art) > 0 {
				it.Art = os.WriteFile(a.artFile(c.ID), art, 0o600) == nil
			}
			a.save()
			a.say("card made: %d games", len(c.Games))
		}
		if s := a.slot(root); s != nil {
			s.Busy, s.Card, s.Mine = false, nil, false
			if c, e := readCard(root); e == nil { // known: it doesn't start by itself right after it was made
				s.Card, s.Mine = &c, a.trusts(c)
			}
		}
		a.touch()
	}()
	return "ok"
}

// empty takes the last games off a card. Its place on the shelf stays.
func (a *App) empty(root, id string) string {
	a.mu.Lock()
	defer a.mu.Unlock()
	s := a.slot(root)
	if s == nil || s.Card == nil || s.Card.ID != id || !a.trusts(*s.Card) {
		return "gone"
	}
	if s.Busy || a.job.State == "work" || (a.busy() && a.playing.Root == root) {
		return "busy"
	}
	c := *s.Card
	s.Busy, a.job = true, Job{State: "work", Kind: "make", Seq: a.job.Seq + 1}
	a.touch()
	go func() {
		e := emptyCard(root, c)
		a.mu.Lock()
		defer a.mu.Unlock()
		a.job.State, a.job.ID = "done", ""
		if e != nil {
			a.job.State = code(e)
		}
		a.say("card emptied: %v", e)
		if s := a.slot(root); s != nil {
			s.Busy, s.Card, s.Mine = false, nil, false
			if c, e := readCard(root); e == nil {
				s.Card, s.Mine = &c, a.trusts(c)
			}
		}
		a.touch()
	}()
	return "ok"
}

func (a *App) drop(id string) {
	for i, x := range a.store.Shelf {
		if x.ID == id {
			a.store.Shelf = append(a.store.Shelf[:i:i], a.store.Shelf[i+1:]...)
			os.Remove(a.artFile(id))
			return
		}
	}
}

func (a *App) state() map[string]any {
	p, pn := "", 0
	if a.playing != nil {
		p, pn = a.playing.ID, a.playing.N
	}
	sl, sh := a.slots, a.store.Shelf
	if sl == nil {
		sl = []Slot{}
	}
	if sh == nil {
		sh = []Item{}
	}
	sys := map[string]any{} // what can be played here, and with what
	for id, s := range systems {
		sys[id] = map[string]any{"name": s.name, "ok": a.store.Settings.Emu.Own[id] != "" || a.store.Settings.Emu.core(id) != ""}
	}
	return map[string]any{"systems": sys, "v": a.v, "slots": sl, "shelf": sh, "settings": a.store.Settings, "scene": a.scene, "job": a.job, "playing": p, "playingGame": pn, "health": a.health, "healthID": a.healthID, "version": version}
}

func (a *App) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	if r.Host != a.addr { // another site pointing its name at this computer
		http.Error(w, "no", 403)
		return
	}
	if r.URL.Path == "/" && r.Method == "GET" {
		h.Set("Content-Type", "text/html; charset=utf-8")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self' data: blob:; base-uri 'none'; form-action 'none'")
		w.Write(page) // holds no secret: without the token from the address it can do nothing
		return
	}
	if r.Header.Get("X-Kort") != a.token {
		http.Error(w, "no", 403)
		return
	}
	out := func(x any) { h.Set("Content-Type", "application/json"); json.NewEncoder(w).Encode(x) }
	a.mu.Lock()
	a.seen = time.Now()
	a.mu.Unlock()
	if r.Method == "GET" {
		switch {
		case r.URL.Path == "/api/state":
			a.mu.Lock()
			if r.URL.Query().Get("v") == fmt.Sprint(a.v) {
				c := a.wake
				a.mu.Unlock()
				select {
				case <-c:
				case <-time.After(20 * time.Second):
				case <-r.Context().Done():
					return
				}
				a.mu.Lock()
			}
			b, _ := json.Marshal(a.state())
			a.seen = time.Now()
			a.mu.Unlock()
			h.Set("Content-Type", "application/json")
			w.Write(b)
		case r.URL.Path == "/api/games":
			out(a.scan(r.URL.Query().Get("fresh") != ""))
		case strings.HasPrefix(r.URL.Path, "/api/art/"):
			id := strings.TrimPrefix(r.URL.Path, "/api/art/")
			if !reArt.MatchString(id) {
				http.NotFound(w, r)
				return
			}
			b, e := os.ReadFile(a.artFile(id))
			if e != nil {
				http.NotFound(w, r)
				return
			}
			h.Set("Content-Type", http.DetectContentType(b))
			w.Write(b)
		default:
			http.NotFound(w, r)
		}
		return
	}
	if r.Method != "POST" {
		http.Error(w, "no", 405)
		return
	}
	var q struct {
		Root, ID, Title, Png, Art, What, Sys, Store, Ref, File, Note, From, Lang string
		On                                                                       bool
		N                                                                        int
		Want                                                                     []Want
		Cover                                                                    Cover
		Settings                                                                 Settings
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<20)).Decode(&q) != nil {
		http.Error(w, "bad", 400)
		return
	}
	png, ok1 := picture(q.Png, 6<<20)
	art, ok2 := picture(q.Art, 3<<20)
	if !ok1 || !ok2 {
		http.Error(w, "picture", 400)
		return
	}
	q.Cover.tidy()
	res := "ok"
	switch r.URL.Path {
	case "/api/make":
		res = a.make(q.Root, q.ID, name(q.Title), strings.TrimSpace(cut(q.Note, 600)), strings.TrimSpace(cut(q.From, 60)), q.Want, q.Cover, png, art)
	case "/api/cancel":
		a.mu.Lock()
		if a.stop != nil {
			a.stop()
		}
		a.mu.Unlock()
	case "/api/play": // from the shelf: an installed game needs no card
		a.mu.Lock()
		it, busy := a.item(q.ID), a.busy()
		var c Card
		root := ""
		if it != nil {
			c = it.Card
			for _, s := range a.slots {
				if s.Card != nil && s.Card.ID == c.ID {
					root = s.Root
				}
			}
		}
		a.mu.Unlock()
		switch {
		case it == nil:
			res = "gone"
		case busy:
			res = "playing"
		case q.N < 0 || q.N >= len(c.Games):
			res = "gone"
		case c.Games[q.N].Kind != "key" && root == "":
			res = "insert"
		default:
			res = a.play(c, root, q.N)
		}
	case "/api/playcard", "/api/trust":
		a.mu.Lock()
		s := a.slot(q.Root)
		var c *Card
		ok := false
		if s != nil && s.Card != nil && s.Card.ID == q.ID && !s.Busy {
			c = s.Card
			if r.URL.Path == "/api/trust" && !a.trusts(*c) {
				a.store.Trusted = append(a.store.Trusted, c.print())
				s.Mine = true
				a.save()
			}
			ok = a.trusts(*c)
		}
		busy := a.busy()
		a.mu.Unlock()
		switch {
		case !ok:
			res = "gone"
		case busy:
			res = "playing"
		case q.N == -2: // only trusted: the owner wants to change the card
		case q.N < 0: // only trusted for now; the owner picks a game next
			if len(c.Games) > 1 {
				a.tell("pick", q.Root, c)
			} else {
				res = a.play(*c, q.Root, 0)
			}
		default:
			res = a.play(*c, q.Root, q.N)
		}
	case "/api/install":
		if !reSteam.MatchString(q.ID) {
			res = "gone"
		} else if _, e := launch(Start{URL: "steam://install/" + q.ID}); e != nil {
			res = "failed"
		}
	case "/api/cover":
		a.mu.Lock()
		if it := a.item(q.ID); it == nil {
			res = "gone"
		} else {
			it.Cover, it.Title = q.Cover, name(q.Title)
			it.Note, it.From = strings.TrimSpace(cut(q.Note, 600)), strings.TrimSpace(cut(q.From, 60))
			a.read(&it.Card)
			if len(art) > 0 {
				it.Art = os.WriteFile(a.artFile(q.ID), art, 0o600) == nil
			}
			a.save()
			for i, s := range a.slots { // the card itself gets the new cover when it's in
				if s.Card != nil && s.Card.ID == q.ID && !s.Busy {
					b, _ := json.MarshalIndent(it.Card, "", " ")
					d := filepath.Join(s.Root, folder)
					if writeSafe(filepath.Join(d, "cover.png"), png) != nil || writeSafe(filepath.Join(d, "card.json"), b) != nil {
						res = "write"
					} else {
						c := it.Card
						a.slots[i].Card = &c
					}
				}
			}
			a.touch()
		}
		a.mu.Unlock()
	case "/api/forget":
		a.mu.Lock()
		a.drop(q.ID)
		a.save()
		a.touch()
		a.mu.Unlock()
	case "/api/settings":
		s := q.Settings
		if s.LabelW < 10 || s.LabelW > 60 || s.LabelH < 10 || s.LabelH > 80 || len(s.Lang) > 5 {
			res = "bad"
			break
		}
		if s.Login != loginGet() {
			if e := loginSet(s.Login); e != nil {
				a.say("sign-in start: %v", e)
				res = "login"
			}
			s.Login = loginGet()
		}
		a.mu.Lock()
		s.Roms, s.Emu, s.Extra = a.store.Settings.Roms, a.store.Settings.Emu, a.store.Settings.Extra // those only change through a Windows dialog
		a.store.Settings = s
		a.save()
		a.touch()
		a.mu.Unlock()
	case "/api/pick": // a Windows dialog, so the page never types a path to a program
		p := pick(q.What)
		if p == "" {
			res = "none"
			break
		}
		if q.What == "game" {
			m := picked(p)
			a.mu.Lock()
			a.picked = ""
			if m["r"] == "ok" {
				a.picked = p
			}
			a.mu.Unlock()
			out(m)
			return
		}
		a.mu.Lock()
		s := &a.store.Settings
		switch {
		case q.What == "roms":
			for _, x := range s.Roms {
				if strings.EqualFold(x, p) {
					p = ""
				}
			}
			if p != "" {
				s.Roms = append(s.Roms, p)
			}
		case q.What == "retroarch":
			s.Emu.RetroArch = p
		case q.What == "own" && systems[q.Sys].name != "":
			if s.Emu.Own == nil {
				s.Emu.Own = map[string]string{}
			}
			s.Emu.Own[q.Sys] = p
		}
		a.games = nil
		a.save()
		a.touch()
		a.mu.Unlock()
	case "/api/extra":
		r, k := a.addExtra(q.Title, q.Sys)
		out(map[string]string{"r": r, "key": k})
		return
	case "/api/unextra": // only out of the list; the file stays where it is
		a.mu.Lock()
		for i, x := range a.store.Settings.Extra {
			if x.ID == q.Ref {
				a.store.Settings.Extra = append(a.store.Settings.Extra[:i:i], a.store.Settings.Extra[i+1:]...)
				a.games = nil
				a.save()
				a.touch()
				break
			}
		}
		a.mu.Unlock()
	case "/api/unroms":
		a.mu.Lock()
		if l := a.store.Settings.Roms; q.N >= 0 && q.N < len(l) {
			a.store.Settings.Roms = append(l[:q.N:q.N], l[q.N+1:]...)
			a.games = nil
			a.save()
			a.touch()
		}
		a.mu.Unlock()
	case "/api/unown":
		a.mu.Lock()
		delete(a.store.Settings.Emu.Own, q.Sys)
		a.save()
		a.touch()
		a.mu.Unlock()
	case "/api/find":
		a.mu.Lock()
		on := a.store.Settings.Covers
		a.mu.Unlock()
		if !on {
			out([]string{})
			return
		}
		ask := Ask{Store: q.Store, Ref: q.Ref, Title: cut(q.Title, 120), Sys: q.Sys, File: q.File, Wide: q.On}
		netDown.Store(false)
		l := pictures(ask, places())
		a.say("covers for %q %s%s: %d, offline %v", ask.Title, ask.Store, ask.Sys, len(l), netDown.Load())
		if len(l) == 0 && netDown.Load() {
			l = []string{"offline"}
		}
		out(l)
		return
	case "/api/check", "/api/fix", "/api/remove":
		res = a.task(strings.TrimPrefix(r.URL.Path, "/api/"), q.Root, q.ID, q.N)
	case "/api/about":
		out(a.about(q.ID, ""))
		return
	case "/api/info":
		a.mu.Lock()
		c := Card{}
		if it := a.item(q.ID); it != nil {
			c = it.Card
		}
		for _, s := range a.slots {
			if s.Card != nil && s.Card.ID == q.ID {
				c = *s.Card
			}
		}
		a.mu.Unlock()
		if q.N < 0 || q.N >= len(c.Games) {
			out(nil)
			return
		}
		out(a.info(c.Games[q.N], q.Lang))
		return
	case "/api/gameart":
		out(map[string]string{"art": a.gameArt(tag(q.Store, q.Ref, q.Sys, q.Title), art)})
		return
	case "/api/done":
		a.mu.Lock()
		if it := a.item(q.ID); it != nil && q.N >= 0 && q.N < len(it.Games) {
			it.log(it.Games[q.N].tag(), func(l *Log) { l.Done = q.On })
			a.save()
			a.touch()
		}
		a.mu.Unlock()
	case "/api/read":
		a.mu.Lock()
		if s := a.slot(q.Root); s != nil && s.Card != nil && s.Card.ID == q.ID {
			a.read(s.Card)
		}
		a.mu.Unlock()
	case "/api/empty":
		res = a.empty(q.Root, q.ID)
	case "/api/open":
		res = a.open(q.Root)
	case "/api/show":
		a.show()
	case "/api/quit":
		out(map[string]string{"r": "ok"})
		go func() { time.Sleep(200 * time.Millisecond); quit() }()
		return
	default:
		http.NotFound(w, r)
		return
	}
	out(map[string]string{"r": res})
}

func (a *App) url() string { return "http://" + a.addr + "/#" + a.token }

// show brings the window forward, or opens it.
func (a *App) show() {
	a.mu.Lock()
	open, couch := time.Since(a.seen) < 25*time.Second, a.store.Settings.Couch
	a.mu.Unlock()
	if open && front() {
		return
	}
	if e := window(a.url(), filepath.Join(a.dir, "window"), couch); e != nil {
		a.say("window: %v", e)
	}
}

func run(dir string, background bool, card string) error {
	// one KORT at a time: a second start only shows the first one's window
	rp := filepath.Join(dir, "running.json")
	path, body := "/api/show", map[string]string{}
	if card != "" {
		path, body = "/api/open", map[string]string{"root": card}
	}
	if other(dir, path, body) {
		return nil
	}
	a, e := openApp(dir)
	if e != nil {
		return e
	}
	l, e := net.Listen("tcp", "127.0.0.1:0")
	if e != nil {
		return e
	}
	a.addr = l.Addr().String()
	b, _ := json.Marshal(map[string]string{"Addr": a.addr, "Token": a.token})
	if e := writeSafe(rp, b); e != nil {
		return e
	}
	a.say("%s %s", mark[:4], version)
	go http.Serve(l, a)
	go a.watch(card)
	if !background {
		a.show()
	}
	tray(a)
	a.mu.Lock()
	a.bank()
	a.mu.Unlock()
	os.Remove(rp)
	return nil
}
