package main

import (
	"net/url"
	"os"
	"testing"
)

func TestHosts(t *testing.T) {
	for u, want := range map[string]bool{"https://api.gog.com/x": true, "http://api.gog.com/x": false, "https://api.gog.com.evil.dk/": false, "https://a@api.gog.com/": false, "https://127.0.0.1/": false, "https://api.gog.com:8080/": false, "file:///c:/x": false} {
		p, _ := url.Parse(u)
		if allowed(p) != want {
			t.Error(u)
		}
	}
}

// Asks the real services. Only with KORT_NET=1, because they can be away.
func TestRealCovers(t *testing.T) {
	if os.Getenv("KORT_NET") == "" {
		t.Skip()
	}
	for _, a := range []Ask{{Store: "steam", Ref: "620", Title: "Portal 2"}, {Store: "steam", Ref: "2379780", Title: "Balatro"}, {Store: "gog", Ref: "1207658691", Title: "Unreal Tournament 2004"}, {Store: "gog", Ref: "1495134320", Title: "The Witcher 3: Wild Hunt"}, {Store: "epic", Ref: "a:b:c", Title: "Celeste"}, {Store: "amazon", Title: "Metal Slug 2"}, {Store: "amazon", Title: "Puzzle Bobble"}, {Store: "rom", Sys: "snes", File: "Super Metroid (Japan, USA) (En,Ja).sfc", Title: "Super Metroid"}, {Store: "rom", Sys: "gba", File: "metroid fusion.gba", Title: "metroid fusion"}, {Store: "rom", Sys: "md", File: "x.md", Title: "Sonic The Hedgehog 2"}, {Store: "rom", Sys: "ps1", File: "Crash Bandicoot.cue", Title: "Crash Bandicoot"}} {
		l := findCovers(a, Places{})
		n := 0
		if len(l) > 0 {
			n = len(l[0]) * 3 / 4 / 1024
		}
		t.Logf("%s %s: %d found, first %d KB", a.Store, a.Title, len(l), n)
		if len(l) == 0 {
			t.Errorf("nothing for %s", a.Title)
		}
	}
}
