package main

// The play log, the note of a gift cartridge, and what the shop says about a game.

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"html"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

type Log struct {
	N    int   `json:"n"`
	Secs int64 `json:"secs"`
	Last int64 `json:"last"`
	Done bool  `json:"done"`
}

// tag names a game the same way on every card.
func tag(store, ref, sys, title string) string {
	if store == "rom" {
		ref = sys + "|" + strings.ToLower(title)
	}
	h := sha256.Sum256([]byte(store + "|" + ref))
	return hex.EncodeToString(h[:8])
}
func (e Entry) tag() string { return tag(e.Store, e.Ref, e.Sys, e.Title) }

func (i *Item) log(t string, f func(*Log)) {
	if i.Log == nil {
		i.Log = map[string]*Log{}
	}
	if i.Log[t] == nil {
		i.Log[t] = &Log{}
	}
	f(i.Log[t])
}

// bank writes the time played so far into the log. Call with the lock held.
func (a *App) bank() {
	p := a.playing
	if p == nil || p.time < time.Second {
		return
	}
	if it := a.item(p.ID); it != nil {
		it.log(p.Entry.tag(), func(l *Log) { l.Secs += int64(p.time / time.Second); l.Last = time.Now().UnixMilli() })
		p.time %= time.Second
		a.save()
	}
}

// over: the game was closed. Call with the lock held.
func (a *App) over() {
	p := a.playing
	if p == nil {
		return
	}
	a.bank()
	if p.Entry.Kind == "rom" && p.Root != "" {
		go a.savesBack(p.Root, p.ID, p.Entry)
	}
	closeHandle(p.h)
	a.playing = nil
}

func cut(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}
func (c *Card) noteID() string {
	if c.Note == "" {
		return ""
	}
	h := sha256.Sum256([]byte(c.ID + c.Note + c.From))
	return hex.EncodeToString(h[:8])
}
func (a *App) read(c *Card) { // call with the lock held
	if id := c.noteID(); id != "" && !a.knows(c) {
		a.store.Notes = append(a.store.Notes, id)
		a.save()
	}
}
func (a *App) knows(c *Card) bool {
	id := c.noteID()
	for _, n := range a.store.Notes {
		if n == id {
			return true
		}
	}
	return id == ""
}

// gameArt keeps the cover of a single game, for the cartridge on the screen.
func (a *App) gameArt(t string, b []byte) string {
	p := filepath.Join(a.dir, "art", "g"+t+".jpg")
	if len(b) > 0 {
		os.WriteFile(p, b, 0o600)
		return ""
	}
	b, e := os.ReadFile(p)
	if e != nil {
		return ""
	}
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(b)
}

// Info is the back of the box. It comes from the shop, and says so.
type Info struct {
	Text    string `json:"text"`
	Year    string `json:"year"`
	By      string `json:"by"`
	Genre   string `json:"genre"`
	Players string `json:"players"`
	From    string `json:"from"`
}

var reTags = regexp.MustCompile(`(?s)<[^>]*>`)
var reYear = regexp.MustCompile(`(19|20)\d\d`)
var steamLang = map[string]string{"tr": "turkish", "da": "danish", "en": "english"}

func clean(s string, n int) string {
	s = strings.Join(strings.Fields(html.UnescapeString(reTags.ReplaceAllString(s, " "))), " ")
	if r := []rune(s); len(r) > n {
		s = string(r[:n])
		if i := strings.LastIndexAny(s, " "); i > n/2 {
			s = s[:i]
		}
		s = strings.TrimRight(s, " ,.;:") + "…"
	}
	return s
}

