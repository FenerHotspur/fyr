package main

// What is written on a card, who may start from it, and how it gets there. Everything lives in one folder, \KORT; nothing else on the card is touched.

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

type Cover struct {
	Style int    `json:"style"`
	Pal   int    `json:"pal"`
	Seed  int    `json:"seed"`
	Sub   string `json:"sub"`
	Num   string `json:"num"`
	Frame int    `json:"frame,omitempty"` // 1: picture from edge to edge with a coloured spine
	Bare  bool   `json:"bare,omitempty"`  // the picture already has the name of the game on it
}

// Entry is one game on a card. A card can hold many.
type Entry struct {
	Kind  string `json:"kind"`  // key: the game is on the PC; full: the game is on the card; lib: a Steam game on the card, in a Steam library of its own; rom: a cartridge dump on the card
	Store string `json:"store"` // steam, gog, epic, rom
	Ref   string `json:"ref,omitempty"`
	Title string `json:"title"`
	Sys   string `json:"sys,omitempty"`  // rom: which console
	Dir   string `json:"dir,omitempty"`  // full, rom: folder under \KORT\games
	File  string `json:"file,omitempty"` // full: the program; rom: the dump
	Args  string `json:"args,omitempty"`
	Work  string `json:"work,omitempty"`
	Hash  string `json:"hash,omitempty"` // full: of the program
	Size  int64  `json:"size,omitempty"`
	Own   bool   `json:"own,omitempty"` // lib: KORT put it there, so KORT may take it away
}
type Card struct {
	Kort  int               `json:"kort"`
	ID    string            `json:"id"`
	Title string            `json:"title"`
	Made  string            `json:"made"`
	Games []Entry           `json:"games"`
	Cover Cover             `json:"cover"`
	Note  string            `json:"note,omitempty"` // a gift: shown once when the card goes into another computer
	From  string            `json:"from,omitempty"`
	By    string            `json:"by,omitempty"`  // "phone": last changed in the Android app, which can't sign
	Emu   map[string]string `json:"emu,omitempty"` // RetroArch on the card: its program files and their hashes
	Mac   string            `json:"mac"`
}

const (
	folder = "KORT"
	large  = 32 << 20 // of card.json: only so that a strange card can't fill the memory. The number of games has no limit but the room on the card
)

var (
	errCard    = errors.New("card")
	errSpace   = errors.New("space")
	errFAT     = errors.New("fat32")
	errWrite   = errors.New("write")
	errRead    = errors.New("read")
	errChange  = errors.New("changed")
	errLib     = errors.New("steamlib")
	errMissing = errors.New("missing")
	errEmu     = errors.New("emulator")
	reDir      = regexp.MustCompile(`^g[0-9a-f]{16}$`)
)

func newID() string { b := make([]byte, 8); rand.Read(b); return hex.EncodeToString(b) }

// face is the part of a card that decides what gets started.
func (c Card) face() []byte {
	x := []any{c.Kort, c.ID, c.Games}
	if len(c.Emu) > 0 {
		x = append(x, c.Emu)
	}
	b, _ := json.Marshal(x)
	return b
}
func (c Card) sign(secret []byte) string {
	h := hmac.New(sha256.New, secret)
	h.Write(c.face())
	return hex.EncodeToString(h.Sum(nil))
}
func (c Card) mine(secret []byte) bool {
	a, e := hex.DecodeString(c.Mac)
	b, _ := hex.DecodeString(c.sign(secret))
	return e == nil && hmac.Equal(a, b)
}
func (c Card) print() string { h := sha256.Sum256(c.face()); return hex.EncodeToString(h[:]) }

