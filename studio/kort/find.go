package main

// Finds the cover of a game. Looks first at what the store's program already keeps on this computer, then asks the store, or the libretro picture archive for dumps.
// Only these hosts are ever asked, only with the name or number of the game, and only when the owner has this switched on.

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

var hosts = map[string]bool{"api.steampowered.com": true, "store.steampowered.com": true, "shared.akamai.steamstatic.com": true, "shared.fastly.steamstatic.com": true, "cdn.cloudflare.steamstatic.com": true, "cdn.akamai.steamstatic.com": true, "api.gog.com": true, "images.gog-statics.com": true, "images.gog.com": true, "cdn1.epicgames.com": true, "cdn2.unrealengine.com": true, "thumbnails.libretro.com": true}

func allowed(u *url.URL) bool {
	return u.Scheme == "https" && hosts[u.Hostname()] && u.Port() == "" && u.User == nil
}

var web = &http.Client{Timeout: 12 * time.Second, CheckRedirect: func(r *http.Request, via []*http.Request) error {
	if len(via) > 4 || !allowed(r.URL) {
		return errors.New("redirect")
	}
	return nil
}}

var slow = &http.Client{Timeout: 90 * time.Second, CheckRedirect: web.CheckRedirect}

func fetch(address string, most int64) ([]byte, error) { return fetchIn(address, most, web) }
func fetchIn(address string, most int64, by *http.Client) ([]byte, error) {
	u, e := url.Parse(address)
	if e != nil || !allowed(u) {
		return nil, errors.New("address")
	}
	q, _ := http.NewRequest("GET", address, nil)
	q.Header.Set("User-Agent", "KORT/"+version)
	r, e := by.Do(q)
	if e != nil {
		netDown.Store(true)
		return nil, e
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return nil, errors.New(r.Status)
	}
	b, e := io.ReadAll(io.LimitReader(r.Body, most+1))
	if e == nil && int64(len(b)) > most {
		e = errors.New("too large")
	}
	return b, e
}
func fetchJSON(address string, into any) bool {
	b, e := fetch(address, 8<<20)
	return e == nil && json.Unmarshal(b, into) == nil
}

func isPicture(b []byte) bool {
	t := http.DetectContentType(b)
	return len(b) > 2000 && (t == "image/jpeg" || t == "image/png" || t == "image/webp")
}

var notName = regexp.MustCompile(`[^\p{L}\p{N}]+`)
var words2 = regexp.MustCompile(`(?i)[®™©]|\b(goty|game of the year|definitive|complete|deluxe|gold|ultimate|enhanced|remastered|anniversary|edition)\b`)

func plain(s string) string { return notName.ReplaceAllString(strings.ToLower(s), "") }

type Ask struct {
	Store, Ref, Title, Sys, File string
	Wide                         bool // he searched himself: everything that looks like it, up to nine
}

// steamLocal: Steam keeps its own pictures in two layouts, old and new.
func steamLocal(root, id string) string {
	c := filepath.Join(root, "appcache", "librarycache")
	l := []string{filepath.Join(c, id+"_library_600x900.jpg"), filepath.Join(c, id, "library_600x900.jpg"), filepath.Join(c, id, "library_capsule.jpg")}
	for _, n := range []string{"library_600x900.jpg", "library_capsule.jpg"} {
		m, _ := filepath.Glob(filepath.Join(c, id, "*", n))
		l = append(l, m...)
	}
	for _, p := range l {
		if isFile(p) {
			return p
		}
	}
	return ""
}

func steamPictures(id string) (l []string) {
	in, _ := json.Marshal(map[string]any{"ids": []any{map[string]any{"appid": num(id)}}, "context": map[string]any{"language": "english", "country_code": "US"}, "data_request": map[string]any{"include_assets": true}})
	var r struct {
		Response struct {
			Items []struct {
				Assets map[string]any `json:"assets"`
			} `json:"store_items"`
		}
	}
	if fetchJSON("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json="+url.QueryEscape(string(in)), &r) && len(r.Response.Items) > 0 {
		a := r.Response.Items[0].Assets
		f, _ := a["asset_url_format"].(string)
		for _, k := range []string{"library_capsule_2x", "library_capsule"} {
			if n, _ := a[k].(string); n != "" && f != "" {
				l = append(l, "https://shared.akamai.steamstatic.com/store_item_assets/"+strings.Replace(f, "${FILENAME}", n, 1))
				break
			}
		}
	}
	return append(l, "https://cdn.cloudflare.steamstatic.com/steam/apps/"+id+"/library_600x900_2x.jpg")
}

