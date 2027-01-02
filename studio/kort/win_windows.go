package main

// Everything that talks to Windows. No outside packages: only what Go itself ships.

import (
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"unicode/utf16"
	"unsafe"
)

var (
	k32   = syscall.NewLazyDLL("kernel32.dll")
	u32   = syscall.NewLazyDLL("user32.dll")
	s32   = syscall.NewLazyDLL("shell32.dll")
	adv   = syscall.NewLazyDLL("advapi32.dll")
	ole   = syscall.NewLazyDLL("ole32.dll")
	drvs  = k32.NewProc("GetLogicalDrives")
	dtype = k32.NewProc("GetDriveTypeW")
	vinfo = k32.NewProc("GetVolumeInformationW")
	space = k32.NewProc("GetDiskFreeSpaceExW")
	shex  = s32.NewProc("ShellExecuteExW")
)

func w(s string) *uint16 {
	p, _ := syscall.UTF16PtrFromString(strings.ReplaceAll(s, "\x00", ""))
	return p
}
func p(x *uint16) uintptr { return uintptr(unsafe.Pointer(x)) }

// bus asks the drive how it is attached: 7 USB, 12 SD, 13 MMC, 15 virtual disk.
func bus(letter string) uint32 {
	h, e := syscall.CreateFile(w(`\\.\`+letter+":"), 0, syscall.FILE_SHARE_READ|syscall.FILE_SHARE_WRITE, nil, syscall.OPEN_EXISTING, 0, 0)
	if e != nil {
		return 0
	}
	defer syscall.CloseHandle(h)
	var q [12]byte
	var out [1024]byte
	var n uint32
	if syscall.DeviceIoControl(h, 0x2D1400, &q[0], 12, &out[0], 1024, &n, nil) != nil || n < 32 {
		return 0
	}
	return *(*uint32)(unsafe.Pointer(&out[28]))
}

var pictures = findCovers

var kinds = map[string]bool{} // letter → is a card or an outside disk; asked once per disk

func volumes() (out []Vol) {
	m, _, _ := drvs.Call()
	sys := strings.ToUpper(os.Getenv("SystemDrive"))
	for i := 2; i < 26; i++ {
		l := string(rune('A' + i))
		if m&(1<<uint(i)) == 0 {
			delete(kinds, l)
			continue
		}
		if l+":" == sys {
			continue
		}
		root := l + `:\`
		t, _, _ := dtype.Call(p(w(root)))
		if t != 2 && t != 3 {
			continue
		}
		if t == 3 {
			k, known := kinds[l]
			if !known {
				b := bus(l)
				k = b == 7 || b == 12 || b == 13 || b == 15
				kinds[l] = k
			}
			if !k {
				continue // the computer's own disks are left alone, and asleep
			}
		}
		var name, fsn [261]uint16
		if r, _, _ := vinfo.Call(p(w(root)), p(&name[0]), 261, 0, 0, 0, p(&fsn[0]), 261); r == 0 {
			continue // an empty slot
		}
		var free, total int64
		space.Call(p(w(root)), uintptr(unsafe.Pointer(&free)), uintptr(unsafe.Pointer(&total)), 0)
		out = append(out, Vol{Root: root, Label: syscall.UTF16ToString(name[:]), FS: syscall.UTF16ToString(fsn[:]), Free: free, Total: total})
	}
	return
}

func regOpen(root syscall.Handle, path string, acc uint32) (h syscall.Handle, ok bool) {
	return h, syscall.RegOpenKeyEx(root, w(path), 0, acc, &h) == nil
}
func regStr(h syscall.Handle, name string) string {
	var t, n uint32
	if syscall.RegQueryValueEx(h, w(name), nil, &t, nil, &n) != nil || n == 0 || n > 1<<16 {
		return ""
	}
	b := make([]byte, n+2)
	if syscall.RegQueryValueEx(h, w(name), nil, &t, &b[0], &n) != nil {
		return ""
	}
	if t == 4 && n == 4 {
		return strconv.FormatUint(uint64(*(*uint32)(unsafe.Pointer(&b[0]))), 10)
	}
	if t != 1 && t != 2 {
		return ""
	}
	u := make([]uint16, n/2)
	for i := range u {
		u[i] = uint16(b[2*i]) | uint16(b[2*i+1])<<8
	}
	return syscall.UTF16ToString(u)
}
func regGet(root syscall.Handle, path, name string) string {
	h, ok := regOpen(root, path, syscall.KEY_READ)
	if !ok {
		return ""
	}
	defer syscall.RegCloseKey(h)
	return regStr(h, name)
}

const hkcu, hklm = syscall.HKEY_CURRENT_USER, syscall.HKEY_LOCAL_MACHINE

func places() (q Places) {
	q.Steam = regGet(hkcu, `Software\Valve\Steam`, "SteamPath")
	if q.Steam == "" {
		q.Steam = regGet(hklm, `SOFTWARE\WOW6432Node\Valve\Steam`, "InstallPath")
	}
	q.Steam = filepath.FromSlash(q.Steam)
	if d := regGet(hklm, `SOFTWARE\WOW6432Node\Epic Games\EpicGamesLauncher`, "AppDataPath"); d != "" {
		q.Epic = filepath.Join(d, "Manifests")
	} else {
		q.Epic = filepath.Join(os.Getenv("ProgramData"), `Epic\EpicGamesLauncher\Data\Manifests`)
	}
	q.Amazon = filepath.Join(os.Getenv("LOCALAPPDATA"), `Amazon Games\Data\Games\Sql\GameInstallInfo.sqlite`)
	disks, _, _ := drvs.Call()
	for i := 2; i < 26; i++ {
		r := string(rune('A'+i)) + `:\`
		if t, _, _ := dtype.Call(p(w(r))); disks&(1<<uint(i)) != 0 && t == 3 {
			q.AmazonDirs = append(q.AmazonDirs, r+`Amazon Games\Library`)
		}
	}
	for _, base := range []string{`SOFTWARE\WOW6432Node\GOG.com\Games`, `SOFTWARE\GOG.com\Games`} {
		h, ok := regOpen(hklm, base, syscall.KEY_READ)
		if !ok {
			continue
		}
		for i := uint32(0); ; i++ {
			var b [256]uint16
			n := uint32(256)
			if syscall.RegEnumKeyEx(h, i, &b[0], &n, nil, nil, nil, nil) != nil {
				break
			}
			if g, ok := regOpen(h, syscall.UTF16ToString(b[:n]), syscall.KEY_READ); ok {
				k := GOGKey{ID: regStr(g, "gameID"), Name: regStr(g, "gameName"), Path: regStr(g, "path"), DependsOn: regStr(g, "dependsOn")}
				syscall.RegCloseKey(g)
				dup := false
				for _, x := range q.GOG {
					dup = dup || x.ID == k.ID
				}
				if !dup {
					q.GOG = append(q.GOG, k)
				}
			}
		}
		syscall.RegCloseKey(h)
	}
	return
}
func steamRunning() string { return regGet(hkcu, `Software\Valve\Steam`, "RunningAppID") }

const runKey = `Software\Microsoft\Windows\CurrentVersion\Run`

func loginLine() string { e, _ := os.Executable(); return `"` + e + `" --background` }
func loginGet() bool    { return strings.EqualFold(regGet(hkcu, runKey, "KORT"), loginLine()) }
func loginSet(on bool) error {
	if !on && !loginGet() {
		return nil
	}
	var h syscall.Handle // a fresh Windows account may not have this key yet
	if r, _, _ := adv.NewProc("RegCreateKeyExW").Call(uintptr(hkcu), p(w(runKey)), 0, 0, 0, syscall.KEY_SET_VALUE|syscall.KEY_READ, 0, uintptr(unsafe.Pointer(&h)), 0); r != 0 {
		return syscall.Errno(r)
	}
	defer syscall.RegCloseKey(h)
	var r uintptr
	if on {
		u := append(utf16.Encode([]rune(loginLine())), 0)
		r, _, _ = adv.NewProc("RegSetValueExW").Call(uintptr(h), p(w("KORT")), 0, 1, p(&u[0]), uintptr(len(u)*2))
	} else {
		r, _, _ = adv.NewProc("RegDeleteValueW").Call(uintptr(h), p(w("KORT")))
	}
	if r != 0 {
		return syscall.Errno(r)
	}
	return nil
}

type shellInfo struct {
	size, mask            uint32
	hwnd                  uintptr
	verb, file, args, dir *uint16
	show                  int32
	inst                  uintptr
	idlist                uintptr
	class                 *uint16
	key                   uintptr
	hot                   uint32
	icon, proc            uintptr
}

func launch(s Start) (uintptr, error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	ole.NewProc("CoInitializeEx").Call(0, 6)
	defer ole.NewProc("CoUninitialize").Call()
	u32.NewProc("AllowSetForegroundWindow").Call(^uintptr(0)) // the game may come to the front
	i := shellInfo{mask: 0x40 | 0x400 | 0x100, verb: w("open"), show: 1}
	i.size = uint32(unsafe.Sizeof(i))
	if s.URL != "" {
		i.file = w(s.URL)
	} else {
		i.file, i.dir = w(s.Exe), w(s.Dir)
		if s.Args != "" {
			i.args = w(s.Args)
		}
	}
	r, _, e := shex.Call(uintptr(unsafe.Pointer(&i)))
	runtime.KeepAlive(s)
	if r == 0 {
		return 0, e
	}
	if s.URL != "" { // that is the store's program, not the game
		closeHandle(i.proc)
		return 0, nil
	}
	return i.proc, nil
}
func closeHandle(h uintptr) {
	if h != 0 {
		syscall.CloseHandle(syscall.Handle(h))
	}
}
func alive(h uintptr) bool {
	r, e := syscall.WaitForSingleObject(syscall.Handle(h), 0)
	return e == nil && r == 258
}

// roomy: as large as is pleasant, and never larger than the screen.
func roomy() string {
	m := u32.NewProc("GetSystemMetrics")
	x, _, _ := m.Call(0)
	y, _, _ := m.Call(1)
	dpi, _, _ := u32.NewProc("GetDpiForSystem").Call()
	if dpi < 96 {
		dpi = 96
	}
	a, b := int(x)*96/int(dpi)-60, int(y)*96/int(dpi)-110
	return strconv.Itoa(max(600, min(1360, a))) + "," + strconv.Itoa(max(500, min(860, b)))
}

// window opens KORT in Edge without browser parts around it (Edge is part of Windows 10 and 11); otherwise in Chrome, otherwise in the normal browser.
func window(url, data string, full bool) error {
	for _, n := range []string{"msedge.exe", "chrome.exe"} {
		for _, r := range []syscall.Handle{hkcu, hklm} {
			exe := strings.Trim(regGet(r, `SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\`+n, ""), `"`)
			if exe == "" || !isFile(exe) {
				continue
			}
			c := exec.Command(exe, "--app="+url, "--user-data-dir="+data, "--no-first-run", "--no-default-browser-check", "--disable-sync", "--autoplay-policy=no-user-gesture-required", "--window-size="+roomy(), "--disable-features=msEdgeSidebarV2,Translate", "--hide-crash-restore-bubble")
			if full {
				c.Args = append(c.Args, "--start-fullscreen")
			}
			if e := c.Start(); e == nil {
				go c.Wait()
				return nil
			}
		}
	}
	_, e := launch(Start{URL: url})
	return e
}

