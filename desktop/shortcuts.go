package main

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
)

// Only local, explicitly chosen executables persist. The controller cannot set paths.
func (s *station) loadShortcuts() {
	base, err := os.UserConfigDir()
	if err != nil {
		return
	}
	s.file = filepath.Join(base, "Clutch", "Apps.json")
	b, err := os.ReadFile(s.file)
	var paths []string
	if err == nil && len(b) < 1<<20 && json.Unmarshal(b, &paths) == nil {
		for _, path := range paths {
			if x, e := manual(path); e == nil {
				s.custom[x.ID] = x
			}
		}
	}
}
func saveShortcuts(path string, m map[string]item) error {
	if path == "" {
		return errors.New("No Windows settings folder")
	}
	paths := make([]string, 0, len(m))
	for _, x := range m {
		paths = append(paths, x.Target)
	}
	sort.Strings(paths)
	data, err := json.MarshalIndent(paths, "", "  ")
	if err != nil {
		return err
	}
	if len(data) > 1<<20 {
		return errors.New("Too many apps")
	}
	base := filepath.Dir(path)
	if err = os.MkdirAll(base, 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(base, "new-list-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(data)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}
func (s *station) changeShortcut(opt option) error {
	var x item
	var err error
	if opt.Action == "add" {
		x, err = manual(opt.Path)
		if err != nil {
			return err
		}
	}
	s.Lock()
	defer s.Unlock()
	next := map[string]item{}
	for k, v := range s.custom {
		next[k] = v
	}
	if opt.Action == "add" {
		next[x.ID] = x
	} else {
		delete(next, opt.Key)
	}
	if saveShortcuts(s.file, next) != nil {
		return errors.New("Could not save the app list in Windows settings")
	}
	s.custom = next
	s.revision++
	s.cache = map[string]string{}
	return nil
}
