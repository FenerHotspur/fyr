package main

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func quiet(int64, int64, string) {}

// carded: a Steam game and a GOG game, copied to a card.
func carded(t *testing.T) (root string, c Card, games []Game) {
	d, p := world(t)
	put(t, d+"/Steam/steamapps/common/Portal/portal.exe", "MZ")
	put(t, d+"/Steam/steamapps/common/Portal/data/a.vpk", strings.Repeat("v", 2<<20))
	put(t, d+"/cel/Celeste.exe", "MZ c")
	put(t, d+"/cel/data.bin", "levels")
	games = allGames(p, nil)
	root = filepath.Join(d, "card")
	os.MkdirAll(root, 0o755)
	var want []Want
	for _, g := range games {
		if g.Full && (g.Store == "gog" || g.Store == "steam" || g.Store == "epic") {
			want = append(want, Want{Key: g.Key, Full: true})
		}
	}
	if len(want) < 2 {
		t.Fatal("too few games", len(want))
	}
	c, e := writeCard(context.Background(), Vol{Root: root, Free: 1 << 40}, nil, want, finder(games), "x", Cover{}, nil, []byte("k"), quiet)
	if e != nil {
		t.Fatal(e)
	}
	return
}

func TestHealth(t *testing.T) {
	root, c, games := carded(t)
	ctx := context.Background()
	look := func() []Health {
		h, e := checkCard(ctx, root, c, games, quiet)
		if e != nil {
			t.Fatal(e)
		}
		return h
	}
	for _, h := range look() {
		if h.State != "ok" || h.Files == 0 || h.Changed != 0 {
			t.Fatal(h)
		}
	}
	// rot: other content, same time. A save: other content, new time. And one file gone.
	e := c.Games[0]
	n := names(readSums(root)[e.sumKey()])
	f := filepath.Join(e.place(root), n[0])
	st, _ := os.Stat(f)
	b, _ := os.ReadFile(f)
	b[0] ^= 1
	os.WriteFile(f, b, 0o644)
	os.Chtimes(f, st.ModTime(), st.ModTime())
	e2 := c.Games[1]
	f2 := filepath.Join(e2.place(root), names(readSums(root)[e2.sumKey()])[0])
	os.WriteFile(f2, []byte("progress"), 0o644)
	os.Chtimes(f2, time.Now().Add(90*time.Minute), time.Now().Add(90*time.Minute))
	h := look()
	if h[0].State != "bad" || len(h[0].Bad) != 1 || !h[0].Fix || h[1].State != "ok" || h[1].Changed != 1 {
		t.Fatal(h)
	}
	os.Remove(f)
	if h = look(); h[0].State != "bad" {
		t.Fatal(h)
	}
	if e := repair(ctx, root, c, h, games, quiet); e != nil {
		t.Fatal(e)
	}
	if h = look(); h[0].State != "ok" {
		t.Fatal(h)
	}
	if b, _ := os.ReadFile(f2); string(b) != "progress" {
		t.Fatal("a repair touched a save")
	}
	// the computer has another version now: nothing is "repaired" with it
	os.Remove(f)
	src := c.Games[0].source(games, root)
	os.WriteFile(src.file(n[0]), []byte("newer"), 0o644)
	if e := repair(ctx, root, c, look(), games, quiet); e != errRead || isFile(f) || isFile(f+".new") {
		t.Fatal(e)
	}
}

func TestRemove(t *testing.T) {
	root, c, games := carded(t)
	ctx := context.Background()
	for i, e := range c.Games {
		g := e.source(games, root)
		if !mayRemove(*g, games, root, nil) {
			t.Fatal("may not remove", g.Dir)
		}
		// played on the computer since: refuse
		f := filepath.Join(g.Dir, "new.sav")
		os.WriteFile(f, []byte("x"), 0o644)
		if _, er := sameOnCard(ctx, root, e, *g, quiet); er != errDiffers {
			t.Fatal(er)
		}
		os.Remove(f)
		if i == 0 { // played from the card since: fine
			n := ""
			for _, x := range names(readSums(root)[e.sumKey()]) {
				if x != filepath.ToSlash(e.File) {
					n = x
				}
			}
			if n != "" {
				p := filepath.Join(e.place(root), n)
				os.WriteFile(p, []byte("moved on"), 0o644)
				os.Chtimes(p, time.Now().Add(2*time.Hour), time.Now().Add(2*time.Hour))
			}
		}
		l, er := sameOnCard(ctx, root, e, *g, quiet)
		if er != nil {
			t.Fatal(er)
		}
		aside := filepath.Join(t.TempDir(), "aside")
		if er := removeGame(*g, l, aside); er != nil || isDir(g.Dir) || isDir(g.Dir+".kort-removing") {
			t.Fatal(er)
		}
		if g.Store == "steam" && isFile(filepath.Join(g.Lib, "appmanifest_"+g.Ref+".acf")) {
			t.Fatal("Steam would still think it is there")
		}
		if g.Item != "" && (isFile(g.Item) || !isFile(filepath.Join(aside, filepath.Base(g.Item)))) {
			t.Fatal("Epic's note")
		}
		if h, _ := checkCard(ctx, root, c, games, quiet); h[i].State != "ok" {
			t.Fatal("card hurt", h)
		}
	}
}

