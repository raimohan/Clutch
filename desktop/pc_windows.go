package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"golang.org/x/sys/windows"
	"image"
	"image/png"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"
)

var (
	user       = windows.NewLazySystemDLL("user32.dll")
	shell      = windows.NewLazySystemDLL("shell32.dll")
	gdi        = windows.NewLazySystemDLL("gdi32.dll")
	ole        = windows.NewLazySystemDLL("ole32.dll")
	enum       = user.NewProc("EnumWindows")
	visible    = user.NewProc("IsWindowVisible")
	textLen    = user.NewProc("GetWindowTextLengthW")
	owner      = user.NewProc("GetWindow")
	getPID     = user.NewProc("GetWindowThreadProcessId")
	show       = user.NewProc("ShowWindowAsync")
	foreground = user.NewProc("SetForegroundWindow")
	iconic     = user.NewProc("IsIconic")
)

func z(s string) *uint16      { p, _ := windows.UTF16PtrFromString(s); return p }
func openSite(u string) error { return windows.ShellExecute(0, z("open"), z(u), nil, nil, 1) }
func keyFor(s string) string  { return hash(strings.ToLower(s))[:24] }

// Fixed, read-only Windows shell query. No phone data enters the interpreter.
const inventoryScript = `
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
$ErrorActionPreference="SilentlyContinue"
$rows=New-Object System.Collections.ArrayList
$paths=@([Environment]::GetFolderPath('Programs'),[Environment]::GetFolderPath('CommonPrograms'),[Environment]::GetFolderPath('DesktopDirectory'),[Environment]::GetFolderPath('CommonDesktopDirectory'))
$ws=New-Object -ComObject WScript.Shell
foreach($path in $paths) {
 if(!$path){ continue }
 $deep=$path -eq $paths[0] -or $path -eq $paths[1]
 foreach($f in (Get-ChildItem -LiteralPath $path -Recurse:$deep -File -Filter '*.lnk')) {
  $link=$ws.CreateShortcut($f.FullName)
  $exe=$link.TargetPath
  if($exe -match '^[a-zA-Z]:\\.*\.exe$' -and (Test-Path -LiteralPath $exe -PathType Leaf)) {
   [void]$rows.Add(@{Name=$f.BaseName; Target=$f.FullName; Path=$exe})
  }
 }
}
$folder=(New-Object -ComObject Shell.Application).Namespace('shell:AppsFolder')
foreach($a in $folder.Items()) {
 $id=$a.ExtendedProperty("System.AppUserModel.ID")
 $t=$a.Path
 if ($t -match '^[a-zA-Z]:\\.*\.(lnk|exe)$') { $dest=$t }
 elseif($id) { $dest="shell:AppsFolder\"+$id }
 elseif($t){$dest="shell:AppsFolder\"+$t} else {continue}
 [void]$rows.Add(@{Name=$a.Name;Target=$dest;Path=$a.ExtendedProperty('System.Link.TargetParsingPath')})
}
if(!$folder -or $rows.Count -eq 0) {
 foreach($a in Get-StartApps) { [void]$rows.Add(@{Name=$a.Name;Target=("shell:AppsFolder\"+$a.AppID);Path=""}) }
}
ConvertTo-Json -Compress -InputObject @($rows)
`

func installed() (map[string]item, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 55*time.Second)
	defer cancel()
	root, e := windows.GetSystemDirectory()
	if e != nil {
		return nil, e
	}
	cmd := exec.CommandContext(ctx, filepath.Join(root, "WindowsPowerShell", "v1.0", "powershell.exe"), "-NoProfile", "-NonInteractive", "-Command", inventoryScript)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	cmd.WaitDelay = 2 * time.Second
	b, e := cmd.Output()
	if e != nil {
		return nil, e
	}
	var rows []struct {
		Name, Target string
		Path         any
	}
	if e = json.Unmarshal(bytes.TrimPrefix(b, []byte{239, 187, 191}), &rows); e != nil {
		return nil, e
	}
	m := map[string]item{}
	names := map[string]bool{}
	for _, r := range rows {
		name := strings.TrimSpace(r.Name)
		low := strings.ToLower(name)
		if name == "" || r.Target == "" || names[low] || strings.Contains(low, "uninstall") || strings.HasPrefix(low, "remove ") || strings.ContainsAny(r.Target, "\x00\r\n") {
			continue
		}
		if !strings.HasPrefix(r.Target, "shell:AppsFolder\\") && !(filepath.IsAbs(r.Target) && !strings.HasPrefix(r.Target, "\\\\") && (strings.EqualFold(filepath.Ext(r.Target), ".lnk") || strings.EqualFold(filepath.Ext(r.Target), ".exe"))) {
			continue
		}
		id := keyFor(r.Target)
		path, _ := r.Path.(string)
		if strings.EqualFold(filepath.Ext(r.Target), ".exe") {
			path = r.Target
		}
		m[id] = item{ID: id, Name: name, Target: r.Target, Path: path}
		names[low] = true
	}
	if len(m) == 0 {
		return m, errors.New("No shortcuts found")
	}
	return m, nil
}
func manual(path string) (item, error) {
	p := filepath.Clean(strings.Trim(strings.TrimSpace(path), "\""))
	if !filepath.IsAbs(p) || len(p) < 4 || p[1] != ':' || !strings.EqualFold(filepath.Ext(p), ".exe") {
		return item{}, errors.New("Choose a local .exe file on this PC")
	}
	if f, e := os.Stat(p); e != nil || f.IsDir() {
		return item{}, errors.New("File not found")
	}
	return item{ID: keyFor(p), Name: strings.TrimSuffix(filepath.Base(p), filepath.Ext(p)), Target: p, Path: p}, nil
}
func procPath(pid uint32) string {
	h, e := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
	if e != nil {
		return ""
	}
	defer windows.CloseHandle(h)
	var buf [2048]uint16
	n := uint32(len(buf))
	if windows.QueryFullProcessImageName(h, 0, &buf[0], &n) != nil {
		return ""
	}
	return windows.UTF16ToString(buf[:n])
}

