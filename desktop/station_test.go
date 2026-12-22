package main

import (
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"github.com/gorilla/websocket"
	"io"
	"net"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

func TestRules(t *testing.T) {
	for _, u := range []string{"file:///C:/x", "javascript:location", "https://a:b@example.org/", "http://test.test", "https:///", "https://bad.test/\nfoo", "cmd://anything", "https://x\\evil"} {
		if safeURL(u) {
			t.Fatal("untrusted scheme accepted")
		}
	}
	if !safeURL("https://example.com/home?a=3") {
		t.Fatal("valid https rejected")
	}
	s := newStation()
	for _, cmd := range []command{{Op: "focus", Key: "C:\\app.exe"}, {Op: "exec"}, {Op: "site", Url: "ftp://a"}} {
		if _, e := s.handle(cmd); e == nil {
			t.Fatal("unrecognised command ran")
		}
	}
	if !private(net.ParseIP("10.163.88.152")) || !private(net.ParseIP("192.168.1.3")) || !private(net.ParseIP("100.120.0.1")) || private(net.ParseIP("8.8.8.8")) {
		t.Fatal("interface selection")
	}
}
func TestApproval(t *testing.T) {
	s := newStation()
	if e := s.start("127.0.0.1", 0, 14455); e != nil {
		t.Fatal(e)
	}
	defer func() { s.Lock(); s.stopLocked(); s.Unlock() }()
	addr := s.address
	// Verify a fresh local TLS identity using the test's own first dial.
	pool := x509.NewCertPool()
	sock, e := tls.Dial("tcp", addr, &tls.Config{InsecureSkipVerify: true})
	if e != nil {
		t.Fatal(e)
	}
	pool.AddCert(sock.ConnectionState().PeerCertificates[0])
	sock.Close()
	d := websocket.Dialer{TLSClientConfig: &tls.Config{RootCAs: pool}}
	k := token()
	header := http.Header{}
	header.Set("Authorization", "Bearer "+k)
	_, res, e := d.Dial("wss://"+addr+"/obs", header)
	if e == nil || res.StatusCode != 403 {
		t.Fatal("unapproved OBS connection")
	}
	res.Body.Close()
	c, _, e := d.Dial("wss://"+addr+"/desk", header)
	if e != nil {
		t.Fatal(e)
	}
	defer c.Close()
	var m map[string]any
	if c.ReadJSON(&m) != nil || m["event"] != "wait" || m["code"] != short(k) {
		t.Fatal("missing approval")
	}
	s.Lock()
	s.pending = ""
	s.allowed = k
	s.Unlock()
	if c.ReadJSON(&m) != nil || m["event"] != "ready" {
		t.Fatal("approval failed")
	}
	header.Set("Authorization", "Bearer "+token())
	if _, _, e = d.Dial("wss://"+addr+"/desk", header); e == nil {
		t.Fatal("second controller accepted")
	}
	if e = c.WriteJSON(command{ID: "1", Op: "not-an-action"}); e != nil {
		t.Fatal(e)
	}
	var out response
	if e = c.ReadJSON(&out); e != nil || out.Error == "" {
		t.Fatal("unknown command accepted")
	}
}
func TestDesktopFixture(t *testing.T) {
	if os.Getenv("CLUTCH_FIXTURE") != "1" {
		t.SkipNow()
	}
	s := newStation()
	l, err := net.Listen("tcp4", "127.0.0.1:45919")
	if err != nil {
		t.Fatal(err)
	}
	s.local = l.Addr().String()
	if e := s.start("127.0.0.1", 45920, 14455); e != nil {
		t.Fatal(e)
	}
	// In-memory fixture. No real desktop actions on Linux.
	s.Lock()
	s.custom["example"] = item{ID: "example", Name: "Lab app", Target: "test"}
	s.Unlock()
	go http.Serve(l, http.HandlerFunc(s.panel))
	r, e := http.NewRequest("POST", "http://"+s.local+"/panel", strings.NewReader("{}"))
	if e != nil {
		t.Fatal(e)
	}
	r.Header.Set("X-Clutch", s.admin)
	resp, err := http.DefaultClient.Do(r)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	if !strings.Contains(string(raw), "data:image/png") {
		t.Fatal("QR missing")
	}
	fmt.Println("PANEL http://" + s.local + "/#" + s.admin)
	time.Sleep(160 * time.Second)
}