// steamSearch: for games from other shops that Steam sells too.
func steamSearch(title string) (ids []string) { return steamLook(title, false) }
func steamLook(title string, wide bool) (ids []string) {
	t := strings.TrimSpace(words2.ReplaceAllString(title, " "))
	var r struct {
		Items []struct {
			ID   int64
			Name string
			Type string
		}
	}
	if !fetchJSON("https://store.steampowered.com/api/storesearch/?l=english&cc=US&term="+url.QueryEscape(t), &r) {
		return
	}
	want := plain(t)
	var near []string
	for _, i := range r.Items {
		n := plain(words2.ReplaceAllString(i.Name, " "))
		id := jsonInt(i.ID)
		if n == want {
			ids = append(ids, id)
		} else if len(want) > 4 && (strings.HasPrefix(n, want) || strings.HasPrefix(want, n)) && len(n) > 4 {
			near = append(near, id)
		} else if wide {
			near = append(near, id)
		}
	}
	ids = append(ids, near...)
	most := 2
	if wide {
		most = 9
	}
	if len(ids) > most {
		ids = ids[:most]
	}
	return
}
func jsonInt(n int64) string { b, _ := json.Marshal(n); return string(b) }

func gogPictures(id string) (l []string) {
	var r struct {
		Links map[string]json.RawMessage `json:"_links"`
	}
	if !fetchJSON("https://api.gog.com/v2/games/"+id, &r) {
		return
	}
	var x struct{ Href string }
	if json.Unmarshal(r.Links["boxArtImage"], &x) == nil && x.Href != "" {
		l = append(l, strings.Replace(x.Href, "{formatter}", "glx_vertical_cover", 1), strings.Replace(strings.Replace(x.Href, "_{formatter}", "", 1), "{formatter}", "", 1))
	}
	return
}

// epicPictures: the Epic program keeps a catalogue with picture addresses on this computer.
func epicPictures(manifests, ref string) (l []string) {
	p := strings.Split(ref, ":")
	if len(p) != 3 || manifests == "" {
		return
	}
	b, e := os.ReadFile(filepath.Join(filepath.Dir(manifests), "Catalog", "catcache.bin"))
	if e != nil || len(b) > 200<<20 {
		return
	}
	d, e := base64.StdEncoding.DecodeString(strings.TrimSpace(string(b)))
	if e != nil {
		return
	}
	var c []struct {
		ID        string
		KeyImages []struct{ Type, URL string }
	}
	if json.Unmarshal(d, &c) != nil {
		return
	}
	for _, x := range c {
		if x.ID == p[1] {
			for _, t := range []string{"DieselGameBoxTall", "OfferImageTall"} {
				for _, k := range x.KeyImages {
					if k.Type == t {
						l = append(l, k.URL)
					}
				}
			}
		}
	}
	return
}

var libretro = map[string]string{"nes": "Nintendo - Nintendo Entertainment System", "snes": "Nintendo - Super Nintendo Entertainment System", "n64": "Nintendo - Nintendo 64", "gb": "Nintendo - Game Boy", "gbc": "Nintendo - Game Boy Color", "gba": "Nintendo - Game Boy Advance", "nds": "Nintendo - Nintendo DS", "vb": "Nintendo - Virtual Boy", "sms": "Sega - Master System - Mark III", "md": "Sega - Mega Drive - Genesis", "gg": "Sega - Game Gear", "s32x": "Sega - 32X", "segacd": "Sega - Mega-CD - Sega CD", "saturn": "Sega - Saturn", "dc": "Sega - Dreamcast", "pce": "NEC - PC Engine - TurboGrafx 16", "ps1": "Sony - PlayStation", "psp": "Sony - PlayStation Portable", "ngp": "SNK - Neo Geo Pocket Color", "ws": "Bandai - WonderSwan Color", "lynx": "Atari - Lynx", "a26": "Atari - 2600", "a78": "Atari - 7800", "arcade": "FBNeo - Arcade Games"}

