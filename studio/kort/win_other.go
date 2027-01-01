//go:build !windows

package main

// For development on Linux: folders under KORT_DEV/slots stand in for cards, and starting a game only writes it down.

import (
	"encoding/base64"
	"fmt"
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
func steamRunning() string     { return "0" }
func loginGet() bool           { return false }
func loginSet(bool) error      { return nil }
func closeHandle(uintptr)      {}
func alive(uintptr) bool       { return false }
func front() bool              { return true }
func window(u, _ string) error { fmt.Println(u); return nil }
func launch(s Start) (uintptr, error) {
	return 0, os.WriteFile(dev("launched.txt"), []byte(s.URL+s.Exe+" "+s.Args), 0o644)
}

// pictures: no internet in development; covers come from a folder.
func pictures(a Ask, _ Places) []string {
	b, e := os.ReadFile(dev("covers", a.Title+".jpg"))
	if e != nil {
		return []string{}
	}
	return []string{"data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(b)}
}
func findRetroArch() string { return dev("RetroArch", "retroarch.exe") }
func pick(what string) string {
	if what == "roms" {
		return dev("Roms")
	}
	return dev("RetroArch", "retroarch.exe")
}

var bye = make(chan os.Signal, 1)

func quit()       { bye <- os.Interrupt }
func tray(a *App) { signal.Notify(bye, os.Interrupt); <-bye }
func main() {
	if e := run(dev("home"), len(os.Args) > 1); e != nil {
		fmt.Println(e)
		os.Exit(1)
	}
}
