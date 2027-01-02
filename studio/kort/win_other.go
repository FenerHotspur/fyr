//go:build !windows

package main

// For development on Linux: folders under KORT_DEV/slots stand in for cards, and starting a game only writes it down.

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/signal"
	"path/filepath"
)

func dev(p ...string) string { return filepath.Join(append([]string{os.Getenv("KORT_DEV")}, p...)...) }
func volumes() (out []Vol) {
	l, _ := os.ReadDir(dev("slots"))
	for _, d := range l {
		out = append(out, Vol{Root: dev("slots", d.Name()), Label: d.Name(), FS: "exFAT", Free: 58 << 30, Total: 64 << 30})
	}
	return
}
func places() Places {
	return Places{Steam: dev("Steam"), Epic: dev("Manifests"), AmazonDirs: []string{dev("Amazon")}, GOG: []GOGKey{{"1207658924", "Retro Racer", dev("GOG", "Retro"), ""}}}
}
func steamRunning() string             { return "0" }
func loginGet() bool                   { return false }
func loginSet(bool) error              { return nil }
func closeHandle(uintptr)              {}
func alive(uintptr) bool               { return false }
func front() bool                      { return true }
func window(u, _ string, _ bool) error { fmt.Println(u); return nil }
func launch(s Start) (uintptr, error) {
	return 0, os.WriteFile(dev("launched.txt"), []byte(s.URL+s.Exe+" "+s.Args), 0o644)
}

// pictures: no internet in development; covers come from a folder.
func pictures(a Ask, _ Places) []string {
	if a.Wide {
		l := []string{}
		m, _ := filepath.Glob(dev("covers", "*"+a.Title+"*.jpg"))
		for _, p := range m {
			b, _ := os.ReadFile(p)
			l = append(l, "data:image/jpeg;base64,"+base64.StdEncoding.EncodeToString(b))
		}
		return l
	}
	b, e := os.ReadFile(dev("covers", a.Title+".jpg"))
	if e != nil {
		return []string{}
	}
	return []string{"data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(b)}
}
func details(a Ask, _ string) *Info {
	b, e := os.ReadFile(dev("info", a.Title+".json"))
	i := &Info{}
	if e != nil || json.Unmarshal(b, i) != nil {
		return nil
	}
	return i
}
func openCold(p string) (io.ReadCloser, error) { return os.Open(p) }
func aligned() []byte                          { return make([]byte, 1<<20) }
func steamOpen() bool                          { return isFile(dev("steam.open")) }
func precious() []string                       { return []string{"/", "/home", "/tmp", dev(), dev("Steam")} }
func uninstaller(Game) (Start, bool)           { return Start{}, false }
func findRetroArch() string                    { return dev("RetroArch", "retroarch.exe") }
func pick(what string) string {
	if what == "roms" {
		return dev("Roms")
	}
	if what == "game" {
		b, _ := os.ReadFile(dev("pick.txt"))
		return dev(string(b))
	}
	return dev("RetroArch", "retroarch.exe")
}

func homeName() string {
	if h := os.Getenv("KORT_AT"); h != "" {
		return h
	}
	return "home"
}
func selfExe() string { return dev("KORT.exe") }

var bye = make(chan os.Signal, 1)

func quit()       { bye <- os.Interrupt }
func tray(a *App) { signal.Notify(bye, os.Interrupt); <-bye }
func main() {
	if e := run(dev(homeName()), len(os.Args) > 1 && os.Args[1] == "--background", os.Getenv("KORT_CARD")); e != nil {
		fmt.Println(e)
		os.Exit(1)
	}
}
