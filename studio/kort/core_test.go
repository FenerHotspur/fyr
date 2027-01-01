package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func put(t *testing.T, p, s string) string {
	t.Helper()
	if e := os.MkdirAll(filepath.Dir(p), 0o755); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(p, []byte(s), 0o644); e != nil {
		t.Fatal(e)
	}
	return p
}
func esc(p string) string { return strings.ReplaceAll(p, `\`, `\\`) }

func world(t *testing.T) (string, Places) {
	d := t.TempDir()
	st, l2 := filepath.Join(d, "Steam"), filepath.Join(d, "lib2")
	put(t, st+"/steamapps/libraryfolders.vdf", "\"libraryfolders\"\n{\n \"0\"\n {\n  \"path\" \""+esc(st)+"\"\n }\n \"1\"\n {\n  \"path\"\t\""+esc(l2)+"\"\n \"apps\" { \"70\" \"1\" }\n }\n}\n")
	put(t, st+"/steamapps/appmanifest_400.acf", "\"AppState\"\n{\n\"appid\" \"400\"\n\"name\" \"Portal \\\"Test\\\"\"\n\"StateFlags\" \"4\"\n\"installdir\" \"Portal\"\n\"SizeOnDisk\" \"123456\"\n}")
	put(t, st+"/steamapps/appmanifest_228980.acf", `"AppState" { "appid" "228980" "name" "Steamworks Common Redistributables" "StateFlags" "4" }`)
	put(t, st+"/steamapps/appmanifest_10.acf", `"AppState" { "appid" "10" "name" "Half downloaded" "StateFlags" "1026" }`)
	put(t, l2+"/steamapps/appmanifest_70.acf", `"AppState" { "appid" "70" "name" "Ældre spil" "StateFlags" "6" "installdir" "x" }`)
	ep := filepath.Join(d, "Manifests")
	put(t, ep+"/a.item", `{"DisplayName":"Celeste","AppName":"Salt","CatalogNamespace":"b671fbc7be424e888c9346a9a6d3d9db","CatalogItemId":"0123abcd","InstallLocation":"`+esc(filepath.Join(d, "cel"))+`","LaunchExecutable":"Celeste.exe","InstallSize":99,"AppCategories":["public","games","applications"],"MainGameAppName":"Salt"}`)
	put(t, ep+"/b.item", `{"DisplayName":"Unreal Engine","AppName":"UE_5.8","CatalogNamespace":"ue","CatalogItemId":"1","LaunchExecutable":"x.exe","AppCategories":["public","engines"]}`)
	put(t, ep+"/c.item", `{"DisplayName":"Bad","AppName":"a&calc","CatalogNamespace":"n","CatalogItemId":"1","LaunchExecutable":"x.exe","AppCategories":["games"]}`)
	put(t, ep+"/d.item", `{broken`)
	os.MkdirAll(filepath.Join(st, "steamapps", "common", "Portal"), 0o755)
	os.MkdirAll(filepath.Join(d, "cel"), 0o755)
	g := filepath.Join(d, "GOG", "Retro")
	put(t, g+"/bin/retro.exe", "MZ game")
	put(t, g+"/data/big.dat", strings.Repeat("x", 3<<20))
	put(t, g+"/goggame-1207658924.info", "\uFEFF"+`{"gameId":"1207658924","playTasks":[{"type":"URLTask","link":"http://x"},{"isPrimary":true,"type":"FileTask","path":"bin\\retro.exe","arguments":"-conf \"..\\a.conf\"","workingDir":"bin"}]}`)
	return d, Places{Steam: st, Epic: ep, GOG: []GOGKey{{"1207658924", "Retro Racer", g, ""}, {"1207658925", "Retro DLC", g, "1207658924"}, {"1207658926", "Gone", filepath.Join(d, "nope"), ""}}}
}

func TestLibraries(t *testing.T) {
	_, p := world(t)
	l := allGames(p, nil)
	var n []string
	for _, g := range l {
		n = append(n, g.Title)
	}
	if got := strings.Join(n, "|"); got != `Celeste|Portal "Test"|Retro Racer|Ældre spil` {
		t.Fatal(got)
	}
	if l[1].Size != 123456 || l[2].Exe != filepath.Join("bin", "retro.exe") || !l[2].Full || !l[1].Full || l[3].Full {
		t.Fatalf("%+v", l)
	}
}

func TestPaths(t *testing.T) {
	for p, want := range map[string]bool{`a\b.exe`: true, `..\b.exe`: false, `a/../../b`: false, `C:\x.exe`: false, `\\srv\x`: false, `/x`: false, ``: false, `a..b/c`: true} {
		if inside(p) != want {
			t.Error(p)
		}
	}
	if okRef("steam", "1 & calc") || okRef("steam", "0") || okRef("epic", "a:b") || okRef("x", "1") || okRef("gog", "12/34567") {
		t.Error("a strange reference was accepted")
	}
}

func TestVDFNeverHangs(t *testing.T) {
	for _, s := range []string{"", "{", "}", `"a`, `"a" {`, strings.Repeat(`"a" {`, 5000), `"a" "b\`, "\x00\xff{}{}"} {
		vdf(s)
	}
}

func finder(l []Game) func(string) *Game {
	return func(k string) *Game {
		for i := range l {
			if l[i].Key == k {
				return &l[i]
			}
		}
		return nil
	}
}

var none = func(a, b int64, n string) {}

func TestKeyCard(t *testing.T) {
	d, p := world(t)
	games, sec, root := allGames(p, nil), []byte("secret"), filepath.Join(d, "card")
	put(t, root+"/DCIM/photo.jpg", "mine")
	c, e := writeCard(context.Background(), Vol{Root: root}, nil, []Want{{Key: "steam:400"}}, finder(games), "Portal", Cover{}, []byte("png"), sec, none)
	if e != nil {
		t.Fatal(e)
	}
	r, e := readCard(root)
	if e != nil || !r.mine(sec) || r.mine([]byte("other PC")) {
		t.Fatal("signature", e)
	}
	s, e := r.Games[0].start(root, games, Emulators{}, "")
	if e != nil || s.URL != "steam://rungameid/400" {
		t.Fatal(s, e)
	}
	if _, e := r.Games[0].start(root, nil, Emulators{}, ""); e != errMissing {
		t.Fatal("a game that isn't installed must be reported", e)
	}
	if b, _ := os.ReadFile(root + "/DCIM/photo.jpg"); string(b) != "mine" {
		t.Fatal("other files were touched")
	}
	c.Games[0].Ref = "70"
	if c.mine(sec) {
		t.Fatal("a changed card still counts as ours")
	}
	s, _ = Entry{Kind: "key", Store: "epic", Ref: games[0].Ref, Title: "x"}.start("", games, Emulators{}, "")
	if s.URL != "com.epicgames.launcher://apps/b671fbc7be424e888c9346a9a6d3d9db%3A0123abcd%3ASalt?action=launch&silent=true" {
		t.Fatal(s.URL)
	}
}

func roms(t *testing.T, d string) string {
	r := filepath.Join(d, "Roms")
	put(t, r+"/snes/Mit spil (Europe) (Rev 1).sfc", "snes")
	put(t, r+"/megadrive/Racer_2 (EU).zip", "zip")
	put(t, r+"/gba/Adventure, The (E) [!].gba", "gba")
	put(t, r+"/psx/Disc/Disc.cue", "FILE \"Disc (Track 1).bin\" BINARY\r\n TRACK 01 MODE2/2352\r\nFILE \"Disc (Track 2).bin\" BINARY\r\n")
	put(t, r+"/psx/Disc/Disc (Track 1).bin", "one")
	put(t, r+"/psx/Disc/Disc (Track 2).bin", "two2")
	put(t, r+"/bios/x.gba", "no")
	put(t, r+"/readme.zip", "which console?")
	put(t, r+"/readme.md", "notes")
	return r
}

func TestRoms(t *testing.T) {
	r := roms(t, t.TempDir())
	var n []string
	for _, g := range allGames(Places{}, []string{r, r}) {
		n = append(n, g.Title+"/"+g.Sys)
	}
	if got := strings.Join(n, "|"); got != "Disc/ps1|Mit spil/snes|Racer 2/md|The Adventure/gba" {
		t.Fatal(got)
	}
}

// One card, many games: make, start each, take one away, add one, stop half-way.
func TestManyGames(t *testing.T) {
	d, p := world(t)
	games, sec, root := allGames(p, []string{roms(t, d)}), []byte("secret"), filepath.Join(d, "card")
	os.MkdirAll(root, 0o755)
	key := func(title string) string {
		for _, g := range games {
			if g.Title == title {
				return g.Key
			}
		}
		t.Fatal(title)
		return ""
	}
	v := Vol{Root: root, FS: "exFAT", Free: 1 << 40}
	var last, tot int64
	c, e := writeCard(context.Background(), v, nil, []Want{{Key: "gog:1207658924", Full: true}, {Key: "steam:400"}, {Key: key("Disc")}, {Key: key("Mit spil")}}, finder(games), "4 in 1", Cover{}, nil, sec, func(a, b int64, n string) { last, tot = a, b })
	if e != nil || last != tot || tot < 3<<20 || len(c.Games) != 4 {
		t.Fatal(e, last, tot)
	}
	base := filepath.Join(root, "KORT", "games")
	s, e := c.Games[0].start(root, nil, Emulators{}, "")
	if e != nil || s.Exe != filepath.Join(base, c.Games[0].Dir, "bin", "retro.exe") || s.Args != `-conf "..\a.conf"` {
		t.Fatalf("%+v %v", s, e)
	}
	ra := put(t, d+"/ra/retroarch.exe", "x")
	emu := Emulators{RetroArch: ra}
	if _, e := c.Games[3].start(root, nil, emu, ""); e != errEmu {
		t.Fatal("no core", e)
	}
	core := put(t, d+"/ra/cores/snes9x_libretro.dll", "x")
	s, e = c.Games[3].start(root, nil, emu, "")
	if want := `-L "` + filepath.FromSlash(core) + `" "` + filepath.Join(base, c.Games[3].Dir, "Mit spil (Europe) (Rev 1).sfc") + `"`; e != nil || filepath.Clean(s.Args) != filepath.Clean(want) {
		t.Fatal(s.Args, want, e)
	}
	for _, f := range []string{"Disc.cue", "Disc (Track 1).bin", "Disc (Track 2).bin"} {
		if !isFile(filepath.Join(base, c.Games[2].Dir, f)) {
			t.Fatal("missing on the card:", f)
		}
	}
	// take the disc away, move Steam first, add the Game Boy Advance game
	c2, e := writeCard(context.Background(), v, &c, []Want{{Keep: 2}, {Keep: 1}, {Key: key("The Adventure")}, {Keep: 4}}, finder(games), "4 in 1", Cover{}, nil, sec, none)
	if e != nil || c2.ID != c.ID || c2.Games[0].Store != "steam" || c2.Games[2].Sys != "gba" {
		t.Fatal(e, c2.Games)
	}
	if l, _ := os.ReadDir(base); len(l) != 3 {
		t.Fatal("left over:", l)
	}
	// stopped half-way: the games that were there still work
	ctx, stop := context.WithCancel(context.Background())
	if _, e := writeCard(ctx, v, &c2, []Want{{Keep: 1}, {Keep: 2}, {Key: key("Disc")}}, finder(games), "x", Cover{}, nil, sec, func(a, b int64, n string) { stop() }); e != context.Canceled {
		t.Fatal("cancel", e)
	}
	r, e := readCard(root)
	if e != nil || len(r.Games) != 2 || !r.mine(sec) {
		t.Fatal("after cancel", e, r.Games)
	}
	if _, e := r.Games[1].start(root, nil, emu, ""); e != nil {
		t.Fatal(e)
	}
	if l, _ := os.ReadDir(base); len(l) != 1 {
		t.Fatal("rest of a cancelled copy", l)
	}
	put(t, filepath.Join(base, r.Games[1].Dir, "bin", "retro.exe"), "MZ something else")
	if _, e := r.Games[1].start(root, nil, emu, ""); e != errChange {
		t.Fatal("a swapped program must not start", e)
	}
	v.Free = 1 << 20
	if _, e := writeCard(context.Background(), v, nil, []Want{{Key: "gog:1207658924", Full: true}}, finder(games), "x", Cover{}, nil, sec, none); e != errSpace {
		t.Fatal("space", e)
	}
	if r, e := readCard(root); e != nil || len(r.Games) != 2 {
		t.Fatal("a card that is too small must stay as it was", e)
	}
	for _, bad := range [][]Want{{}, {{Keep: 9}}, {{Keep: 2}, {Keep: 2}}} {
		if _, e := writeCard(context.Background(), v, &r, bad, finder(games), "x", Cover{}, nil, sec, none); e == nil {
			t.Fatal("accepted", bad)
		}
	}
}

func TestStrangeCards(t *testing.T) {
	root := t.TempDir()
	full := Entry{Kind: "full", Store: "gog", Ref: "1207658924", Title: "x", Dir: "g0123456789abcdef", File: "a.exe", Hash: strings.Repeat("a", 64)}
	rom := Entry{Kind: "rom", Store: "rom", Title: "x", Sys: "gb", Dir: "g0123456789abcdef", File: "a.gb"}
	try := func(e Entry) error {
		b, _ := json.Marshal(Card{Kort: 1, ID: newID(), Title: "x", Games: []Entry{e}})
		put(t, root+"/KORT/card.json", string(b))
		_, err := readCard(root)
		return err
	}
	if try(full) != nil || try(rom) != nil {
		t.Fatal("good cards refused")
	}
	for n, f := range map[string]func(*Entry){"up": func(c *Entry) { c.File = "../../Windows/System32/calc.exe" }, "abs": func(c *Entry) { c.File = "C:/Windows/calc.exe" }, "bat": func(c *Entry) { c.File = "a.bat" }, "work": func(c *Entry) { c.Work = ".." }, "steam": func(c *Entry) { c.Store, c.Ref = "steam", "400" }, "key with program": func(c *Entry) { c.Kind = "key" }, "dir": func(c *Entry) { c.Dir = ".." }} {
		c := full
		f(&c)
		if try(c) == nil {
			t.Error("accepted:", n)
		}
	}
	for n, f := range map[string]func(*Entry){"exe": func(c *Entry) { c.File = "a.exe" }, "quote args": func(c *Entry) { c.Args = "--x" }, "console": func(c *Entry) { c.Sys = "calc" }, "quote": func(c *Entry) { c.File = `a" --config "b.gb` }} {
		c := rom
		f(&c)
		if try(c) == nil {
			t.Error("accepted:", n)
		}
	}
	put(t, root+"/KORT/card.json", strings.Repeat("[", 900000))
	if _, e := readCard(root); e == nil {
		t.Error("nonsense accepted")
	}
}

// A Steam game goes into a Steam library on the card; an Epic game starts from its folder; what KORT didn't put there stays.
func TestSteamAndEpicOnCard(t *testing.T) {
	d, p := world(t)
	put(t, d+"/Steam/steamapps/common/Portal/portal.exe", "MZ")
	put(t, d+"/Steam/steamapps/common/Portal/data/a.vpk", strings.Repeat("v", 2<<20))
	ep := put(t, d+"/EpicGames/Celeste/Celeste.exe", "MZ celeste")
	put(t, p.Epic+"/a.item", `{"DisplayName":"Celeste","AppName":"Salt","CatalogNamespace":"ab","CatalogItemId":"cd","InstallLocation":"`+esc(filepath.Dir(ep))+`","LaunchExecutable":"Celeste.exe","AppCategories":["games"]}`)
	games, sec, root := allGames(p, nil), []byte("s"), filepath.Join(d, "card")
	put(t, root+"/SteamLibrary/steamapps/common/Mine/x.bin", "his own")
	v := Vol{Root: root, Free: 1 << 40}
	c, e := writeCard(context.Background(), v, nil, []Want{{Key: "steam:400", Full: true}, {Key: "epic:ab:cd:Salt", Full: true}, {Key: "steam:70", Full: true}}, finder(games), "x", Cover{}, nil, sec, none)
	if e != nil || c.Games[0].Kind != "lib" || c.Games[1].Kind != "full" || c.Games[2].Kind != "key" {
		t.Fatal(e, c.Games)
	}
	sa := steamApps(root)
	if !isFile(sa+"/appmanifest_400.acf") || !isFile(sa+"/common/Portal/data/a.vpk") {
		t.Fatal("the Steam game isn't on the card")
	}
	if s, e := c.Games[1].start(root, nil, Emulators{}, ""); e != nil || !strings.HasPrefix(s.Exe, root) {
		t.Fatal(s, e)
	}
	if _, e := c.Games[0].start(root, nil, Emulators{}, ""); e != errLib {
		t.Fatal(e)
	}
	// Steam knows the card now, and the copy on the computer is gone
	if g := allGames(Places{Steam: filepath.Join(root, "SteamLibrary")}, nil); len(g) != 1 {
		t.Fatal(g)
	} else if s, e := c.Games[0].start(root, g, Emulators{}, ""); e != nil || s.URL != "steam://rungameid/400" {
		t.Fatal(s, e)
	}
	c, e = writeCard(context.Background(), v, &c, []Want{{Keep: 2}}, finder(games), "x", Cover{}, nil, sec, none)
	if e != nil || isDir(sa+"/common/Portal") || isFile(sa+"/appmanifest_400.acf") || !isFile(sa+"/common/Mine/x.bin") {
		t.Fatal("cleaning up", e)
	}
	ctx, stop := context.WithCancel(context.Background())
	if _, e := writeCard(ctx, v, &c, []Want{{Keep: 1}, {Key: "steam:400", Full: true}}, finder(games), "x", Cover{}, nil, sec, func(a, b int64, n string) { stop() }); e != context.Canceled || isDir(sa+"/common/Portal") {
		t.Fatal("half a game was left", e)
	}
	for _, bad := range []string{"..", ".", "a/b", `a\b`, "C:", "x. ", ""} {
		if okFolder(bad) {
			t.Error(bad)
		}
	}
}

func TestAmazon(t *testing.T) {
	r, e := readTable("testdata/amazon.sqlite", "DbSet")
	if e != nil || len(r) != 60 || r[59]["producttitle"] != "Spil æøå 59" || r[59]["size"] != int64(59e9) || len(r[7]["producttitle"].(string)) != 3000 {
		t.Fatal(e, len(r))
	}
	r, e = readTable("testdata/amazon-wal.sqlite", "DbSet")
	if e != nil || len(r) != 61 || r[60]["producttitle"] != "Kun i WAL" || r[1]["installed"] != int64(0) {
		t.Fatal("the newest changes are missing", e, len(r))
	}
	b, _ := os.ReadFile("testdata/amazon.sqlite")
	for i := 0; i < 400; i++ { // damaged files must never stop KORT
		x := append([]byte{}, b...)
		for k := 0; k < 12; k++ {
			x[(i*7919+k*104729)%len(x)] ^= byte(i + k*31 + 1)
		}
		readTable(put(t, t.TempDir()+"/x", string(x)), "DbSet")
	}
	d := t.TempDir()
	put(t, d+"/Lib/Metal Dog 2/bin/dog.exe", "MZ dog")
	put(t, d+"/Lib/Metal Dog 2/fuel.json", "\uFEFF{\n // how it starts\n \"SchemaVersion\":\"2\",\"Main\":{\"Command\":\"bin\\\\dog.exe\",\"Args\":[\"-rom\",\"metal dog\"],\"WorkingSubdirOverride\":\"bin\"}}")
	put(t, d+"/Lib/Online/o.exe", "MZ")
	put(t, d+"/Lib/Online/fuel.json", `{"Main":{"Command":"o.exe","ClientId":"x","AuthScopes":["games::prime"]}}`)
	put(t, d+"/Lib/Bad/fuel.json", `{"Main":{"Command":"..\\..\\calc.exe"}}`)
	games := allGames(Places{AmazonDirs: []string{d + "/Lib"}}, nil)
	if len(games) != 2 || games[0].Args != `-rom "metal dog"` || !games[0].Full || games[1].Full {
		t.Fatalf("%+v", games)
	}
	root := d + "/card"
	c, e := writeCard(context.Background(), Vol{Root: root, Free: 1 << 40}, nil, []Want{{Key: games[0].Key, Full: true}, {Key: games[1].Key, Full: true}}, finder(games), "x", Cover{}, nil, []byte("s"), none)
	if e != nil || c.Games[0].Kind != "full" || c.Games[1].Kind != "key" {
		t.Fatal(e, c.Games)
	}
	s, e := c.Games[0].start(root, nil, Emulators{}, "")
	if e != nil || !strings.HasPrefix(s.Exe, filepath.Clean(root)) || filepath.Base(s.Dir) != "bin" {
		t.Fatal(s, e)
	}
	if s, _ := c.Games[1].start(root, games, Emulators{}, ""); !strings.HasPrefix(s.URL, "amazon-games://play/folder-Online") {
		t.Fatal(s)
	}
}