var enumLock sync.Mutex
var found []item

func runningApps() []item {
	enumLock.Lock()
	defer enumLock.Unlock()
	found = nil
	seen := map[string]bool{}
	windows.EnumWindows(enumerator, nil)
	list := found
	found = nil
	out := list[:0]
	for _, v := range list {
		if !seen[v.ID] {
			out = append(out, v)
			seen[v.ID] = true
		}
	}
	return out
}

var enumerator = syscall.NewCallback(func(w, ptr uintptr) uintptr {
	if v, _, _ := visible.Call(w); v == 0 {
		return 1
	}
	if n, _, _ := textLen.Call(w); n == 0 {
		return 1
	}
	if parent, _, _ := owner.Call(w, 4); parent != 0 {
		return 1
	}
	var pid uint32
	getPID.Call(w, uintptr(unsafe.Pointer(&pid)))
	if pid == 0 || pid == windows.GetCurrentProcessId() {
		return 1
	}
	path := procPath(pid)
	if path == "" {
		return 1
	}
	name := strings.TrimSuffix(filepath.Base(path), filepath.Ext(path))
	if strings.EqualFold(name, "ApplicationFrameHost") || strings.EqualFold(name, "ShellExperienceHost") {
		return 1
	}
	if strings.EqualFold(name, "javaw") || strings.EqualFold(name, "java") {
		var title [250]uint16
		user.NewProc("GetWindowTextW").Call(w, uintptr(unsafe.Pointer(&title[0])), 250)
		if strings.Contains(strings.ToLower(windows.UTF16ToString(title[:])), "minecraft") {
			name = "Minecraft"
		}
	}
	found = append(found, item{ID: keyFor("running:" + path + name), Name: name, Path: path, Running: true, Window: w})
	return 1
})

func switchApp(x item) (string, error) {
	if x.Window != 0 {
		if v, _, _ := iconic.Call(x.Window); v != 0 {
			show.Call(x.Window, 9)
			for n := 0; n < 6; n++ {
				if v, _, _ := iconic.Call(x.Window); v == 0 {
					break
				}
				time.Sleep(9 * time.Millisecond)
			}
		}
		if ok, _, _ := foreground.Call(x.Window); ok == 0 {
			current, _, _ := user.NewProc("GetForegroundWindow").Call()
			if current != x.Window {
				return "", errors.New("Windows kept the current window in front. Try borderless mode or select the flashing app.")
			}
		}
		return x.Name, nil
	}
	if x.Target == "" {
		return "", errors.New("Open the app on the PC first")
	}
	var e error
	if strings.HasPrefix(x.Target, "shell:AppsFolder\\") {
		e = windows.ShellExecute(0, nil, z(x.Target), nil, nil, 1)
		if e != nil && !strings.ContainsAny(x.Target, "\r\n\x00\"") {
			if dir, err := windows.GetWindowsDirectory(); err == nil {
				e = windows.ShellExecute(0, z("open"), z(filepath.Join(dir, "explorer.exe")), z("\""+x.Target+"\""), nil, 1)
			}
		}
	} else {
		e = openSite(x.Target)
	}
	if e != nil {
		return "", errors.New("Windows could not open this app. Refresh or add the .exe on the PC.")
	}
	return "Opening " + x.Name, nil
}
func controlMedia(name string) (any, error) {
	vk, ok := map[string]uintptr{"play": 0xB3, "next": 0xB0, "previous": 0xB1, "louder": 0xAF, "quieter": 0xAE, "silence": 0xAD}[name]
	if !ok {
		return nil, errors.New("Unknown media button")
	}
	key := user.NewProc("keybd_event")
	key.Call(vk, 0, 1, 0)
	key.Call(vk, 0, 3, 0)
	return "", nil
}
func guid(s string) *windows.GUID {
	x, e := windows.GUIDFromString("{" + s + "}")
	if e != nil {
		panic(e)
	}
	return &x
}
func comInit() func() {
	runtime.LockOSThread()
	hr, _, _ := ole.NewProc("CoInitializeEx").Call(0, 0)
	return func() {
		if int32(hr) >= 0 {
			windows.CoUninitialize()
		}
		runtime.UnlockOSThread()
	}
}