func (e Entry) valid() bool {
	if e.Title == "" || len(e.Title) > 300 {
		return false
	}
	switch e.Kind {
	case "key":
		return okRef(e.Store, e.Ref) && e.File+e.Args+e.Work+e.Dir == ""
	case "full":
		return (e.Store == "gog" || e.Store == "epic" || e.Store == "amazon" || e.Store == "own") && (e.Sys == "" || systems[e.Sys].name != "") && okRef(e.Store, e.Ref) && reDir.MatchString(e.Dir) && inside(e.File) && strings.EqualFold(filepath.Ext(e.File), ".exe") && (e.Work == "" || inside(e.Work)) && len(e.Hash) == 64
	case "lib":
		return e.Store == "steam" && okRef(e.Store, e.Ref) && okFolder(e.Dir) && e.File+e.Args+e.Work == ""
	case "rom":
		_, ok := systems[e.Sys]
		return ok && e.Store == "rom" && reDir.MatchString(e.Dir) && inside(e.File) && romFile(e.File) && e.Args+e.Work == ""
	}
	return false
}
func (c Card) valid() bool {
	if c.Kort != 1 || !reArt.MatchString(c.ID) || c.Title == "" || len(c.Title) > 300 || len(c.Games) == 0 {
		return false
	}
	for _, e := range c.Games {
		if !e.valid() {
			return false
		}
	}
	return true
}

func readCard(root string) (c Card, e error) {
	f, e := os.Open(filepath.Join(root, folder, "card.json"))
	if e != nil {
		return
	}
	defer f.Close()
	b, e := io.ReadAll(io.LimitReader(f, large))
	if e == nil {
		e = json.Unmarshal(b, &c)
	}
	if e == nil && !c.valid() {
		e = errCard
	}
	c.Note, c.From = cut(c.Note, 600), cut(c.From, 60)
	return
}

func putCard(root string, c Card) error {
	b, _ := json.MarshalIndent(c, "", " ")
	if writeSafe(filepath.Join(root, folder, "card.json"), b) != nil {
		return errWrite
	}
	if back, e := readCard(root); e != nil || back.print() != c.print() {
		return errWrite
	}
	return nil
}

func fileHash(p string) (string, error) {
	f, e := os.Open(p)
	if e != nil {
		return "", e
	}
	defer f.Close()
	h := sha256.New()
	_, e = io.Copy(h, f)
	return hex.EncodeToString(h.Sum(nil)), e
}

type Vol struct {
	Root  string `json:"root"`
	Label string `json:"label"`
	FS    string `json:"fs"`
	Free  int64  `json:"free"`
	Total int64  `json:"total"`
}

// Want is one line of the list the owner put together: a game to add, or one that is already on the card (Keep is its place there, counted from 1).
type Want struct {
	Key  string
	Full bool
	Keep int
}

// Steam games on a card live where Steam itself looks: in SteamLibrary on the drive.
func steamApps(root string) string { return filepath.Join(root, "SteamLibrary", "steamapps") }

// dropLib takes Steam games off the card, but only those KORT put there.
func dropLib(root string, l []Entry, stay func(ref string) bool) (freed int64, err error) {
	for _, e := range l {
		if e.Kind != "lib" || !e.Own || !e.valid() || stay(e.Ref) {
			continue
		}
		if er := wipe(filepath.Join(steamApps(root), "common", e.Dir)); er != nil { // the manifest stays, so it can be tried again
			err = er
			continue
		}
		os.Remove(filepath.Join(steamApps(root), "appmanifest_"+e.Ref+".acf"))
		freed += e.Size
	}
	return
}

// wipe deletes a folder KORT made. Virus scanners and File Explorer hold files for a moment, so it tries for a while.
func wipe(p string) error {
	for i := 0; ; i++ {
		e := os.RemoveAll(p)
		if e == nil {
			return nil
		}
		if i == 12 {
			return errInUse
		}
		filepath.WalkDir(p, func(q string, d fs.DirEntry, e error) error { // a read-only file can't be deleted on Windows
			if e == nil {
				os.Chmod(q, 0o755)
			}
			return nil
		})
		time.Sleep(250 * time.Millisecond)
	}
}

// emptyCard takes everything off but the saves and KORT itself. The card forgets its games first.
func emptyCard(root string, c Card) error {
	dir := filepath.Join(root, folder)
	if _, e := dropLib(root, c.Games, func(string) bool { return false }); e != nil {
		return e
	}
	if e := os.Remove(filepath.Join(dir, "card.json")); e != nil && !os.IsNotExist(e) {
		return errWrite
	}
	for _, n := range []string{"cover.png", "check.json", "KORT.url"} {
		os.Remove(filepath.Join(dir, n))
	}
	if e := wipe(filepath.Join(dir, "RetroArch")); e != nil {
		return e
	}
	return wipe(filepath.Join(dir, "games"))
}