func TestRemoveStaysAway(t *testing.T) {
	root, c, games := carded(t)
	g := *c.Games[0].source(games, root)
	if mayRemove(g, games, root, []string{filepath.Join(g.Dir, "windows")}) {
		t.Error("something precious inside")
	}
	if x := (Game{Key: "a", Store: "gog", Dir: filepath.Join(g.Dir, "other")}); mayRemove(g, append(games, x), root, nil) {
		t.Error("another game inside")
	}
	for _, d := range []string{"/", "", "relative", root, filepath.Join(root, "x"), filepath.Dir(root)} {
		b := g
		b.Dir = d
		if mayRemove(b, games, root, nil) {
			t.Error("would remove", d)
		}
	}
	l := filepath.Join(t.TempDir(), "link")
	if os.Symlink(g.Dir, l) == nil {
		b := g
		b.Dir = l
		if mayRemove(b, nil, root, nil) {
			t.Error("a link")
		}
	}
	// a file that turned up after the comparison stays, and the folder keeps its name
	fs, _ := filesOf(g)
	p := filepath.Join(g.Dir, "late.txt")
	os.WriteFile(p, []byte("x"), 0o644)
	if e := removeGame(g, fs, t.TempDir()); e != errInUse || !isFile(p) {
		t.Error(e)
	}
}

func TestSaves(t *testing.T) {
	d := t.TempDir()
	a := &App{dir: filepath.Join(d, "home")}
	os.MkdirAll(a.dir, 0o755)
	root := filepath.Join(d, "card")
	ra := filepath.Join(d, "ra")
	put(t, filepath.Join(ra, "retroarch.exe"), "x")
	put(t, filepath.Join(ra, "retroarch.cfg"), "savefile_directory = \":\\mysaves\"\n")
	put(t, filepath.Join(ra, "mysaves", "mGBA", "My Quest (E).srm"), "old progress")
	put(t, filepath.Join(ra, "mysaves", "mGBA", "My Quest (E) 2.srm"), "another game")
	e := Entry{Kind: "rom", Store: "rom", Sys: "gba", Title: "My Quest", File: "My Quest (E).gba"}
	cfg := a.savesOn(root, "c1", e, Emulators{RetroArch: filepath.Join(ra, "retroarch.exe")})
	on := filepath.Join(root, "KORT", "saves", "gba")
	if b, _ := os.ReadFile(filepath.Join(on, "My Quest (E).srm")); string(b) != "old progress" {
		t.Fatal("the save of this computer didn't come along")
	}
	if isFile(filepath.Join(on, "My Quest (E) 2.srm")) {
		t.Fatal("took another game's save")
	}
	if b, _ := os.ReadFile(cfg); !strings.Contains(string(b), `savefile_directory = "`+on+`"`) || !strings.Contains(string(b), `config_save_on_exit = "false"`) {
		t.Fatal(string(b))
	}
	put(t, filepath.Join(on, "My Quest (E).srm"), "further")
	put(t, filepath.Join(on, "My Quest (E).state1"), "state")
	a.savesBack(root, "c1", e)
	os.RemoveAll(root) // the card is lost; a new one gets the saves back
	a.savesOn(root, "c1", e, Emulators{RetroArch: filepath.Join(ra, "retroarch.exe")})
	if b, _ := os.ReadFile(filepath.Join(on, "My Quest (E).srm")); string(b) != "further" || !isFile(filepath.Join(on, "My Quest (E).state1")) {
		t.Fatal("not restored")
	}
}

