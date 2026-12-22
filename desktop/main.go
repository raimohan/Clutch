// Clutch Desktop. Only a paired controller can use the two private WebSockets.
package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/gorilla/websocket"
	qrcode "github.com/skip2/go-qrcode"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed console.html
var console string
var now = time.Now

func hash(s string) string { d := sha256.Sum256([]byte(s)); return hex.EncodeToString(d[:]) }
func token() string {
	var b [32]byte
	if _, e := rand.Read(b[:]); e != nil {
		panic(e)
	}
	return hex.EncodeToString(b[:])
}
func short(s string) string { return hash(s)[:8] }
func certificate(addr string) (tls.Certificate, string, error) {
	k, e := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if e != nil {
		return tls.Certificate{}, "", e
	}
	c := &x509.Certificate{SerialNumber: big.NewInt(now().UnixNano()), Subject: pkix.Name{CommonName: "Clutch Desktop"}, NotBefore: now().Add(-24 * time.Hour), NotAfter: now().AddDate(1, 0, 0), IPAddresses: []net.IP{net.ParseIP(addr)}, KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, BasicConstraintsValid: true}
	der, e := x509.CreateCertificate(rand.Reader, c, c, &k.PublicKey, k)
	if e != nil {
		return tls.Certificate{}, "", e
	}
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: k}, hash(string(der)), nil
}

type adapter struct{ IP, Name, Kind string }

func private(ip net.IP) bool {
	return ip.To4() != nil && (ip.IsPrivate() || (ip.To4()[0] == 100 && ip.To4()[1]&192 == 64))
}
func networks() []adapter {
	out := []adapter{}
	rows, _ := net.Interfaces()
	for _, row := range rows {
		if row.Flags&net.FlagUp == 0 {
			continue
		}
		addrs, _ := row.Addrs()
		for _, a := range addrs {
			ip, _, _ := net.ParseCIDR(a.String())
			if !private(ip) {
				continue
			}
			kind := "USB / Ethernet"
			s := strings.ToLower(row.Name)
			if strings.Contains(s, "wi-fi") || strings.Contains(s, "wifi") || strings.Contains(s, "wlan") {
				kind = "Wi-Fi"
			}
			if strings.Contains(s, "virtual") || strings.Contains(s, "vethernet") || strings.Contains(s, "vmware") || strings.Contains(s, "vbox") {
				kind = "Virtual"
			}
			if strings.Contains(s, "tailscale") || !ip.IsPrivate() {
				kind = "VPN"
			}
			out = append(out, adapter{ip.String(), row.Name, kind})
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[j].Kind == "Virtual" && out[i].Kind != "Virtual" })
	return out
}

type item struct {
	ID, Name     string
	Running      bool
	Target, Path string
	Window       uintptr
	Icon         string
}
type command struct {
	ID, Op, Key, Url, Tab, Video, Next, Session string
	Value                                       int
}
type response struct {
	ID    string
	Data  any
	Error string
}
type station struct {
	sync.Mutex
	file, local, admin, ext, allowed, pending, phone, address, qr, obs, ytKey string
	until                                                                     time.Time
	listener                                                                  net.Listener
	sessions                                                                  map[*websocket.Conn]bool
	inventory                                                                 map[string]item
	custom                                                                    map[string]item
	cache                                                                     map[string]string
	revision                                                                  int
	refreshing                                                                bool
	lastScan                                                                  time.Time
	scanError                                                                 string
	tabs                                                                      map[string]*browser
}

func newStation() *station {
	return &station{admin: token(), ext: token(), sessions: map[*websocket.Conn]bool{}, tabs: map[string]*browser{}, cache: map[string]string{}, custom: map[string]item{}, obs: "127.0.0.1:4455"}
}
func (s *station) stopLocked() {
	if s.listener != nil {
		s.listener.Close()
		s.listener = nil
	}
	for c := range s.sessions {
		c.Close()
	}
	s.sessions = map[*websocket.Conn]bool{}
	s.allowed = ""
	s.pending = ""
	s.phone = ""
	s.qr = ""
	s.address = ""
}
func (s *station) start(addr string, port int, obsPort int) error {
	if port < 0 || port > 65535 || obsPort < 1 || obsPort > 65535 || port == obsPort || addr == "0.0.0.0" {
		return errors.New("Choose two different valid ports")
	}
	cert, pin, e := certificate(addr)
	if e != nil {
		return e
	}
	s.Lock()
	defer s.Unlock()
	s.stopLocked()
	listener, e := net.Listen("tcp4", net.JoinHostPort(addr, strconv.Itoa(port)))
	if e != nil {
		return errors.New("Could not open this adapter. Refresh the list or close another copy of Clutch.")
	}
	s.listener = listener
	s.address = listener.Addr().String()
	s.obs = fmt.Sprintf("127.0.0.1:%d", obsPort)
	data := "clutch://" + s.address + "/" + pin
	b, e := qrcode.Encode(data, qrcode.Medium, 384)
	if e != nil {
		return e
	}
	s.qr = "data:image/png;base64," + base64.StdEncoding.EncodeToString(b)
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { s.incoming(w, r, listener) }), ReadHeaderTimeout: 4 * time.Second, IdleTimeout: 12 * time.Second, MaxHeaderBytes: 8192}
	go server.Serve(tls.NewListener(listener, &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}))
	go s.refresh(true)
	return nil
}