type file struct {
	from, rel string
	size      int64
}

// filesOf lists what has to be copied for a game.
func filesOf(g Game) (l []file, err error) {
	if g.Store == "rom" {
		for _, n := range romParts(g.Ref) {
			st, e := os.Stat(filepath.Join(filepath.Dir(g.Ref), n))
			if e != nil || !st.Mode().IsRegular() {
				return nil, errRead
			}
			l = append(l, file{filepath.Join(filepath.Dir(g.Ref), n), n, st.Size()})
		}
		return
	}
	err = filepath.WalkDir(g.Dir, func(p string, d fs.DirEntry, e error) error {
		if e != nil || !d.Type().IsRegular() {
			return e
		}
		st, e := d.Info()
		if e != nil {
			return e
		}
		rel, e := filepath.Rel(g.Dir, p)
		l = append(l, file{p, rel, st.Size()})
		return e
	})
	if err != nil || len(l) == 0 { // an empty folder is not a game
		err = errRead
	}
	return
}

// writeCard puts the wanted games on a card, in that order. Games that stay are not copied again. If it stops half-way, the card still works with the games that were already there.
func writeCard(ctx context.Context, v Vol, old *Card, want []Want, find func(string) *Game, title string, cov Cover, png, secret []byte, step func(done, total int64, now string)) (c Card, err error) {
	c = Card{Kort: 1, ID: newID(), Title: title, Made: time.Now().Format("2006-01-02"), Cover: cov}
	if old != nil {
		c.ID, c.Made = old.ID, old.Made
	}
	type part struct {
		at    int
		files []file
		g     Game
	}
	var parts []part
	var total int64
	var keep []Entry
	stay := map[string]bool{}
	for _, x := range want {
		if x.Keep > 0 {
			if old == nil || x.Keep > len(old.Games) {
				return c, errCard
			}
			e := old.Games[x.Keep-1]
			if stay[e.Dir] && e.Dir != "" {
				return c, errCard
			}
			stay[e.Dir] = true
			keep = append(keep, e)
			c.Games = append(c.Games, e)
			continue
		}
		g := find(x.Key)
		if g == nil {
			return c, errMissing
		}
		e := Entry{Kind: "key", Store: g.Store, Ref: g.Ref, Title: g.Title, Sys: g.Sys}
		if g.Store == "steam" && x.Full && g.Full && !strings.EqualFold(filepath.Clean(g.Lib), filepath.Clean(steamApps(v.Root))) && !isFile(filepath.Join(steamApps(v.Root), "appmanifest_"+g.Ref+".acf")) && !isDir(filepath.Join(steamApps(v.Root), "common", filepath.Base(g.Dir))) {
			l, er := filesOf(*g)
			if er != nil {
				return c, er
			}
			e.Kind, e.Dir, e.Own = "lib", filepath.Base(g.Dir), true
			for _, f := range l {
				if f.size >= 4<<30 && strings.HasPrefix(strings.ToUpper(v.FS), "FAT") {
					return c, errFAT
				}
				e.Size += f.size
			}
			total += e.Size
			parts = append(parts, part{len(c.Games), l, *g})
		} else if g.Store == "steam" && x.Full && g.Full { // the card already has it
			e.Kind, e.Dir = "lib", filepath.Base(g.Dir)
			if old != nil {
				for _, o := range old.Games {
					e.Own = e.Own || (o.Kind == "lib" && o.Ref == g.Ref && o.Own)
				}
			}
		} else if g.Store == "rom" || (x.Full && g.Full) {
			l, er := filesOf(*g)
			if er != nil {
				return c, er
			}
			e.Dir = "g" + newID()
			for _, f := range l {
				if f.size >= 4<<30 && strings.HasPrefix(strings.ToUpper(v.FS), "FAT") {
					return c, errFAT
				}
				e.Size += f.size
			}
			total += e.Size
			if g.Store == "rom" {
				e.Kind, e.Ref, e.Sys, e.File = "rom", "", g.Sys, filepath.Base(g.Ref)
			} else {
				e.Kind, e.File, e.Args, e.Work = "full", filepath.ToSlash(g.Exe), g.Args, filepath.ToSlash(g.Work)
			}
			parts = append(parts, part{len(c.Games), l, *g})
		}
		c.Games = append(c.Games, e)
	}
	if len(c.Games) == 0 {
		return c, errCard
	}
	dir := filepath.Join(v.Root, folder)
	gd := filepath.Join(dir, "games")
	free := v.Free
	has, _ := os.ReadDir(gd) // what goes away makes room
	for _, d := range has {
		if !stay[d.Name()] {
			filepath.WalkDir(filepath.Join(gd, d.Name()), func(_ string, d fs.DirEntry, e error) error {
				if e == nil && !d.IsDir() {
					if st, e := d.Info(); e == nil {
						free += st.Size()
					}
				}
				return nil
			})
		}
	}
	wanted := map[string]bool{}
	for _, e := range c.Games {
		if e.Kind == "lib" {
			wanted[e.Ref] = true
		}
	}
	if old != nil {
		for _, e := range old.Games {
			if e.Kind == "lib" && e.Own && !wanted[e.Ref] {
				free += e.Size
			}
		}
	}
	if v.Free > 0 && total+16<<20 > free {
		return c, errSpace
	}
	if os.MkdirAll(gd, 0o755) != nil {
		return c, errWrite
	}
	// first the card forgets what goes, so it never promises a game that isn't there
	if len(keep) > 0 {
		k := *old
		k.Games = keep
		k.Mac = k.sign(secret)
		if e := putCard(v.Root, k); e != nil {
			return c, e
		}
	} else if e := os.Remove(filepath.Join(dir, "card.json")); e != nil && !os.IsNotExist(e) {
		return c, errWrite
	}
	if old != nil {
		if _, e := dropLib(v.Root, old.Games, func(r string) bool { return wanted[r] }); e != nil {
			putCard(v.Root, *old) // still on the card, so it stays in the list and can be taken off later
			return c, e
		}
	}
	for _, d := range has {
		if !stay[d.Name()] {
			if e := wipe(filepath.Join(gd, d.Name())); e != nil {
				return c, e
			}
		}
	}
	defer func() {
		if err != nil {
			for _, p := range parts {
				if e := c.Games[p.at]; e.Kind == "lib" {
					dropLib(v.Root, []Entry{e}, func(string) bool { return false })
				} else {
					os.RemoveAll(filepath.Join(gd, e.Dir))
				}
			}
		}
	}()
	var done int64
	buf := make([]byte, 1<<20)
	sums := readSums(v.Root)
	for _, p := range parts {
		e := &c.Games[p.at]
		to, mine := e.place(v.Root), map[string]Sum{}
		sums[e.sumKey()] = mine
		step(done, total, e.Title)
		for _, f := range p.files {
			t := filepath.Join(to, f.rel)
			if os.MkdirAll(filepath.Dir(t), 0o755) != nil {
				return c, errWrite
			}
			sum, er := copyFile(ctx, f.from, t, buf, func(n int64) { done += n; step(done, total, e.Title) })
			if er != nil {
				if ctx.Err() != nil {
					return c, ctx.Err()
				}
				return c, errWrite
			}
			st, er := os.Stat(t)
			if er != nil || st.Size() != f.size {
				return c, errWrite
			}
			mine[filepath.ToSlash(f.rel)] = Sum{f.size, sum, st.ModTime().Unix()}
		}
		if e.Kind == "lib" { // the manifest comes last: Steam never sees half a game
			n := "appmanifest_" + e.Ref + ".acf"
			if _, er := copyFile(ctx, filepath.Join(p.g.Lib, n), filepath.Join(steamApps(v.Root), n), buf, func(int64) {}); er != nil {
				return c, errWrite
			}
		}
		if e.Kind == "full" {
			a, e1 := fileHash(filepath.Join(p.g.Dir, p.g.Exe))
			b, e2 := fileHash(filepath.Join(to, p.g.Exe))
			if e1 != nil || e2 != nil || a != b {
				return c, errWrite
			}
			e.Hash = b
		}
	}
	if ctx.Err() != nil {
		return c, ctx.Err()
	}
	if len(png) > 0 && writeSafe(filepath.Join(dir, "cover.png"), png) != nil {
		return c, errWrite
	}
	on := Sums{}
	for _, e := range c.Games {
		if m := sums[e.sumKey()]; e.Kind != "key" && m != nil {
			on[e.sumKey()] = m
		}
	}
	if writeSums(v.Root, on) != nil {
		return c, errWrite
	}
	c.Mac = c.sign(secret)
	return c, putCard(v.Root, c)
}

