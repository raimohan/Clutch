// Linux is for the integration lab, never send input to the host computer.
package main

import "errors"

var unsupported = errors.New("Requires the Windows desktop companion")

func installed() (map[string]item, error) { return map[string]item{}, unsupported }
func runningApps() []item                 { return nil }
func manual(string) (item, error)         { return item{}, unsupported }
func appIcon(item) string                 { return "" }
func switchApp(item) (string, error)      { return "", unsupported }
func controlMedia(string) (any, error)    { return nil, unsupported }
func sound(command) (any, error)          { return nil, unsupported }
func openSite(string) error               { return unsupported }
