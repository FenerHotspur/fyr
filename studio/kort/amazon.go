package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var reAmazon = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9.-]{2,90}$`)
var reNote = regexp.MustCompile(`(?m)^\s*//.*$`)

// fuel reads fuel.json, the file in which Amazon says how a game starts. client: it only starts through Amazon Games.
func fuel(dir string) (exe, args, work string, client, ok bool) {
	b, e := os.ReadFile(filepath.Join(dir, "fuel.json"))
	if e != nil || len(b) > 1<<20 {
		return
	}
	var f struct {
		Main struct {
			Command               string
			Args                  []string
			WorkingSubdirOverride string
			ClientId              string
			AuthScopes            []string
		}
	}
	if json.Unmarshal([]byte(reNote.ReplaceAllString(strings.TrimPrefix(string(b), "\uFEFF"), "")), &f) != nil {
		return
	}
	m := f.Main
	if !inside(m.Command) || !strings.EqualFold(filepath.Ext(slash(m.Command)), ".exe") || !isFile(filepath.Join(dir, slash(m.Command))) {
		return
	}
	var a []string
	for _, x := range m.Args {
		if x == "" {
			continue
		}
		if strings.ContainsAny(x, " \t") && !strings.Contains(x, `"`) {
			x = `"` + x + `"`
		}
		a = append(a, x)
	}
	if m.WorkingSubdirOverride != "" && inside(m.WorkingSubdirOverride) {
		work = slash(m.WorkingSubdirOverride)
	} else if strings.Contains(strings.ToLower(m.Command), "scummvm.exe") {
		work = "."
	}
	return slash(m.Command), strings.Join(a, " "), work, m.ClientId != "" && len(m.AuthScopes) > 0, true
}

// amazonGames: the list of Amazon Games itself, and after that the folders it installs to, in case the list can't be read.
func amazonGames(db string, libs []string) (out []Game) {
	seen := map[string]bool{}
	add := func(id, title, dir string) {
		k := strings.ToLower(filepath.Clean(dir))
		if seen[k] || title == "" || !reAmazon.MatchString(id) || !isDir(dir) {
			return
		}
		exe, args, work, client, ok := fuel(dir)
		if !ok {
			return
		}
		seen[k] = true
		out = append(out, Game{Store: "amazon", Ref: id, Title: title, Dir: dir, Exe: exe, Args: args, Work: work, Client: client, Full: !client, Size: dirSize(dir)})
	}
	if rows, e := readTable(db, "DbSet"); e == nil {
		for _, r := range rows {
			if n, _ := r["installed"].(int64); n == 1 {
				id, _ := r["id"].(string)
				t, _ := r["producttitle"].(string)
				d, _ := r["installdirectory"].(string)
				add(id, strings.TrimSpace(t), slash(d))
			}
		}
	}
	for _, l := range libs {
		ds, _ := os.ReadDir(l)
		for _, d := range ds {
			if d.IsDir() {
				add("folder-"+notName.ReplaceAllString(asciiOnly(d.Name()), "-"), d.Name(), filepath.Join(l, d.Name()))
			}
		}
	}
	return
}

func asciiOnly(s string) string {
	return strings.Map(func(r rune) rune {
		if r > 126 {
			return '-'
		}
		return r
	}, s)
}
