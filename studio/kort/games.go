package main

// Finds the owner's installed games in Steam, GOG and Epic. Reads only.

import (
	"encoding/json"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
)

type Game struct {
	Key    string `json:"key"` // store:ref
	Store  string `json:"store"`
	Ref    string `json:"ref"`
	Title  string `json:"title"`
	Dir    string `json:"-"`
	Size   int64  `json:"size"`
	Sys    string `json:"sys,omitempty"`
	Full   bool   `json:"full"` // can live on the card itself (GOG only: no store program needed)
	Exe    string `json:"-"`    // GOG: from the game folder
	Args   string `json:"-"`
	Work   string `json:"-"`
	Client bool   `json:"-"` // Amazon: only starts through its own program
	Lib    string `json:"-"` // Steam: the steamapps folder it is in
	Twin   *Game  `json:"-"` // Steam: the same game in another library
	Item   string `json:"-"` // Epic: its note that the game is installed
}

type Places struct {
	Steam      string   // folder with steam.exe
	Epic       string   // ...\Data\Manifests
	GOG        []GOGKey // from the registry
	Amazon     string   // GameInstallInfo.sqlite
	AmazonDirs []string
}
type GOGKey struct{ ID, Name, Path, DependsOn string }

var (
	reSteam = regexp.MustCompile(`^[1-9][0-9]{0,9}$`)
	reGOG   = regexp.MustCompile(`^[0-9]{6,20}$`)
	reEpic  = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}:[A-Za-z0-9_-]{1,64}:[A-Za-z0-9_-]{1,80}$`)
)

func okRef(store, ref string) bool {
	switch store {
	case "steam":
		return reSteam.MatchString(ref)
	case "gog":
		return reGOG.MatchString(ref)
	case "epic":
		return reEpic.MatchString(ref)
	case "amazon":
		return reAmazon.MatchString(ref)
	case "own":
		return reOwn.MatchString(ref)
	}
	return false
}

// vdf reads Valve's text format into nested maps (keys in lower case).
func vdf(s string) map[string]any {
	i := 0
	tok := func() (string, byte) {
		for i < len(s) {
			c := s[i]
			switch {
			case c == ' ' || c == '\t' || c == '\r' || c == '\n':
				i++
			case c == '/' && i+1 < len(s) && s[i+1] == '/':
				for i < len(s) && s[i] != '\n' {
					i++
				}
			case c == '{' || c == '}':
				i++
				return "", c
			case c == '"':
				i++
				var b strings.Builder
				for i < len(s) && s[i] != '"' {
					if s[i] == '\\' && i+1 < len(s) {
						i++
						switch s[i] {
						case 'n':
							b.WriteByte('\n')
						case 't':
							b.WriteByte('\t')
						default:
							b.WriteByte(s[i])
						}
					} else {
						b.WriteByte(s[i])
					}
					i++
				}
				i++
				return b.String(), 's'
			default:
				st := i
				for i < len(s) && !strings.ContainsRune(" \t\r\n{}\"", rune(s[i])) {
					i++
				}
				return s[st:i], 's'
			}
		}
		return "", 0
	}
	var block func(depth int) map[string]any
	block = func(depth int) map[string]any {
		m := map[string]any{}
		for {
			k, t := tok()
			if t != 's' {
				return m
			}
			v, t2 := tok()
			switch {
			case t2 == 's':
				m[strings.ToLower(k)] = v
			case t2 == '{' && depth < 20:
				m[strings.ToLower(k)] = block(depth + 1)
			default:
				return m
			}
		}
	}
	return block(0)
}
func sub(m map[string]any, k string) map[string]any { x, _ := m[k].(map[string]any); return x }
func str(m map[string]any, k string) string         { x, _ := m[k].(string); return x }
func num(s string) (n int64) {
	for _, c := range s {
		if c < '0' || c > '9' || n > 1<<55 {
			return 0
		}
		n = n*10 + int64(c-'0')
	}
	return
}
func isDir(p string) bool { st, e := os.Stat(p); return e == nil && st.IsDir() }

// okFolder: a plain folder name, nothing that could lead somewhere else.
func okFolder(n string) bool {
	return inside(n) && !strings.ContainsAny(n, `/\`) && n != "." && strings.TrimRight(n, ". ") == n
}
func isFile(p string) bool { st, e := os.Stat(p); return e == nil && !st.IsDir() }

func steamGames(root string) (out []Game) {
	if root == "" {
		return
	}
	libs := []string{root}
	if b, e := os.ReadFile(filepath.Join(root, "steamapps", "libraryfolders.vdf")); e == nil {
		for _, v := range sub(vdf(string(b)), "libraryfolders") {
			if m, ok := v.(map[string]any); ok && str(m, "path") != "" {
				libs = append(libs, str(m, "path"))
			}
		}
	}
	seen := map[string]int{}
	for _, l := range libs {
		fs, _ := filepath.Glob(filepath.Join(l, "steamapps", "appmanifest_*.acf"))
		for _, f := range fs {
			b, e := os.ReadFile(f)
			if e != nil {
				continue
			}
			a := sub(vdf(string(b)), "appstate")
			id, name := str(a, "appid"), str(a, "name")
			low := strings.ToLower(name)
			if !reSteam.MatchString(id) || name == "" || id == "228980" || strings.HasPrefix(low, "proton ") || strings.HasPrefix(low, "steam linux runtime") || num(str(a, "stateflags"))&4 == 0 {
				continue // tools, and games that aren't fully installed
			}
			g := Game{Store: "steam", Ref: id, Title: name, Dir: filepath.Join(l, "steamapps", "common", str(a, "installdir")), Lib: filepath.Join(l, "steamapps"), Full: okFolder(str(a, "installdir")) && isDir(filepath.Join(l, "steamapps", "common", str(a, "installdir"))), Size: num(str(a, "sizeondisk"))}
			if i, twice := seen[id]; twice {
				if out[i].Lib != g.Lib {
					out[i].Twin = &g
				}
				continue
			}
			seen[id] = len(out)
			out = append(out, g)
		}
	}
	return
}

func epicGames(dir string) (out []Game) {
	if dir == "" {
		return
	}
	fs, _ := filepath.Glob(filepath.Join(dir, "*.item"))
	seen := map[string]bool{}
	for _, f := range fs {
		b, e := os.ReadFile(f)
		if e != nil {
			continue
		}
		var m struct {
			DisplayName, AppName, CatalogNamespace, CatalogItemId, InstallLocation, LaunchExecutable, LaunchCommand, MainGameAppName string
			InstallSize                                                                                                              int64
			BIsIncompleteInstall                                                                                                     bool `json:"bIsIncompleteInstall"`
			AppCategories                                                                                                            []string
		}
		if json.Unmarshal(b, &m) != nil {
			continue
		}
		game := false
		for _, c := range m.AppCategories {
			game = game || strings.EqualFold(c, "games")
		}
		ref := m.CatalogNamespace + ":" + m.CatalogItemId + ":" + m.AppName
		if (!game && len(m.AppCategories) > 0) || m.LaunchExecutable == "" || m.DisplayName == "" || m.BIsIncompleteInstall || !reEpic.MatchString(ref) || seen[ref] || (m.MainGameAppName != "" && m.MainGameAppName != m.AppName) {
			continue // engines, add-ons, half-finished downloads
		}
		seen[ref] = true
		out = append(out, Game{Store: "epic", Item: f, Ref: ref, Title: m.DisplayName, Dir: m.InstallLocation, Size: m.InstallSize, Exe: slash(m.LaunchExecutable), Args: m.LaunchCommand, Full: inside(m.LaunchExecutable) && strings.EqualFold(filepath.Ext(slash(m.LaunchExecutable)), ".exe") && isFile(filepath.Join(m.InstallLocation, slash(m.LaunchExecutable)))})
	}
	return
}

// gogTask reads goggame-<id>.info: which file starts the game, and how.
func gogTask(dir, id string) (exe, args, work string, ok bool) {
	b, e := os.ReadFile(filepath.Join(dir, "goggame-"+id+".info"))
	if e != nil {
		return
	}
	var m struct {
		PlayTasks []struct {
			IsPrimary                         bool
			Type, Path, Arguments, WorkingDir string
		}
	}
	if json.Unmarshal([]byte(strings.TrimPrefix(string(b), "\uFEFF")), &m) != nil {
		return
	}
	for pass := 0; pass < 2; pass++ {
		for _, t := range m.PlayTasks {
			if (t.Type == "" || t.Type == "FileTask") && (t.IsPrimary || pass == 1) && inside(t.Path) && strings.EqualFold(filepath.Ext(slash(t.Path)), ".exe") && (t.WorkingDir == "" || inside(t.WorkingDir)) && isFile(filepath.Join(dir, slash(t.Path))) {
				return slash(t.Path), t.Arguments, slash(t.WorkingDir), true
			}
		}
	}
	return
}
func slash(p string) string { return filepath.FromSlash(strings.ReplaceAll(p, `\`, "/")) }

// inside: a relative path that stays in its folder.
func inside(p string) bool {
	p = strings.ReplaceAll(p, `\`, "/")
	if p == "" || strings.HasPrefix(p, "/") || strings.ContainsAny(p, ":\x00\"*?<>|\r\n") {
		return false
	}
	for _, x := range strings.Split(p, "/") {
		if x == ".." {
			return false
		}
	}
	return true
}

var sizes sync.Map // measured once; a big game has many files

func dirSize(dir string) (n int64) {
	if v, ok := sizes.Load(dir); ok {
		return v.(int64)
	}
	filepath.WalkDir(dir, func(_ string, d fs.DirEntry, e error) error {
		if e == nil && d.Type().IsRegular() {
			if st, e := d.Info(); e == nil {
				n += st.Size()
			}
		}
		return nil
	})
	sizes.Store(dir, n)
	return
}

func gogGames(ks []GOGKey) (out []Game) {
	for _, k := range ks {
		if !reGOG.MatchString(k.ID) || k.Name == "" || k.DependsOn != "" {
			continue
		}
		exe, args, work, ok := gogTask(k.Path, k.ID)
		if !ok {
			continue
		}
		g := Game{Store: "gog", Ref: k.ID, Title: k.Name, Dir: k.Path, Exe: exe, Args: args, Work: work, Full: true, Size: dirSize(k.Path)}
		out = append(out, g)
	}
	return
}

func allGames(p Places, roms []string) []Game {
	l := append(append(append(steamGames(p.Steam), epicGames(p.Epic)...), gogGames(p.GOG)...), append(amazonGames(p.Amazon, p.AmazonDirs), romGames(roms)...)...)
	for i := range l {
		l[i].Key = l[i].Store + ":" + l[i].Ref
	}
	sort.SliceStable(l, func(a, b int) bool { return strings.ToLower(l[a].Title) < strings.ToLower(l[b].Title) })
	return l
}