func steamInfo(id, title, lang string) *Info {
	l := steamLang[lang]
	if l == "" {
		l = "english"
	}
	var r map[string]struct {
		Success bool
		Data    struct {
			Name       string
			Short      string   `json:"short_description"`
			Developers []string `json:"developers"`
			Genres     []struct{ Description string }
			Categories []struct {
				ID          int
				Description string
			}
			Release struct{ Date string } `json:"release_date"`
		}
	}
	if !fetchJSON("https://store.steampowered.com/api/appdetails?cc=US&appids="+id+"&l="+l, &r) || !r[id].Success {
		return nil
	}
	d := r[id].Data
	if title != "" && plain(words2.ReplaceAllString(d.Name, " ")) != plain(words2.ReplaceAllString(title, " ")) {
		return nil // another game with almost the same name
	}
	i := &Info{Text: clean(d.Short, 420), Year: reYear.FindString(d.Release.Date), From: "Steam"}
	if len(d.Developers) > 0 {
		i.By = clean(d.Developers[0], 60)
	}
	var g, p []string
	for _, x := range d.Genres {
		if len(g) < 2 {
			g = append(g, clean(x.Description, 30))
		}
	}
	for _, x := range d.Categories {
		if (x.ID == 2 || x.ID == 24 || x.ID == 39 || x.ID == 37 || x.ID == 36 || x.ID == 38) && len(p) < 3 {
			p = append(p, clean(x.Description, 40))
		}
	}
	i.Genre, i.Players = strings.Join(g, ", "), strings.Join(p, ", ")
	return i
}

func gogInfo(id string) *Info {
	var r struct {
		Description string
		Embedded    struct {
			Product struct {
				Date string `json:"globalReleaseDate"`
			}
			Developers []struct{ Name string }
			Tags       []struct{ Name string }
		} `json:"_embedded"`
	}
	if !fetchJSON("https://api.gog.com/v2/games/"+id, &r) {
		return nil
	}
	i := &Info{Text: clean(r.Description, 420), Year: reYear.FindString(r.Embedded.Product.Date), From: "GOG"}
	if len(r.Embedded.Developers) > 0 {
		i.By = clean(r.Embedded.Developers[0].Name, 60)
	}
	if len(r.Embedded.Tags) > 0 {
		i.Genre = clean(r.Embedded.Tags[0].Name, 30)
	}
	return i
}

func findInfo(a Ask, lang string) *Info {
	if a.Store == "rom" {
		return nil // no shop sells it any more
	}
	if a.Store == "steam" {
		if !reSteam.MatchString(a.Ref) {
			return nil
		}
		return steamInfo(a.Ref, "", lang)
	}
	for _, id := range steamSearch(a.Title) {
		if i := steamInfo(id, a.Title, lang); i != nil {
			return i
		}
	}
	if a.Store == "gog" && reGOG.MatchString(a.Ref) {
		return gogInfo(a.Ref)
	}
	return nil
}

// info: asked once per game and language, then kept.
func (a *App) info(e Entry, lang string) *Info {
	if steamLang[lang] == "" {
		lang = "en"
	}
	p := filepath.Join(a.dir, "info", e.tag()+"-"+lang+".json")
	if b, er := os.ReadFile(p); er == nil {
		i := &Info{}
		if json.Unmarshal(b, i) == nil {
			return i
		}
	}
	a.mu.Lock()
	on := a.store.Settings.Covers
	a.mu.Unlock()
	if !on {
		return nil
	}
	i := details(Ask{Store: e.Store, Ref: e.Ref, Title: e.Title, Sys: e.Sys, File: e.File}, lang)
	if i != nil && os.MkdirAll(filepath.Dir(p), 0o700) == nil {
		b, _ := json.Marshal(i)
		writeSafe(p, b)
	}
	return i
}

// about: everything KORT knows about the games of one cartridge.
func (a *App) about(id, root string) []map[string]any {
	games := a.scan(false)
	a.mu.Lock()
	var c Card
	var logs map[string]*Log
	if it := a.item(id); it != nil {
		c, logs = it.Card, map[string]*Log{}
		for k, l := range it.Log {
			x := *l
			logs[k] = &x
		}
	}
	for _, s := range a.slots {
		if s.Card != nil && s.Card.ID == id {
			c, root = *s.Card, s.Root
		}
	}
	a.mu.Unlock()
	out := []map[string]any{}
	for _, e := range c.Games {
		m := map[string]any{"log": logs[e.tag()]}
		if root != "" && (e.Kind == "full" || e.Kind == "lib") {
			if g := e.source(games, root); g != nil {
				how := "kort"
				if _, ok := uninstaller(*g); ok {
					how = "store"
				}
				m["here"] = map[string]any{"dir": g.Dir, "size": g.Size, "how": how}
			}
		}
		if e.Kind == "rom" && root != "" {
			m["saves"] = len(savesOf(filepath.Join(root, folder, "saves", e.Sys), e.File))
		}
		out = append(out, m)
	}
	return out
}