func writeSafe(p string, b []byte) error {
	t := p + ".new"
	f, e := os.Create(t)
	if e != nil {
		return e
	}
	_, e = f.Write(b)
	if e == nil {
		e = f.Sync()
	}
	if e2 := f.Close(); e == nil {
		e = e2
	}
	if e == nil {
		e = os.Rename(t, p)
	}
	if e != nil {
		os.Remove(t)
	}
	return e
}

func copyFile(ctx context.Context, from, to string, buf []byte, step func(int64)) (string, error) {
	r, e := os.Open(from)
	if e != nil {
		return "", e
	}
	defer r.Close()
	w, e := os.Create(to)
	if e != nil {
		return "", e
	}
	h := sha256.New()
	for e == nil {
		if e = ctx.Err(); e != nil {
			break
		}
		n, re := r.Read(buf)
		if n > 0 {
			h.Write(buf[:n])
			_, e = w.Write(buf[:n])
			step(int64(n))
		}
		if re == io.EOF {
			break
		}
		if re != nil && e == nil {
			e = re
		}
	}
	if e == nil {
		e = w.Sync()
	}
	if e2 := w.Close(); e == nil {
		e = e2
	}
	return hex.EncodeToString(h.Sum(nil)), e
}

// Start is what a card asks the computer to do. Only these shapes exist: a store's own address, or a program with its folder.
type Start struct{ URL, Exe, Args, Dir string }

