package main

import (
	"encoding/json"
	"github.com/gorilla/websocket"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestManualSettings(t *testing.T) {
	p := filepath.Join(t.TempDir(), "test", "Apps.json")
	apps := map[string]item{"x": {Name: "Some app", Target: "C:\\Games\\My game.exe"}}
	if err := saveShortcuts(p, apps); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(p)
	var paths []string
	if err != nil || json.Unmarshal(b, &paths) != nil || len(paths) != 1 || paths[0] != apps["x"].Target {
		t.Fatal("wrong persisted shortcuts")
	}
	if err := saveShortcuts(p, nil); err != nil {
		t.Fatal(err)
	}
	b, err = os.ReadFile(p)
	if err != nil || string(b) != "[]" {
		t.Fatal("shortcut removal failed")
	}
}

type offline func(*http.Request) (*http.Response, error)

func (f offline) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestPublicChatFixture(t *testing.T) {
	s := newStation()
	if _, e := s.youtube(command{Op: "video", Video: "AAAAAAAAAAA"}); e == nil {
		t.Fatal("missing key accepted")
	}
	saved := google
	defer func() { google = saved }()
	s.ytKey = token()
	calls := 0
	google = &http.Client{Transport: offline(func(r *http.Request) (*http.Response, error) {
		if r.Header.Get("X-Goog-Api-Key") != s.ytKey || strings.Contains(r.URL.String(), s.ytKey) || r.URL.Host != "www.googleapis.com" {
			t.Fatal("bad authentication")
		}
		var v string
		switch r.URL.Path {
		case "/youtube/v3/videos":
			v = `{"items":[{"snippet":{"channelId":"owner"},"liveStreamingDetails":{"activeLiveChatId":"room"}}]}`
		case "/youtube/v3/channels":
			if r.URL.Query().Get("id") != "owner" {
				t.Fatal("wrong channel")
			}
			v = `{"items":[{"statistics":{"subscriberCount":"420"}}]}`
		case "/youtube/v3/liveChat/messages":
			if r.URL.Query().Get("liveChatId") != "room" || r.URL.Query().Get("pageToken") != "cursor" {
				t.Fatal("bad chat session")
			}
			v = `{"items":[{"id":"1","snippet":{"displayMessage":"Hello"}}],"pollingIntervalMillis":8000}`
		default:
			t.Fatal("unexpected destination")
		}
		calls++
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(v))}, nil
	})}
	v, err := s.youtube(command{Op: "video", Video: "AAAAAAAAAAA"})
	if err != nil || obj(obj(v)["channel"])["subscriberCount"] != "420" {
		t.Fatal("invalid subscriber result")
	}
	c, err := s.youtube(command{Op: "chat", Session: "room", Next: "cursor"})
	if err != nil || obj(c)["pollingIntervalMillis"] != float64(8000) || calls != 3 {
		t.Fatal("chat response invalid")
	}
}
func TestTabRelay(t *testing.T) {
	s := newStation()
	srv := httptest.NewServer(http.HandlerFunc(s.extension))
	defer srv.Close()
	e := "ws" + strings.TrimPrefix(srv.URL, "http")
	h := http.Header{"Origin": []string{"chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
	c, _, err := websocket.DefaultDialer.Dial(e, h)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	c.SetReadDeadline(time.Now().Add(3 * time.Second))
	c.WriteJSON(map[string]string{"Key": s.ext, "Browser": "Test browser"})
	var r map[string]any
	if c.ReadJSON(&r) != nil || r["ok"] != true {
		t.Fatal("extension handshake")
	}
	c.WriteJSON(map[string]any{"Tabs": []tab{{ID: "14", Name: "Video"}}})
	var rows []tab
	for n := 0; n < 100; n++ {
		s.Lock()
		rows = s.tabList()
		s.Unlock()
		if len(rows) > 0 {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if len(rows) != 1 || rows[0].Name != "Video" {
		t.Fatal("tab list")
	}
	if _, err = s.focusTab("unavailable"); err == nil {
		t.Fatal("accepted unknown tab")
	}
	if _, err = s.focusTab(rows[0].ID); err != nil {
		t.Fatal(err)
	}
	if c.ReadJSON(&r) != nil || r["focus"] != "14" {
		t.Fatal("wrong focus request")
	}
}