var reHref = regexp.MustCompile(`href="([^"?/][^"]*\.png)"`)
var badName = regexp.MustCompile("[&*/:`<>?\\\\|\"]")
var lists sync.Map // console → the names of all pictures in the archive

func romPictures(a Ask) (l []string) {
	dir := libretro[a.Sys]
	if dir == "" {
		return
	}
	base := "https://thumbnails.libretro.com/" + url.PathEscape(dir) + "/Named_Boxarts/"
	n := strings.TrimSuffix(filepath.Base(slash(a.File)), filepath.Ext(a.File))
	if n != "" && n != "." {
		l = append(l, base+url.PathEscape(badName.ReplaceAllString(n, "_"))+".png")
	}
	names := archive(a.Sys, base)
	want, best := plain(a.Title), map[int]string{}
	for _, x := range names {
		if plain(romTitle(x)) != want {
			continue
		}
		r := 3
		for i, k := range []string{"Europe", "World", "USA"} {
			if strings.Contains(x, k) && !strings.Contains(x, "Beta") && !strings.Contains(x, "Proto") {
				r = i
				break
			}
		}
		if best[r] == "" {
			best[r] = x
		}
	}
	for i := 0; i < 4; i++ {
		if best[i] != "" {
			l = append(l, base+url.PathEscape(best[i]))
		}
	}
	if a.Wide || len(best) == 0 {
		for _, x := range near(a.Title, names, a.Wide) {
			l = append(l, base+url.PathEscape(x))
		}
	}
	return
}

var netDown atomic.Bool // the last search met a closed door, not an empty shelf
var keepLists string    // where the lists of names are kept

// archive gives the names of all pictures for a console. The list is large, so it may take its time and is kept for a month.
func archive(sys, base string) (names []string) {
	if v, ok := lists.Load(sys); ok {
		return v.([]string)
	}
	p := filepath.Join(keepLists, sys+".json")
	if st, e := os.Stat(p); e == nil && time.Since(st.ModTime()) < 30*24*time.Hour {
		if b, e := os.ReadFile(p); e == nil && json.Unmarshal(b, &names) == nil && len(names) > 0 {
			lists.Store(sys, names)
			return
		}
	}
	b, e := fetchIn(base, 24<<20, slow)
	if e != nil {
		return nil
	}
	for _, m := range reHref.FindAllStringSubmatch(string(b), -1) {
		if x, e := url.PathUnescape(m[1]); e == nil {
			names = append(names, strings.ReplaceAll(x, "&amp;", "&"))
		}
	}
	if len(names) > 0 {
		lists.Store(sys, names)
		if keepLists != "" && os.MkdirAll(keepLists, 0o700) == nil {
			b, _ := json.Marshal(names)
			writeSafe(p, b)
		}
	}
	return
}

var roman = map[string]string{"ii": "2", "iii": "3", "iv": "4", "vi": "6", "vii": "7", "viii": "8", "ix": "9"}
var camel = regexp.MustCompile(`(\p{Ll})(\p{Lu}|\d)`)
var little = map[string]bool{"the": true, "a": true, "of": true, "and": true}

func bits(s string) (l []string) {
	for _, w := range notName.Split(strings.ToLower(camel.ReplaceAllString(s, "$1 $2")), -1) {
		if r := roman[w]; r != "" {
			w = r
		}
		if w != "" && !little[w] {
			l = append(l, w)
		}
	}
	return
}