func TestLogAndNotes(t *testing.T) {
	a, e := openApp(filepath.Join(t.TempDir(), "h"))
	if e != nil {
		t.Fatal(e)
	}
	defer a.log.Close() // Windows can't tidy up an open file
	g := Entry{Kind: "key", Store: "steam", Ref: "7", Title: "A"}
	c := Card{Kort: 1, ID: "0123456789abcdef", Title: "x", Games: []Entry{g}, Note: "Hi", From: "S"}
	a.store.Shelf = []Item{{Card: c}}
	a.playing = &Play{ID: c.ID, Entry: g, time: 61500 * time.Millisecond}
	a.over()
	if l := a.store.Shelf[0].Log[g.tag()]; l == nil || l.Secs != 61 || a.playing != nil {
		t.Fatal(l)
	}
	if a.knows(&c) {
		t.Fatal("new note")
	}
	a.read(&c)
	b, _ := openApp(a.dir)
	defer b.log.Close()
	if !b.knows(&c) || b.store.Shelf[0].Log[g.tag()].Secs != 61 || b.store.Shelf[0].Note != "Hi" {
		t.Fatal("forgot")
	}
}

func TestInfoForReal(t *testing.T) {
	if os.Getenv("KORT_NET") == "" {
		t.Skip("asks the real shops")
	}
	for _, q := range []Ask{{Store: "steam", Ref: "620"}, {Store: "gog", Ref: "1207658924", Title: "The Witcher 3: Wild Hunt"}} {
		i := findInfo(q, "tr")
		if i == nil || i.Text == "" || i.Year == "" {
			t.Error(q, i)
		} else {
			t.Log(*i)
		}
	}
}

// With a real RetroArch on this computer (RA=…, CORE=…, ROM=…): the save ends up on the card and RetroArch's own settings stay the same.
func TestRetroArchForReal(t *testing.T) {
	if os.Getenv("RA") == "" {
		t.Skip("needs RetroArch")
	}
	d := t.TempDir()
	a := &App{dir: filepath.Join(d, "home")}
	os.MkdirAll(a.dir, 0o755)
	cfg := a.savesOn(filepath.Join(d, "card"), "c", Entry{Kind: "rom", Sys: "gb", File: os.Getenv("ROM")}, Emulators{RetroArch: os.Getenv("RA")})
	out, _ := exec.Command("xvfb-run", "-a", "dbus-run-session", os.Getenv("RA"), "--max-frames=100", "-L", os.Getenv("CORE"), "--appendconfig", cfg, os.Getenv("ROM")).CombinedOutput()
	if l := savesOf(filepath.Join(d, "card", "KORT", "saves", "gb"), os.Getenv("ROM")); len(l) != 1 {
		t.Fatal(l, string(out))
	}
}

// Steam knows both copies: the one on the computer is found, never the one on the card.
func TestTwin(t *testing.T) {
	root, c, _ := carded(t)
	d := filepath.Dir(root)
	for _, order := range []string{`"0" { "path" "` + esc(filepath.Join(root, "SteamLibrary")) + `" }`, `"0" { "path" "` + esc(filepath.Join(d, "Steam")) + `" } "1" { "path" "` + esc(filepath.Join(root, "SteamLibrary")) + `" }`} {
		put(t, d+"/Steam/steamapps/libraryfolders.vdf", `"libraryfolders" { `+order+` }`)
		l := steamGames(filepath.Join(d, "Steam"))
		for _, e := range c.Games {
			if e.Kind == "lib" {
				if g := e.source(l, root); g == nil || within(g.Dir, root) {
					t.Fatal(order, g)
				}
			}
		}
	}
	// and with the card's library as the first one in the list
	card := steamGames(filepath.Join(root, "SteamLibrary"))
	pc := steamGames(filepath.Join(d, "Steam"))
	card[0].Twin = &pc[0]
	for _, e := range c.Games {
		if e.Kind == "lib" && within(e.source(card, root).Dir, root) {
			t.Fatal("the card's own copy")
		}
	}
}

