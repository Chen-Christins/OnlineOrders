package api

import (
	"net/http"
	"time"

	"github.com/gorilla/websocket"

	"onlineorders/server/internal/domain"
)

var wsUpgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 4096,
	// 当前使用 token 鉴权；生产环境可进一步限制 Origin。
	CheckOrigin: func(_ *http.Request) bool { return true },
}

func (s *Server) websocket(w http.ResponseWriter, r *http.Request) {
	rawToken := r.URL.Query().Get("token")
	if rawToken == "" {
		writeError(w, domain.NewError(http.StatusUnauthorized, "unauthorized", "缺少 token"))
		return
	}
	claims, err := s.auth.Parse(rawToken)
	if err != nil {
		writeError(w, domain.NewError(http.StatusUnauthorized, "unauthorized", "登录已过期，请重新登录"))
		return
	}

	scope := r.URL.Query().Get("scope")
	sessionID := r.URL.Query().Get("sessionId")
	if scope == "admin" {
		if claims.Role == "customer" || claims.Role == "" {
			writeError(w, domain.NewError(http.StatusForbidden, "forbidden", "没有商家权限"))
			return
		}
	} else if scope == "session" {
		if sessionID == "" {
			writeError(w, domain.NewError(http.StatusBadRequest, "bad_request", "缺少 sessionId"))
			return
		}
	} else {
		writeError(w, domain.NewError(http.StatusBadRequest, "bad_request", "scope 必须是 admin 或 session"))
		return
	}

	conn, err := wsUpgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer conn.Close()
	conn.SetReadLimit(1024)

	ch, unsubscribe := s.hub.Subscribe()
	defer unsubscribe()

	done := make(chan struct{})
	go func() {
		defer close(done)
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	}()

	if err := conn.WriteJSON(map[string]any{"type": "connected", "at": time.Now().UTC()}); err != nil {
		return
	}

	ticker := time.NewTicker(20 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-done:
			return
		case <-r.Context().Done():
			return
		case <-ticker.C:
			if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		case event := <-ch:
			if scope == "session" && event.SessionID != sessionID {
				continue
			}
			if err := conn.WriteJSON(event); err != nil {
				return
			}
		}
	}
}
