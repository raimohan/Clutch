package main

import (
	"errors"
	"math"
	"path/filepath"
	"strings"
	"unsafe"
)

type audioLine struct {
	ID, Name string
	Level    int
	Muted    bool
}

func sound(q command) (any, error) {
	if q.Value < 0 || q.Value > 100 {
		return nil, errors.New("Volume must be 0 to 100")
	}
	done := comInit()
	defer done()
	err := errors.New("Could not read Windows audio sessions")
	var devices, dev, mgr, lines *unknown
	hr, _, _ := ole.NewProc("CoCreateInstance").Call(uintptr(unsafe.Pointer(guid("BCDE0395-E52F-467C-8E3D-C4579291692E"))), 0, 1, uintptr(unsafe.Pointer(guid("A95664D2-9614-4F35-A746-DE8DB63617E6"))), uintptr(unsafe.Pointer(&devices)))
	if int32(hr) < 0 || devices == nil {
		return nil, err
	}
	defer devices.free()
	if !devices.call(4, 0, 1, uintptr(unsafe.Pointer(&dev))) {
		return nil, err
	}
	defer dev.free()
	if !dev.call(3, uintptr(unsafe.Pointer(guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"))), 23, 0, uintptr(unsafe.Pointer(&mgr))) {
		return nil, err
	}
	defer mgr.free()
	if !mgr.call(5, uintptr(unsafe.Pointer(&lines))) {
		return nil, err
	}
	defer lines.free()
	var count int32
	if !lines.call(3, uintptr(unsafe.Pointer(&count))) {
		return nil, err
	}
	out := []audioLine{}
	seen := map[string]bool{}
	for i := int32(0); i < count && i < 300; i++ {
		var line, ctl, vol *unknown
		if !lines.call(4, uintptr(i), uintptr(unsafe.Pointer(&line))) {
			continue
		}
		defer line.free()
		if !line.call(0, uintptr(unsafe.Pointer(guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"))), uintptr(unsafe.Pointer(&ctl))) {
			continue
		}
		defer ctl.free()
		var pid uint32
		var state int32
		if !ctl.call(14, uintptr(unsafe.Pointer(&pid))) || pid == 0 || !ctl.call(3, uintptr(unsafe.Pointer(&state))) || state == 2 {
			continue
		}
		path := procPath(pid)
		if path == "" {
			continue
		}
		id := keyFor("audio:" + path)
		if !ctl.call(0, uintptr(unsafe.Pointer(guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"))), uintptr(unsafe.Pointer(&vol))) {
			continue
		}
		defer vol.free()
		if id == q.Key {
			if q.Op == "level" && !vol.call(3, uintptr(math.Float32bits(float32(q.Value)/100)), 0) {
				return nil, err
			}
			if q.Op == "mute" && !vol.call(5, uintptr(q.Value&1), 0) {
				return nil, err
			}
		}
		var level float32
		var muted int32
		if !seen[id] && vol.call(4, uintptr(unsafe.Pointer(&level))) && vol.call(6, uintptr(unsafe.Pointer(&muted))) {
			out = append(out, audioLine{id, strings.TrimSuffix(filepath.Base(path), filepath.Ext(path)), int(math.Round(float64(level) * 100)), muted != 0})
			seen[id] = true
		}
	}
	if q.Op != "audio" && !seen[q.Key] {
		return nil, errors.New("This app stopped playing audio")
	}
	return out, nil
}