// No limit: thousands of dumps on one card, one of them off again, others added.
func TestVeryMany(t *testing.T) {
	d := t.TempDir()
	for i := 0; i < 2500; i++ {
		put(t, filepath.Join(d, "gba", "Game "+strings.Repeat("x", i%7)+" "+string(rune('a'+i%26))+jsonInt(int64(i))+".gba"), "rom"+jsonInt(int64(i)))
	}
	games := romGames([]string{d})
	if len(games) != 2500 {
		t.Fatal(len(games))
	}
	var want []Want
	for i, g := range games {
		games[i].Key = g.Store + ":" + g.Ref
		want = append(want, Want{Key: games[i].Key, Full: true})
	}
	root, sec := filepath.Join(d, "card"), []byte("k")
	os.MkdirAll(root, 0o755)
	v := Vol{Root: root, Free: 1 << 40}
	c, e := writeCard(context.Background(), v, nil, want[:2400], finder(games), "x", Cover{}, nil, sec, quiet)
	if e != nil {
		t.Fatal(e)
	}
	var next []Want
	for i := range c.Games {
		if i != 1200 {
			next = append(next, Want{Keep: i + 1})
		}
	}
	n, e := writeCard(context.Background(), v, &c, append(next, want[2400:]...), finder(games), "x", Cover{}, nil, sec, quiet)
	if e != nil || len(n.Games) != 2499 || n.ID != c.ID {
		t.Fatal(e, len(n.Games))
	}
	if isDir(c.Games[1200].place(root)) || !isFile(filepath.Join(c.Games[1201].place(root), c.Games[1201].File)) {
		t.Fatal("the wrong one went")
	}
	if b, e := readCard(root); e != nil || len(b.Games) != 2499 || !b.mine(sec) {
		t.Fatal(e)
	}
	if l := len(readSums(root)); l != 2499 {
		t.Fatal(l)
	}
}

func TestPutSelf(t *testing.T) {
	d := t.TempDir()
	t.Setenv("KORT_DEV", d)
	if selfExe() != filepath.Join(d, "KORT.exe") {
		t.Skip("uses the development stand-in")
	}
	put(t, d+"/KORT.exe", "new "+string(mark))
	root := filepath.Join(d, "card")
	os.MkdirAll(root, 0o755)
	if !putSelf(root) || !isKort(root+"/KORT.exe") {
		t.Fatal("not there")
	}
	put(t, root+"/KORT.exe", "old "+string(mark))
	if !putSelf(root) {
		t.Fatal("not replaced")
	}
	if b, _ := os.ReadFile(root + "/KORT.exe"); !strings.HasPrefix(string(b), "new") {
		t.Fatal("still the old one")
	}
	put(t, root+"/KORT.exe", "his own file")
	if putSelf(root) {
		t.Fatal("overwrote a file that isn't KORT")
	}
}

func TestExtra(t *testing.T) {
	d := t.TempDir()
	t.Setenv("KORT_DEV", filepath.Join(d, "dev"))
	a, e := openApp(filepath.Join(d, "home"))
	if e != nil {
		t.Fatal(e)
	}
	defer a.log.Close()
	exe := filepath.Join(d, "Ports", "Jump Port", "jump.exe")
	put(t, exe, "MZ game")
	put(t, filepath.Join(d, "Ports", "Jump Port", "data", "a.bin"), "level")
	a.picked = exe
	r, k := a.addExtra("Jumper", "nes")
	g := a.scan(false)
	if r != "ok" || len(g) == 0 || g[0].Key != k || g[0].Sys != "nes" || !g[0].Full || g[0].Size != 12 {
		t.Fatal(r, k, g)
	}
	if mayRemove(g[0], g, filepath.Join(d, "card"), nil) {
		t.Fatal("his own file must never be deleted")
	}
	root := filepath.Join(d, "card")
	os.MkdirAll(root, 0o755)
	find := func(string) *Game { return &g[0] }
	c, e := writeCard(context.Background(), Vol{Root: root, FS: "exFAT"}, nil, []Want{{Key: k, Full: true}}, find, "T", Cover{}, nil, a.secret, func(int64, int64, string) {})
	if e != nil || c.Games[0].Sys != "nes" || c.Games[0].Kind != "full" {
		t.Fatal(e, c)
	}
	st, e := c.Games[0].start(root, nil, Emulators{}, "")
	if e != nil || !strings.HasPrefix(st.Exe, root) || !isFile(filepath.Join(filepath.Dir(st.Exe), "data", "a.bin")) {
		t.Fatal(st, e)
	}
	rom := filepath.Join(d, "x", "my dump.zip")
	put(t, rom, "zip")
	a.picked = rom
	if r, _ := a.addExtra("Jumper", ""); r != "nogame" {
		t.Fatal("a zip without a console")
	}
	a.picked = rom
	if r, k := a.addExtra("Jumper Dump", "nes"); r != "ok" || k != "rom:"+rom {
		t.Fatal(r, k)
	}
	if h, _ := os.UserHomeDir(); picked(filepath.Join(h, "Downloads", "a.exe"))["r"] != "crowded" {
		t.Fatal("the whole Downloads folder would go along")
	}
	if picked(filepath.Join(d, "a.txt"))["r"] != "nogame" {
		t.Fatal("a text file is no game")
	}
}