type unknown struct{ v *[48]uintptr }

//go:uintptrescapes
func (u *unknown) call(n int, args ...uintptr) bool {
	if u == nil {
		return false
	}
	hr, _, _ := syscall.SyscallN(u.v[n], append([]uintptr{uintptr(unsafe.Pointer(u))}, args...)...)
	return int32(hr) >= 0
}
func (u *unknown) free() {
	if u != nil {
		u.call(2)
	}
}
func appIcon(a item) string {
	done := comInit()
	defer done()
	if a.Window != 0 {
		if b := windowIcon(a.Window); b != "" {
			return b
		}
	}
	for _, p := range []string{a.Target, a.Path} {
		if p == "" || strings.HasPrefix(p, "\\\\") {
			continue
		}
		var fac *unknown
		hr, _, _ := shell.NewProc("SHCreateItemFromParsingName").Call(uintptr(unsafe.Pointer(z(p))), 0, uintptr(unsafe.Pointer(guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"))), uintptr(unsafe.Pointer(&fac)))
		if int32(hr) < 0 || fac == nil {
			continue
		}
		var bmp uintptr
		ok := fac.call(3, 64|(64<<32), 4, uintptr(unsafe.Pointer(&bmp)))
		fac.free()
		if !ok || bmp == 0 {
			continue
		}
		data := readBitmap(bmp)
		gdi.NewProc("DeleteObject").Call(bmp)
		if data != "" {
			return data
		}
	}
	return ""
}
func readBitmap(bmp uintptr) string {
	var obj [32]byte
	if n, _, _ := gdi.NewProc("GetObjectW").Call(bmp, 32, uintptr(unsafe.Pointer(&obj[0]))); n == 0 {
		return ""
	}
	w := int(*(*int32)(unsafe.Pointer(&obj[4])))
	h := int(*(*int32)(unsafe.Pointer(&obj[8])))
	if w < 1 || h < 1 || w > 256 || h > 256 {
		return ""
	}
	head := [11]int32{40, int32(w), -int32(h), 1 | (32 << 16)}
	dc, _, _ := user.NewProc("GetDC").Call(0)
	defer user.NewProc("ReleaseDC").Call(0, dc)
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	data := img.Pix
	n, _, _ := gdi.NewProc("GetDIBits").Call(dc, bmp, 0, uintptr(h), uintptr(unsafe.Pointer(&data[0])), uintptr(unsafe.Pointer(&head[0])), 0)
	if int(n) != h {
		return ""
	}
	alpha := false
	for i := 0; i < len(data); i += 4 {
		data[i], data[i+2] = data[i+2], data[i]
		if data[i+3] > 0 {
			alpha = true
		}
	}
	if !alpha {
		for i := 3; i < len(data); i += 4 {
			data[i] = 255
		}
	}
	var out bytes.Buffer
	if png.Encode(&out, img) != nil {
		return ""
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(out.Bytes())
}

// Prefer the window's own icon. Games launched by javaw often use a generic
// executable icon. We borrow the HICON and draw only the icon into our own DIB.
func windowIcon(window uintptr) string {
	var icon uintptr
	user.NewProc("SendMessageTimeoutW").Call(window, 0x007f, 1, 0, 2, 55, uintptr(unsafe.Pointer(&icon)))
	if icon == 0 {
		icon, _, _ = user.NewProc("GetClassLongPtrW").Call(window, uintptr(^uint32(13)))
	}
	if icon == 0 {
		return ""
	}
	dc, _, _ := gdi.NewProc("CreateCompatibleDC").Call(0)
	if dc == 0 {
		return ""
	}
	defer gdi.NewProc("DeleteDC").Call(dc)
	head := [11]int32{40, 64, -64, 1 | (32 << 16)}
	var bits uintptr
	bmp, _, _ := gdi.NewProc("CreateDIBSection").Call(dc, uintptr(unsafe.Pointer(&head[0])), 0, uintptr(unsafe.Pointer(&bits)), 0, 0)
	if bmp == 0 {
		return ""
	}
	defer gdi.NewProc("DeleteObject").Call(bmp)
	if bits == 0 {
		return ""
	}
	prev, _, _ := gdi.NewProc("SelectObject").Call(dc, bmp)
	if prev == 0 {
		return ""
	}
	ok, _, _ := user.NewProc("DrawIconEx").Call(dc, 0, 0, icon, 64, 64, 0, 0, 3)
	gdi.NewProc("SelectObject").Call(dc, prev)
	if ok == 0 {
		return ""
	}
	return readBitmap(bmp)
}