// near: names that look like the title. Without wide only what is almost the same, because that cover is used without asking.
func near(title string, names []string, wide bool) (out []string) {
	q := bits(title)
	if len(q) == 0 {
		return
	}
	type hit struct {
		name string
		far  int
	}
	var l []hit
	seen := map[string]int{}
	for _, x := range names {
		t := romTitle(x)
		n := bits(t)
		have := map[string]bool{}
		for _, w := range n {
			have[w] = true
		}
		same, digits := 0, true
		for _, w := range q {
			if have[w] {
				same++
			} else if len(w) < 3 && w[0] <= '9' {
				digits = false // "3" is not "2"
			}
		}
		miss, more := len(q)-same, len(n)-same
		if same == 0 || !digits || (wide && miss > len(q)/3) || (!wide && (same < 2 || miss > 0 && more > 0 || miss+more > 1)) {
			continue
		}
		if !wide && more == 1 && miss == 0 && len(n[len(n)-1]) < 3 { // a sequel
			continue
		}
		far := 100*miss + 10*more
		for i, k := range []string{"Europe", "World", "USA"} {
			if strings.Contains(x, k) {
				far -= 3 - i
			}
		}
		for _, k := range []string{"Beta", "Proto", "Demo", "Hack", "Pirate", "Unl"} {
			if strings.Contains(x, k) {
				far += 9
			}
		}
		if i, ok := seen[plain(t)]; ok {
			if far < l[i].far {
				l[i] = hit{x, far}
			}
			continue
		}
		seen[plain(t)] = len(l)
		l = append(l, hit{x, far})
	}
	sort.SliceStable(l, func(a, b int) bool { return l[a].far < l[b].far })
	most := 2
	if wide {
		most = 9
	}
	for _, h := range l[:min(len(l), most)] {
		out = append(out, h.name)
	}
	return
}

// findCovers gives up to three pictures, best first, as data addresses for the window.
func findCovers(a Ask, p Places) []string {
	if a.Wide {
		return wideCovers(a)
	}
	out := []string{}
	seen := map[string]bool{}
	add := func(b []byte) {
		k := string(b[:min(len(b), 4096)])
		if isPicture(b) && !seen[k] && len(out) < 3 {
			seen[k] = true
			out = append(out, "data:"+http.DetectContentType(b)+";base64,"+base64.StdEncoding.EncodeToString(b))
		}
	}
	get := func(l []string, most int) {
		n := 0
		for _, u := range l {
			if len(out) >= 3 || n >= most {
				return
			}
			if b, e := fetch(u, 8<<20); e == nil {
				before := len(out)
				add(b)
				n += len(out) - before
			}
		}
	}
	switch a.Store {
	case "steam":
		if !okRef("steam", a.Ref) {
			return out
		}
		get(steamPictures(a.Ref), 1)
		if len(out) == 0 {
			if f := steamLocal(p.Steam, a.Ref); f != "" {
				if b, e := os.ReadFile(f); e == nil {
					add(b)
				}
			}
		}
	case "gog":
		if okRef("gog", a.Ref) {
			get(gogPictures(a.Ref), 1)
		}
	case "epic":
		get(epicPictures(p.Epic, a.Ref), 1)
	case "rom":
		get(romPictures(a), 3)
		return out
	case "own":
		if a.Sys != "" {
			a.File = ""
			if get(romPictures(a), 3); len(out) > 0 {
				return out
			}
		}
	}
	if len(out) == 0 || a.Store != "steam" {
		for _, id := range steamSearch(a.Title) {
			get(steamPictures(id), 1)
		}
	}
	if len(out) == 0 && a.Store == "amazon" { // many of them are arcade classics
		get(romPictures(Ask{Sys: "arcade", Title: a.Title}), 2)
	}
	return out
}

// wideCovers: his own search, in one console's archive or in the Steam shop. All pictures are fetched at the same time.
func wideCovers(a Ask) []string {
	var l [][]string // one game each: the addresses to try
	if a.Sys != "" {
		a.File = ""
		seen := map[string]bool{}
		for _, u := range romPictures(a) {
			if !seen[u] && len(l) < 9 {
				seen[u] = true
				l = append(l, []string{u})
			}
		}
	} else {
		for _, id := range steamLook(a.Title, true) {
			l = append(l, []string{id})
		}
	}
	got := make([]string, len(l))
	var wg sync.WaitGroup
	for i, x := range l {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if a.Sys == "" {
				x = steamPictures(x[0])
			}
			for _, u := range x {
				if b, e := fetch(u, 8<<20); e == nil && isPicture(b) {
					got[i] = "data:" + http.DetectContentType(b) + ";base64," + base64.StdEncoding.EncodeToString(b)
					return
				}
			}
		}()
	}
	wg.Wait()
	out := []string{}
	for _, x := range got {
		if x != "" {
			out = append(out, x)
		}
	}
	return out
}