var hit uintptr
var seek = syscall.NewCallback(func(h, _ uintptr) uintptr {
	var t, c [64]uint16
	u32.NewProc("GetClassNameW").Call(h, p(&c[0]), 64)
	if !strings.HasPrefix(syscall.UTF16ToString(c[:]), "Chrome_WidgetWin") {
		return 1
	}
	u32.NewProc("GetWindowTextW").Call(h, p(&t[0]), 64)
	if syscall.UTF16ToString(t[:]) == "KORT" {
		hit = h
		return 0
	}
	return 1
})

func front() bool {
	hit = 0
	u32.NewProc("EnumWindows").Call(seek, 0)
	if hit == 0 {
		return false
	}
	if r, _, _ := u32.NewProc("IsIconic").Call(hit); r != 0 {
		u32.NewProc("ShowWindow").Call(hit, 9)
	}
	u32.NewProc("SetForegroundWindow").Call(hit)
	return true
}

// findRetroArch looks where RetroArch and RetroBat are usually put, two folders deep at most.
// cold reads straight from the disk. Windows then wants whole blocks, at a round address in memory.
type cold struct{ h syscall.Handle }

func (c cold) Close() error { return syscall.CloseHandle(c.h) }
func (c cold) Read(b []byte) (int, error) {
	var n uint32
	if e := syscall.ReadFile(c.h, b, &n, nil); e != nil && e != syscall.Errno(38) {
		return int(n), e
	}
	if n == 0 {
		return 0, io.EOF
	}
	return int(n), nil
}
func openCold(path string) (io.ReadCloser, error) {
	if len(path) > 240 {
		path = `\\?\` + path
	}
	h, e := syscall.CreateFile(w(path), syscall.GENERIC_READ, syscall.FILE_SHARE_READ, nil, syscall.OPEN_EXISTING, 0x20000000|0x08000000, 0)
	if e != nil {
		return nil, e
	}
	return cold{h}, nil
}
func aligned() []byte {
	b := make([]byte, 1<<20+4096)
	o := int(4096-uintptr(unsafe.Pointer(&b[0]))%4096) % 4096
	return b[o : o+1<<20]
}

func selfExe() string { e, _ := os.Executable(); return e }

func details(a Ask, lang string) *Info { return findInfo(a, lang) }

func steamOpen() bool {
	pid, _ := strconv.Atoi(regGet(hkcu, `Software\Valve\Steam\ActiveProcess`, "pid"))
	if pid == 0 {
		return false
	}
	h, e := syscall.OpenProcess(0x1000|syscall.SYNCHRONIZE, false, uint32(pid))
	if e != nil {
		return e == syscall.ERROR_ACCESS_DENIED
	}
	defer syscall.CloseHandle(h)
	return alive(uintptr(h))
}

// precious: folders that are never part of one game.
func precious() (l []string) {
	for _, k := range []string{"SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "ProgramData", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "PUBLIC"} {
		l = append(l, os.Getenv(k))
	}
	e, _ := os.Executable()
	return append(l, filepath.Dir(e), places().Steam)
}

// uninstaller: GOG and Amazon give every game one of its own, which also tidies up after itself.
func uninstaller(g Game) (Start, bool) {
	line := ""
	switch g.Store {
	case "gog":
		for _, b := range []string{`SOFTWARE\WOW6432Node\GOG.com\Games\`, `SOFTWARE\GOG.com\Games\`} {
			if line == "" {
				line = regGet(hklm, b+g.Ref, "uninstallCommand")
			}
		}
	case "amazon":
		for _, r := range []syscall.Handle{hkcu, hklm} {
			h, ok := regOpen(r, `Software\Microsoft\Windows\CurrentVersion\Uninstall`, syscall.KEY_READ)
			if !ok {
				continue
			}
			for i := uint32(0); line == ""; i++ {
				var b [256]uint16
				n := uint32(256)
				if syscall.RegEnumKeyEx(h, i, &b[0], &n, nil, nil, nil, nil) != nil {
					break
				}
				if k, ok := regOpen(h, syscall.UTF16ToString(b[:n]), syscall.KEY_READ); ok {
					if d := regStr(k, "InstallLocation"); d != "" && strings.EqualFold(filepath.Clean(strings.Trim(d, `"`)), filepath.Clean(g.Dir)) {
						line = regStr(k, "UninstallString")
					}
					syscall.RegCloseKey(k)
				}
			}
			syscall.RegCloseKey(h)
		}
	}
	exe, args := strings.TrimSpace(line), ""
	if strings.HasPrefix(exe, `"`) {
		if i := strings.Index(exe[1:], `"`); i > 0 {
			exe, args = exe[1:i+1], strings.TrimSpace(exe[i+2:])
		}
	} else if i := strings.Index(strings.ToLower(exe), ".exe"); i > 0 {
		exe, args = exe[:i+4], strings.TrimSpace(exe[i+4:])
	}
	if !strings.EqualFold(filepath.Ext(exe), ".exe") || !filepath.IsAbs(exe) || !isFile(exe) {
		return Start{}, false
	}
	return Start{Exe: exe, Args: args, Dir: filepath.Dir(exe)}, true
}