var secret = regexp.MustCompile("^[0-9a-f]{64}$")
var upgrade = websocket.Upgrader{HandshakeTimeout: 4 * time.Second, CheckOrigin: func(r *http.Request) bool { return r.Header.Get("Origin") == "" }}

func (s *station) incoming(w http.ResponseWriter, r *http.Request, listener net.Listener) {
	who, _, _ := net.SplitHostPort(r.RemoteAddr)
	ip := net.ParseIP(who)
	key := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if (!private(ip) && !ip.IsLoopback()) || !secret.MatchString(key) || (r.URL.Path != "/desk" && r.URL.Path != "/obs") {
		http.Error(w, "Access denied", 403)
		return
	}
	s.Lock()
	if listener != s.listener || (s.allowed != "" && key != s.allowed) || (r.URL.Path == "/obs" && key != s.allowed) {
		s.Unlock()
		http.Error(w, "Check pairing on PC", 403)
		return
	}
	if s.allowed == "" {
		if s.pending != "" && s.pending != key && now().Before(s.until) {
			s.Unlock()
			http.Error(w, "Waiting for another phone", 409)
			return
		}
		s.pending = key
		s.until = now().Add(90 * time.Second)
		s.phone = who
	}
	dest := s.obs
	s.Unlock()
	c, e := upgrade.Upgrade(w, r, nil)
	if e != nil {
		return
	}
	defer c.Close()
	s.Lock()
	if listener != s.listener {
		s.Unlock()
		return
	}
	s.sessions[c] = true
	s.Unlock()
	defer func() { s.Lock(); delete(s.sessions, c); s.Unlock() }()
	if r.URL.Path == "/obs" {
		s.Lock()
		ok := s.allowed == key && s.listener == listener
		s.Unlock()
		if ok {
			relay(c, dest)
		}
		return
	}
	// Recheck on each message. Closing a station revokes both sockets immediately.
	c.SetReadLimit(32768)
	c.SetReadDeadline(now().Add(32 * time.Second))
	c.SetPingHandler(func(x string) error {
		c.SetReadDeadline(now().Add(32 * time.Second))
		return c.WriteControl(websocket.PongMessage, []byte(x), now().Add(3*time.Second))
	})
	type incomingFrame struct {
		q        command
		approved bool
	}
	frames := make(chan incomingFrame, 3)
	ended := make(chan struct{})
	defer close(ended)
	go func() {
		defer close(frames)
		for {
			var q command
			if c.ReadJSON(&q) != nil {
				return
			}
			s.Lock()
			valid := s.listener == listener && s.allowed == key
			s.Unlock()
			c.SetReadDeadline(now().Add(32 * time.Second))
			select {
			case frames <- incomingFrame{q, valid}:
			case <-ended:
				return
			}
		}
	}()
	notified := false
	for {
		s.Lock()
		ok := s.allowed == key && s.listener == listener
		waiting := s.pending == key && now().Before(s.until)
		s.Unlock()
		if ok {
			break
		}
		if !waiting {
			return
		}
		if !notified {
			if c.WriteJSON(map[string]any{"event": "wait", "code": short(key)}) != nil {
				return
			}
			notified = true
		}
		select {
		case <-frames:
			return
		case <-time.After(130 * time.Millisecond):
		}
	}
	if c.WriteJSON(map[string]any{"event": "ready", "version": 2}) != nil {
		return
	}
	var out sync.Mutex
	work := make(chan struct{}, 12)
	for packet := range frames {
		q := packet.q
		if !packet.approved || len(q.ID) > 32 || q.ID == "" {
			return
		}
		select {
		case work <- struct{}{}:
		default:
			return
		}
		go func(req command) {
			defer func() { <-work }()
			s.Lock()
			valid := s.listener == listener && s.allowed == key
			s.Unlock()
			if !valid {
				return
			}
			d, e := s.handle(req)
			res := response{ID: req.ID, Data: d}
			if e != nil {
				res.Error = e.Error()
			}
			out.Lock()
			defer out.Unlock()
			c.SetWriteDeadline(now().Add(5 * time.Second))
			if c.WriteJSON(res) != nil {
				c.Close()
			}
		}(q)
	}
}
func relay(phone *websocket.Conn, obs string) {
	o, _, e := (&websocket.Dialer{HandshakeTimeout: 3 * time.Second}).Dial("ws://"+obs+"/", nil)
	if e != nil {
		phone.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(4101, "Open OBS and enable WebSocket"), now().Add(time.Second))
		return
	}
	defer o.Close()
	both := make(chan bool, 2)
	pass := func(a, b *websocket.Conn) {
		defer func() { both <- true }()
		a.SetReadLimit(6 << 20)
		for {
			t, p, e := a.ReadMessage()
			if e != nil {
				if ce, ok := e.(*websocket.CloseError); ok && ce.Code >= 4000 && ce.Code <= 4999 {
					b.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(ce.Code, "OBS closed"), now().Add(time.Second))
				}
				return
			}
			if t != websocket.TextMessage {
				return
			}
			b.SetWriteDeadline(now().Add(5 * time.Second))
			if b.WriteMessage(t, p) != nil {
				return
			}
		}
	}
	go pass(phone, o)
	go pass(o, phone)
	<-both
}
func (s *station) refresh(force bool) {
	s.Lock()
	if s.refreshing || (!force && now().Sub(s.lastScan) < 12*time.Second) {
		s.Unlock()
		return
	}
	s.refreshing = true
	s.Unlock()
	data, err := installed()
	s.Lock()
	defer s.Unlock()
	if err != nil {
		s.scanError = "Windows returned a partial list. You can add missing apps on the PC."
	} else {
		s.scanError = ""
	}
	if len(data) > 0 || s.inventory == nil {
		s.cache = map[string]string{}
		s.inventory = data
	}
	s.revision++
	s.refreshing = false
	s.lastScan = now()
}
func (s *station) apps() ([]item, map[string]item) {
	s.Lock()
	m := make(map[string]item, len(s.inventory))
	for k, x := range s.inventory {
		m[k] = x
	}
	for k, x := range s.custom {
		m[k] = x
	}
	s.Unlock()
	windows := runningApps()
	names := map[string]bool{}
	for _, w := range windows {
		name := strings.ToLower(w.Name)
		if !names[name] {
			for id, v := range m {
				if match(v, w) {
					v.Window = w.Window
					v.Running = true
					m[id] = v
					names[name] = true
				}
			}
		}
		m[w.ID] = w
	}
	out := make([]item, 0, len(m))
	for _, v := range m {
		if !v.Running || v.Target != "" || !names[strings.ToLower(v.Name)] {
			out = append(out, item{ID: v.ID, Name: v.Name, Running: v.Running})
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Running != out[j].Running {
			return out[i].Running
		}
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})
	return out, m
}
func match(a, b item) bool {
	if a.Path != "" && strings.EqualFold(a.Path, b.Path) {
		return true
	}
	an, bn := strings.ToLower(a.Name), strings.ToLower(b.Name)
	if an == bn {
		return true
	}
	return (bn == "chrome" && an == "google chrome") || (bn == "msedge" && an == "microsoft edge") || (bn == "brave" && an == "brave browser") || (bn == "discord" && an == "discord")
}
func safeURL(raw string) bool {
	if len(raw) > 2048 || strings.ContainsAny(raw, "\r\n\x00\\\" ") {
		return false
	}
	u, e := url.Parse(raw)
	return e == nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil && strings.HasPrefix(raw, "https://")
}
func (s *station) handle(q command) (any, error) {
	switch q.Op {
	case "list":
		if q.Value == 1 {
			go s.refresh(false)
		}
		list, _ := s.apps()
		s.Lock()
		defer s.Unlock()
		return map[string]any{"apps": list, "busy": s.refreshing, "warning": s.scanError, "rev": s.revision, "youtube": s.ytKey != "", "tabs": s.tabList()}, nil
	case "icon":
		s.Lock()
		im := s.cache[q.Key]
		a, ok := s.custom[q.Key]
		if !ok {
			a, ok = s.inventory[q.Key]
		}
		s.Unlock()
		if im != "" {
			return im, nil
		}
		if !ok {
			for _, running := range runningApps() {
				if running.ID == q.Key {
					a = running
					ok = true
					break
				}
			}
		}
		if !ok {
			return "", nil
		}
		im = appIcon(a)
		s.Lock()
		if im != "" {
			s.cache[q.Key] = im
		}
		s.Unlock()
		return im, nil
	case "focus":
		_, all := s.apps()
		a, ok := all[q.Key]
		if !ok {
			return nil, errors.New("This app is no longer available. Refresh Apps.")
		}
		return switchApp(a)
	case "site":
		if !safeURL(q.Url) {
			return nil, errors.New("Use an HTTPS website address")
		}
		return "Opened in default browser", openSite(q.Url)
	case "media":
		return controlMedia(q.Key)
	case "tab":
		return s.focusTab(q.Tab)
	case "audio", "level", "mute":
		return sound(q)
	case "video", "chat":
		return s.youtube(q)
	}
	return nil, errors.New("Unsupported action")
}

