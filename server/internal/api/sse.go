package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"onlineorders/server/internal/domain"
	"onlineorders/server/internal/events"
)

func (s *Server) publicEvents(w http.ResponseWriter, r *http.Request) {
	sessionID := r.URL.Query().Get("sessionId")
	tableNo := r.URL.Query().Get("tableNo")
	if sessionID == "" && tableNo == "" {
		writeError(w, domain.BadRequest("缺少 sessionId 或 tableNo"))
		return
	}
	s.streamEvents(w, r, func(event events.Event) bool {
		return (sessionID != "" && event.SessionID == sessionID) ||
			(tableNo != "" && event.TableNo == tableNo)
	})
}

func (s *Server) adminEvents(w http.ResponseWriter, r *http.Request) {
	s.streamEvents(w, r, nil)
}

func (s *Server) streamEvents(w http.ResponseWriter, r *http.Request, filter func(events.Event) bool) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, domain.NewError(500, "sse_unsupported", "当前服务器不支持 SSE"))
		return
	}

	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	fmt.Fprint(w, ": connected\n\n")
	flusher.Flush()

	ch, unsubscribe := s.hub.Subscribe()
	defer unsubscribe()

	ticker := time.NewTicker(20 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case <-ticker.C:
			if _, err := fmt.Fprint(w, ": ping\n\n"); err != nil {
				return
			}
			flusher.Flush()
		case event, ok := <-ch:
			if !ok {
				return
			}
			if filter != nil && !filter(event) {
				continue
			}
			payload, err := json.Marshal(event)
			if err != nil {
				continue
			}
			if _, err := fmt.Fprintf(w, "event: %s\ndata: %s\n\n", event.Type, payload); err != nil {
				return
			}
			flusher.Flush()
		}
	}
}
