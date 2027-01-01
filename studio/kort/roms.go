package main

// Cartridge dumps the owner made himself. KORT has no games, no firmware and no download links; it only copies the owner's files and opens them in the emulator that is already on the computer.

import (
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

type system struct {
	name  string
	exts  string   // file endings that belong to this console alone
	dirs  string   // folder names people use (RetroBat, EmulationStation, Batocera)
	cores []string // RetroArch cores, best first
}

var systems = map[string]system{
	"nes":    {"NES", "nes unf fds", "nes famicom fds nintendo", []string{"mesen", "fceumm", "nestopia"}},
	"snes":   {"Super Nintendo", "sfc smc", "snes sfc superfamicom supernintendo", []string{"snes9x", "bsnes", "mesen-s"}},
	"n64":    {"Nintendo 64", "n64 z64 v64", "n64 nintendo64", []string{"mupen64plus_next", "parallel_n64"}},
	"gb":     {"Game Boy", "gb", "gb gameboy", []string{"gambatte", "sameboy", "mgba"}},
	"gbc":    {"Game Boy Color", "gbc", "gbc gameboycolor", []string{"gambatte", "sameboy", "mgba"}},
	"gba":    {"Game Boy Advance", "gba", "gba gameboyadvance", []string{"mgba", "vba_next", "vbam"}},
	"nds":    {"Nintendo DS", "nds", "nds ds nintendods", []string{"melondsds", "melonds", "desmume"}},
	"vb":     {"Virtual Boy", "vb", "virtualboy vb", []string{"mednafen_vb"}},
	"sms":    {"Master System", "sms", "mastersystem sms", []string{"genesis_plus_gx", "picodrive"}},
	"md":     {"Mega Drive", "gen smd", "megadrive genesis md", []string{"genesis_plus_gx", "picodrive", "blastem"}},
	"gg":     {"Game Gear", "gg", "gamegear gg", []string{"genesis_plus_gx"}},
	"s32x":   {"Mega Drive 32X", "32x", "sega32x 32x", []string{"picodrive"}},
	"segacd": {"Mega-CD", "", "segacd megacd", []string{"genesis_plus_gx", "picodrive"}},
	"saturn": {"Saturn", "", "saturn segasaturn", []string{"mednafen_saturn", "kronos", "yabasanshiro"}},
	"dc":     {"Dreamcast", "cdi", "dreamcast dc", []string{"flycast"}},
	"pce":    {"PC Engine", "pce", "pcengine tg16 turbografx16 pce", []string{"mednafen_pce_fast", "mednafen_pce"}},
	"ps1":    {"PlayStation", "", "psx ps1 playstation", []string{"swanstation", "mednafen_psx_hw", "pcsx_rearmed", "mednafen_psx"}},
	"psp":    {"PSP", "cso", "psp", []string{"ppsspp"}},
	"ngp":    {"Neo Geo Pocket", "ngp ngc", "ngp ngpc neogeopocket", []string{"mednafen_ngp", "race"}},
	"ws":     {"WonderSwan", "ws wsc", "wonderswan wswan wswanc wonderswancolor", []string{"mednafen_wswan"}},
	"lynx":   {"Atari Lynx", "lnx", "lynx atarilynx", []string{"handy", "mednafen_lynx"}},
	"a26":    {"Atari 2600", "a26", "atari2600 a2600", []string{"stella", "stella2014"}},
	"a78":    {"Atari 7800", "a78", "atari7800 a7800", []string{"prosystem"}},
}

var byExt, byDir = map[string]string{}, map[string]string{}

func init() {
	for id, s := range systems {
		for _, x := range strings.Fields(s.exts) {
			byExt["."+x] = id
		}
		for _, x := range strings.Fields(s.dirs) {
			byDir[x] = id
		}
	}
}

// loose endings say nothing about the console; the folder has to.
var loose = map[string]bool{".zip": true, ".7z": true, ".chd": true, ".cue": true, ".iso": true, ".pbp": true, ".bin": true, ".md": true}

func romFile(n string) bool {
	x := strings.ToLower(filepath.Ext(n))
	return byExt[x] != "" || loose[x]
}

var tidyDir = regexp.MustCompile(`[^a-z0-9]`)
var brackets = regexp.MustCompile(`\s*[\(\[][^\)\]]*[\)\]]`)

func romSystem(p string) string {
	x := strings.ToLower(filepath.Ext(p))
	if s := byExt[x]; s != "" {
		return s
	}
	if !loose[x] {
		return ""
	}
	d := filepath.Dir(p)
	for i := 0; i < 3; i++ {
		if s := byDir[tidyDir.ReplaceAllString(strings.ToLower(filepath.Base(d)), "")]; s != "" {
			return s
		}
		d = filepath.Dir(d)
	}
	return ""
}

var cueLine = regexp.MustCompile(`(?im)^\s*FILE\s+(?:"([^"]+)"|(\S+))`)

// romParts: a disc is a small .cue file and the big files it names.
func romParts(p string) []string {
	l := []string{filepath.Base(p)}
	if strings.EqualFold(filepath.Ext(p), ".cue") {
		if b, e := os.ReadFile(p); e == nil && len(b) < 1<<20 {
			for _, m := range cueLine.FindAllStringSubmatch(string(b), 200) {
				if n := m[1] + m[2]; inside(n) {
					l = append(l, slash(n))
				}
			}
		}
	}
	return l
}

func romTitle(p string) string {
	n := strings.TrimSuffix(filepath.Base(p), filepath.Ext(p))
	t := strings.TrimSpace(brackets.ReplaceAllString(n, ""))
	if i := strings.LastIndex(t, ", The"); i > 0 { // "Legend, The" → "The Legend"
		t = "The " + t[:i] + t[i+5:]
	}
	t = strings.Join(strings.Fields(strings.ReplaceAll(t, "_", " ")), " ")
	if t == "" {
		t = n
	}
	return t
}

func romGames(dirs []string) (out []Game) {
	seen := map[string]bool{}
	for _, root := range dirs {
		base := strings.Count(filepath.Clean(root), string(filepath.Separator))
		filepath.WalkDir(root, func(p string, d fs.DirEntry, e error) error {
			if e != nil {
				return nil
			}
			if d.IsDir() {
				n := strings.ToLower(d.Name())
				if strings.Count(p, string(filepath.Separator))-base > 5 || n == "bios" || n == "media" || n == "images" || n == "videos" || n == "$recycle.bin" {
					return filepath.SkipDir
				}
				return nil
			}
			if len(out) >= 30000 {
				return filepath.SkipAll
			}
			x := strings.ToLower(filepath.Ext(p))
			s := romSystem(p)
			if s == "" || seen[p] || (x == ".bin" && isFile(strings.TrimSuffix(p, filepath.Ext(p))+".cue")) || (x == ".bin" && strings.Contains(strings.ToLower(d.Name()), "(track")) {
				return nil
			}
			seen[p] = true
			g := Game{Store: "rom", Ref: p, Title: romTitle(p), Sys: s, Full: true}
			if st, e := d.Info(); e == nil {
				g.Size = st.Size()
			}
			if x == ".cue" {
				for _, n := range romParts(p)[1:] {
					if st, e := os.Stat(filepath.Join(root, n)); e == nil {
						g.Size += st.Size()
					} else if st, e := os.Stat(filepath.Join(filepath.Dir(p), n)); e == nil {
						g.Size += st.Size()
					}
				}
			}
			out = append(out, g)
			return nil
		})
	}
	return
}

// Emulators comes only from this computer's own settings. A card can never choose a program.
type Emulators struct {
	RetroArch string            `json:"retroarch"`
	Own       map[string]string `json:"own"` // console → another emulator
}

// start: more goes only to RetroArch.
func (m Emulators) start(sys, rom, more string) (Start, error) {
	if x := m.Own[sys]; x != "" && isFile(x) {
		return Start{Exe: x, Args: `"` + rom + `"`, Dir: filepath.Dir(x)}, nil
	}
	if c := m.core(sys); c != "" {
		return Start{Exe: m.RetroArch, Args: `-L "` + c + `" ` + more + `"` + rom + `"`, Dir: filepath.Dir(m.RetroArch)}, nil
	}
	return Start{}, errEmu
}
func (m Emulators) core(sys string) string {
	if m.RetroArch == "" || !isFile(m.RetroArch) {
		return ""
	}
	for _, c := range systems[sys].cores {
		p := filepath.Join(filepath.Dir(m.RetroArch), "cores", c+"_libretro.dll")
		if isFile(p) {
			return p
		}
	}
	return ""
}