type option struct {
	Action, Addr, Key, Path, Code string
	Port                          int
}

func (s *station) panel(w http.ResponseWriter, r *http.Request) {
	if r.Host != s.local {
		http.Error(w, "Local access only", 403)
		return
	}
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Content-Security-Policy", "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'")
	if r.URL.Path == "/tabs" {
		s.extension(w, r)
		return
	}
	if r.URL.Path == "/" && r.Method == "GET" {
		h.Set("Content-Type", "text/html; charset=utf-8")
		io.WriteString(w, console)
		return
	}
	if r.Method != "POST" || r.URL.Path != "/panel" || r.Header.Get("X-Clutch") != s.admin {
		http.Error(w, "Local access only", 403)
		return
	}
	var opt option
	if json.NewDecoder(io.LimitReader(r.Body, 10000)).Decode(&opt) != nil {
		http.Error(w, "Invalid", 400)
		return
	}
	var e error
	switch opt.Action {
	case "bind":
		e = errors.New("Select a connected adapter")
		for _, a := range networks() {
			if a.IP == opt.Addr {
				e = s.start(a.IP, 45920, opt.Port)
				break
			}
		}
	case "allow", "deny":
		s.Lock()
		if s.pending != "" && short(s.pending) == opt.Code && now().Before(s.until) {
			if opt.Action == "allow" {
				s.allowed = s.pending
			}
			s.pending = ""
		}
		s.Unlock()
	case "stop":
		s.Lock()
		s.stopLocked()
		s.Unlock()
	case "youtube":
		s.Lock()
		s.ytKey = strings.TrimSpace(opt.Key)
		s.Unlock()
	case "add", "remove":
		e = s.changeShortcut(opt)
	case "exit":
		go func() { time.Sleep(500 * time.Millisecond); os.Exit(0) }()
	}
	s.Lock()
	if now().After(s.until) {
		s.pending = ""
	}
	code := ""
	if s.pending != "" {
		code = short(s.pending)
	}
	view := map[string]any{"address": s.address, "qr": s.qr, "code": code, "client": s.phone, "paired": s.allowed != "", "connected": len(s.sessions) > 0 && s.allowed != "", "count": len(s.inventory) + len(s.custom), "scanning": s.refreshing, "extension": s.ext, "warning": s.scanError, "youtube": s.ytKey != ""}
	custom := map[string]string{}
	for k, v := range s.custom {
		custom[k] = v.Name
	}
	view["custom"] = custom
	check := s.obs
	s.Unlock()
	if opt.Action == "init" || opt.Action == "refresh" {
		view["adapters"] = networks()
	}
	if opt.Action == "refresh" {
		go s.refresh(true)
	}
	if e != nil {
		view["error"] = e.Error()
	}
	if opt.Action != "poll" {
		o, err := net.DialTimeout("tcp", check, 250*time.Millisecond)
		if err == nil {
			o.Close()
		}
		view["obsOK"] = err == nil
	}
	h.Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(view)
}
func main() {
	s := newStation()
	s.loadShortcuts()
	l, e := net.Listen("tcp4", "127.0.0.1:45919")
	if e != nil {
		fmt.Println("Clutch Desktop is already open or port 45919 is busy. Use the existing window.")
		time.Sleep(6 * time.Second)
		return
	}
	s.local = l.Addr().String()
	page := "http://" + s.local + "/#" + s.admin
	fmt.Println("CLUTCH  /  Desktop 2.0\nKeep this window open while using your deck.\nKeep the pairing panel off stream. If the browser tab is closed, restart Clutch Desktop to pair again.")
	go func() {
		time.Sleep(420 * time.Millisecond)
		if openSite(page) != nil {
			fmt.Println("Open this private link on this PC only. Never share it on stream.\n" + page)
		}
	}()
	(&http.Server{Handler: http.HandlerFunc(s.panel), ReadHeaderTimeout: 4 * time.Second, IdleTimeout: 20 * time.Second}).Serve(l)
}