func (e Entry) start(root string, games []Game, emu Emulators, more string) (Start, error) {
	if !e.valid() {
		return Start{}, errCard
	}
	base := filepath.Join(root, folder, "games", e.Dir)
	f := filepath.Join(base, filepath.FromSlash(e.File))
	switch e.Kind {
	case "rom":
		if !isFile(f) {
			return Start{}, errChange
		}
		return emu.start(e.Sys, f, more)
	case "full":
		h, er := fileHash(f)
		if er != nil || h != e.Hash {
			return Start{}, errChange
		}
		dir := filepath.Dir(f)
		if e.Work != "" {
			dir = filepath.Join(base, filepath.FromSlash(e.Work))
		}
		return Start{Exe: f, Args: e.Args, Dir: dir}, nil
	}
	for _, g := range games {
		if g.Store != e.Store || g.Ref != e.Ref || !isDir(g.Dir) { // it may have been taken off since the last look
			continue
		}
		switch e.Store {
		case "steam":
			return Start{URL: "steam://rungameid/" + e.Ref}, nil
		case "epic":
			return Start{URL: "com.epicgames.launcher://apps/" + strings.ReplaceAll(e.Ref, ":", "%3A") + "?action=launch&silent=true"}, nil
		case "gog", "amazon", "own":
			if g.Client {
				return Start{URL: "amazon-games://play/" + e.Ref}, nil
			}
			dir := filepath.Dir(filepath.Join(g.Dir, g.Exe))
			if g.Work != "" {
				dir = filepath.Join(g.Dir, g.Work)
			}
			return Start{Exe: filepath.Join(g.Dir, g.Exe), Args: g.Args, Dir: dir}, nil
		}
	}
	if e.Kind == "lib" {
		return Start{}, errLib // on the card, but Steam hasn't been told about this drive
	}
	return Start{}, errMissing
}
