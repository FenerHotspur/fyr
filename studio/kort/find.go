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
	"strings"
	"sync"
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

func fetch(address string, most int64) ([]byte, error) {
	u, e := url.Parse(address)
	if e != nil || !allowed(u) {
		return nil, errors.New("address")
	}
	q, _ := http.NewRequest("GET", address, nil)
	q.Header.Set("User-Agent", "KORT/"+version)
	r, e := web.Do(q)
	if e != nil {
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

type Ask struct{ Store, Ref, Title, Sys, File string }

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
func steamSearch(title string) (ids []string) {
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
		}
	}
	ids = append(ids, near...)
	if len(ids) > 2 {
		ids = ids[:2]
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
	var names []string
	if v, ok := lists.Load(a.Sys); ok {
		names = v.([]string)
	} else if b, e := fetch(base, 24<<20); e == nil {
		for _, m := range reHref.FindAllStringSubmatch(string(b), -1) {
			if x, e := url.PathUnescape(m[1]); e == nil {
				names = append(names, strings.ReplaceAll(x, "&amp;", "&"))
			}
		}
		lists.Store(a.Sys, names)
	}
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
	return
}

// findCovers gives up to three pictures, best first, as data addresses for the window.
func findCovers(a Ask, p Places) []string {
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
