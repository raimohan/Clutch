package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"github.com/gorilla/websocket"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
)

type tab struct{ ID, Name, Browser string }
type browser struct {
	socket *websocket.Conn
	tabs   []tab
	mu     sync.Mutex
}

var extOrigin = regexp.MustCompile("^chrome-extension://[a-p]{32}$")

func (s *station) extension(w http.ResponseWriter, r *http.Request) {
	u := websocket.Upgrader{CheckOrigin: func(r *http.Request) bool { return extOrigin.MatchString(r.Header.Get("Origin")) }}
	c, e := u.Upgrade(w, r, nil)
	if e != nil {
		return
	}
	defer c.Close()
	c.SetReadLimit(150000)
	c.SetReadDeadline(now().Add(3 * time.Second))
	var entry struct{ Key, Browser string }
	if c.ReadJSON(&entry) != nil || entry.Key != s.ext {
		return
	}
	b := &browser{socket: c}
	id := token()[:12]
	s.Lock()
	s.tabs[id] = b
	s.Unlock()
	defer func() { s.Lock(); delete(s.tabs, id); s.Unlock() }()
	c.WriteJSON(map[string]any{"ok": true})
	for {
		c.SetReadDeadline(now().Add(70 * time.Second))
		var pack struct{ Tabs []tab }
		if c.ReadJSON(&pack) != nil {
			return
		}
		if len(pack.Tabs) > 500 {
			return
		}
		for i := range pack.Tabs {
			pack.Tabs[i].ID = id + "-" + pack.Tabs[i].ID
			pack.Tabs[i].Browser = entry.Browser
		}
		s.Lock()
		b.tabs = pack.Tabs
		s.Unlock()
	}
}
func (s *station) tabList() []tab {
	tabs := []tab{}
	for _, b := range s.tabs {
		tabs = append(tabs, b.tabs...)
	}
	return tabs
}
func (s *station) focusTab(id string) (any, error) {
	key, n, ok := strings.Cut(id, "-")
	s.Lock()
	b := s.tabs[key]
	found := false
	name := ""
	if b != nil && ok {
		for _, t := range b.tabs {
			if t.ID == id {
				found = true
				name = t.Browser
				break
			}
		}
	}
	s.Unlock()
	if !found {
		return nil, errors.New("This tab closed. Refresh the Apps page.")
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.socket.SetWriteDeadline(now().Add(2 * time.Second))
	if b.socket.WriteJSON(map[string]string{"focus": n}) != nil {
		return nil, errors.New("Browser disconnected")
	}
	for _, w := range runningApps() {
		if match(item{Name: name}, w) {
			switchApp(w)
			break
		}
	}
	return "Tab requested", nil
}

var videoID = regexp.MustCompile("^[a-zA-Z0-9_-]{11}$")
var google = &http.Client{Timeout: 9 * time.Second, CheckRedirect: func(r *http.Request, old []*http.Request) error { return http.ErrUseLastResponse }}

func getYT(key, path string, v url.Values) (map[string]any, error) {
	req, _ := http.NewRequest("GET", "https://www.googleapis.com/youtube/v3/"+path+"?"+v.Encode(), nil)
	req.Header.Set("X-Goog-Api-Key", key)
	res, e := google.Do(req)
	if e != nil {
		return nil, errors.New("YouTube is unavailable. Check the PC connection.")
	}
	defer res.Body.Close()
	var data map[string]any
	if json.NewDecoder(io.LimitReader(res.Body, 2<<20)).Decode(&data) != nil {
		return nil, errors.New("YouTube returned an invalid response")
	}
	if res.StatusCode != 200 {
		switch res.StatusCode {
		case 429:
			return nil, errors.New("YouTube rate limit. Try again later.")
		case 404:
			return nil, errors.New("Check the public stream or chat ID")
		case 403:
			return nil, errors.New("YouTube denied access. Check API permissions, live chat and quota.")
		}
		return nil, fmt.Errorf("YouTube error %d. Check your API key and stream.", res.StatusCode)
	}
	return data, nil
}
func obj(v any) map[string]any { x, _ := v.(map[string]any); return x }
func firstItem(d map[string]any) map[string]any {
	a, _ := d["items"].([]any)
	if len(a) > 0 {
		return obj(a[0])
	}
	return nil
}
func (s *station) youtube(q command) (any, error) {
	s.Lock()
	key := s.ytKey
	s.Unlock()
	if key == "" {
		return nil, errors.New("Add a YouTube Data API key in Clutch Desktop")
	}
	if q.Op == "chat" {
		if q.Session == "" || len(q.Session) > 512 || len(q.Next) > 2048 {
			return nil, errors.New("Invalid chat")
		}
		args := url.Values{"liveChatId": {q.Session}, "part": {"snippet,authorDetails"}, "maxResults": {"200"}, "fields": {"nextPageToken,pollingIntervalMillis,offlineAt,items(id,snippet(displayMessage),authorDetails(displayName,isChatOwner,isChatModerator))"}}
		if q.Next != "" {
			args.Set("pageToken", q.Next)
		}
		return getYT(key, "liveChat/messages", args)
	}
	if !videoID.MatchString(q.Video) {
		return nil, errors.New("Invalid video ID")
	}
	d, e := getYT(key, "videos", url.Values{"part": {"liveStreamingDetails,snippet"}, "id": {q.Video}, "fields": {"items(snippet(channelId,title,channelTitle),liveStreamingDetails(activeLiveChatId,concurrentViewers))"}})
	if e != nil {
		return nil, e
	}
	v := firstItem(d)
	if v == nil {
		return nil, errors.New("This video is unavailable or private")
	}
	id, _ := obj(v["snippet"])["channelId"].(string)
	if id != "" {
		chanData, err := getYT(key, "channels", url.Values{"part": {"statistics"}, "id": {id}, "fields": {"items(statistics(subscriberCount,hiddenSubscriberCount))"}})
		if err == nil {
			v["channel"] = firstItem(chanData)["statistics"]
		}
	}
	return v, nil
}