func findRetroArch() string {
	l := []string{filepath.Join(os.Getenv("APPDATA"), `RetroArch\retroarch.exe`), filepath.Join(filepath.FromSlash(regGet(hkcu, `Software\Valve\Steam`, "SteamPath")), `steamapps\common\RetroArch\retroarch.exe`)}
	m, _, _ := drvs.Call()
	for i := 2; i < 26; i++ {
		root := string(rune('A'+i)) + `:\`
		if t, _, _ := dtype.Call(p(w(root))); m&(1<<uint(i)) == 0 || t != 3 {
			continue
		}
		for _, g := range []string{`RetroArch*\retroarch.exe`, `RetroBat\emulators\retroarch\retroarch.exe`, `*\emulators\retroarch\retroarch.exe`, `*\RetroBat*\emulators\retroarch\retroarch.exe`, `*\RetroArch*\retroarch.exe`} {
			x, _ := filepath.Glob(root + g)
			l = append(l, x...)
		}
	}
	for _, x := range l {
		if isFile(x) {
			return x
		}
	}
	return ""
}

type openInfo struct {
	size             uint32
	owner, inst      uintptr
	filter, custom   *uint16
	maxCustom, index uint32
	file             *uint16
	maxFile          uint32
	title            *uint16
	maxTitle         uint32
	dir, caption     *uint16
	flags            uint32
	off, ext         uint16
	def              *uint16
	data, hook       uintptr
	tmpl             *uint16
	rsv              uintptr
	rsv2, flagsEx    uint32
}
type browseInfo struct {
	owner, root uintptr
	name, title *uint16
	flags       uint32
	fn, lp      uintptr
	image       int32
}

// pick asks with Windows' own dialog: a folder for dumps, a program for the emulators.
func pick(what string) string {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	ole.NewProc("CoInitializeEx").Call(0, 2)
	defer ole.NewProc("CoUninitialize").Call()
	own, _, _ := u32.NewProc("GetForegroundWindow").Call()
	var b [1024]uint16
	if what == "roms" {
		i := browseInfo{owner: own, name: &b[0], title: w("KORT"), flags: 0x1 | 0x40 | 0x200}
		id, _, _ := s32.NewProc("SHBrowseForFolderW").Call(uintptr(unsafe.Pointer(&i)))
		if id == 0 {
			return ""
		}
		defer ole.NewProc("CoTaskMemFree").Call(id)
		if r, _, _ := s32.NewProc("SHGetPathFromIDListW").Call(id, p(&b[0])); r == 0 {
			return ""
		}
		return syscall.UTF16ToString(b[:])
	}
	kinds := "*.exe"
	if what == "game" {
		for x := range byExt {
			kinds += ";*" + x
		}
		for x := range loose {
			kinds += ";*" + x
		}
	}
	f := utf16.Encode([]rune("KORT\x00" + kinds + "\x00\x00"))
	i := openInfo{owner: own, filter: &f[0], file: &b[0], maxFile: 1024, title: nil, caption: w("KORT"), flags: 0x80000 | 0x1000 | 0x800 | 0x8 | 0x4}
	i.size = uint32(unsafe.Sizeof(i))
	r, _, _ := syscall.NewLazyDLL("comdlg32.dll").NewProc("GetOpenFileNameW").Call(uintptr(unsafe.Pointer(&i)))
	runtime.KeepAlive(f)
	if r == 0 {
		return ""
	}
	if s := syscall.UTF16ToString(b[:]); isExe(s) || (what == "game" && isFile(s)) {
		return s
	}
	return ""
}

// ---- the small icon by the clock ----

type point struct{ x, y int32 }
type msg struct {
	h      uintptr
	m      uint32
	wp, lp uintptr
	t      uint32
	pt     point
	x      uint32
}
type class struct {
	size, style            uint32
	proc                   uintptr
	a, b                   int32
	inst, icon, cur, brush uintptr
	menu, name             *uint16
	small                  uintptr
}
type notify struct {
	size            uint32
	h               uintptr
	id, flags, call uint32
	icon            uintptr
	tip             [128]uint16
	state, mask     uint32
	info            [256]uint16
	ver             uint32
	title           [64]uint16
	iflags          uint32
	guid            [16]byte
	balloon         uintptr
}

var trayWnd uintptr

func quit() { u32.NewProc("PostMessageW").Call(trayWnd, 0x10, 0, 0) }

var words = map[string][2]string{"tr": {"KORT'u aç", "Kapat"}, "da": {"Åbn KORT", "Afslut"}, "en": {"Open KORT", "Quit"}}

func tray(a *App) {
	runtime.LockOSThread()
	inst, _, _ := k32.NewProc("GetModuleHandleW").Call(0)
	icon, _, _ := u32.NewProc("LoadImageW").Call(inst, 1, 1, 16, 16, 0)
	if icon == 0 {
		icon, _, _ = u32.NewProc("LoadIconW").Call(0, 32512)
	}
	def := u32.NewProc("DefWindowProcW")
	again, _, _ := u32.NewProc("RegisterWindowMessageW").Call(p(w("TaskbarCreated")))
	n := notify{id: 1, flags: 7, call: 0x8001, icon: icon}
	n.size = uint32(unsafe.Sizeof(n))
	copy(n.tip[:], utf16.Encode([]rune("KORT")))
	note := s32.NewProc("Shell_NotifyIconW")
	proc := func(h, m, wp, lp uintptr) uintptr {
		switch {
		case m == 0x8001 && lp == 0x202:
			go a.show()
		case m == 0x8001 && lp == 0x205:
			a.mu.Lock()
			t, ok := words[a.store.Settings.Lang]
			a.mu.Unlock()
			if !ok {
				t = words["en"]
			}
			mn, _, _ := u32.NewProc("CreatePopupMenu").Call()
			u32.NewProc("AppendMenuW").Call(mn, 0, 1, p(w(t[0])))
			u32.NewProc("AppendMenuW").Call(mn, 0, 2, p(w(t[1])))
			var c point
			u32.NewProc("GetCursorPos").Call(uintptr(unsafe.Pointer(&c)))
			u32.NewProc("SetForegroundWindow").Call(h)
			r, _, _ := u32.NewProc("TrackPopupMenu").Call(mn, 0x100, uintptr(c.x), uintptr(c.y), 0, h, 0)
			u32.NewProc("DestroyMenu").Call(mn)
			if r == 1 {
				go a.show()
			} else if r == 2 {
				quit()
			}
		case m == 0x10:
			a.mu.Lock()
			if a.stop != nil {
				a.stop()
			}
			a.mu.Unlock()
			note.Call(2, uintptr(unsafe.Pointer(&n)))
			u32.NewProc("PostQuitMessage").Call(0)
		case m == again && again != 0: // Explorer restarted
			note.Call(0, uintptr(unsafe.Pointer(&n)))
		default:
			r, _, _ := def.Call(h, m, wp, lp)
			return r
		}
		return 0
	}
	c := class{proc: syscall.NewCallback(proc), inst: inst, name: w("KORTtray")}
	c.size = uint32(unsafe.Sizeof(c))
	u32.NewProc("RegisterClassExW").Call(uintptr(unsafe.Pointer(&c)))
	trayWnd, _, _ = u32.NewProc("CreateWindowExW").Call(0, p(c.name), p(w("KORTtray")), 0, 0, 0, 0, 0, 0, 0, inst, 0)
	n.h = trayWnd
	note.Call(0, uintptr(unsafe.Pointer(&n)))
	var m msg
	for {
		r, _, _ := u32.NewProc("GetMessageW").Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(r) <= 0 {
			return
		}
		u32.NewProc("DispatchMessageW").Call(uintptr(unsafe.Pointer(&m)))
	}
}

func main() {
	k32.NewProc("SetErrorMode").Call(1 | 0x8000) // no "insert a disk" boxes from empty slots
	dir := os.Getenv("KORT_HOME")
	if dir == "" {
		dir = filepath.Join(os.Getenv("LOCALAPPDATA"), "KORT")
	}
	exe, card := selfExe(), ""
	if len(os.Args) > 2 && os.Args[1] == "--card" && len(os.Args[2]) == 2 && os.Args[2][1] == ':' {
		card = os.Args[2] + `\`
	} else if r := filepath.VolumeName(exe) + `\`; filepath.Dir(exe) == r && len(r) == 3 {
		for _, v := range volumes() {
			if _, e := readCard(r); e == nil && strings.EqualFold(v.Root, r) {
				if fromCard(dir, exe, v.Root) {
					return
				}
				card = v.Root // it couldn't move; then it runs from the card
			}
		}
	}
	if e := run(dir, len(os.Args) > 1 && os.Args[1] == "--background", card); e != nil {
		u32.NewProc("MessageBoxW").Call(0, p(w("KORT: "+e.Error())), p(w("KORT")), 0x10)
		os.Exit(1)
	}
}
