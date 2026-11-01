package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"onlineorders/server/internal/auth"
	"onlineorders/server/internal/domain"
	"onlineorders/server/internal/events"
	"onlineorders/server/internal/store"
	"onlineorders/server/internal/wechat"
)

type Server struct {
	store       *store.Store
	auth        *auth.Manager
	hub         *events.Hub
	wechat      *wechat.Client
	corsOrigins map[string]bool
}

type contextKey string

const claimsKey contextKey = "staff_claims"

func New(storeInstance *store.Store, authManager *auth.Manager, hub *events.Hub, wechatClient *wechat.Client, corsOrigins []string) *Server {
	origins := make(map[string]bool, len(corsOrigins))
	for _, origin := range corsOrigins {
		origins[origin] = true
	}
	return &Server{store: storeInstance, auth: authManager, hub: hub, wechat: wechatClient, corsOrigins: origins}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/v1/health", s.health)
	mux.HandleFunc("GET /api/v1/store", s.publicStore)
	mux.HandleFunc("GET /api/v1/menu", s.publicMenu)
	mux.HandleFunc("GET /api/v1/tables", s.publicTables)
	mux.HandleFunc("POST /api/v1/sessions", s.createSession)
	mux.HandleFunc("GET /api/v1/sessions/active", s.getActiveSession)
	mux.HandleFunc("GET /api/v1/sessions/{id}", s.getSession)
	mux.Handle("POST /api/v1/sessions/{id}/orders", s.optionalCustomer(http.HandlerFunc(s.createOrder)))
	mux.HandleFunc("POST /api/v1/sessions/{id}/pay", s.paySession)
	mux.HandleFunc("GET /api/v1/orders/{id}", s.getOrder)
	mux.HandleFunc("POST /api/v1/orders/{id}/pay", s.payOrder)
	mux.HandleFunc("POST /api/v1/orders/{id}/cancel", s.cancelOrder)
	mux.HandleFunc("POST /api/v1/service-calls", s.createServiceCall)
	mux.HandleFunc("GET /api/v1/events", s.publicEvents)
	mux.HandleFunc("POST /api/v1/auth/login", s.login)
	mux.HandleFunc("POST /api/v1/auth/guest", s.guestLogin)
	mux.HandleFunc("POST /api/v1/auth/wechat", s.wechatLogin)
	mux.Handle("GET /api/v1/me", s.requireCustomer(http.HandlerFunc(s.me)))
	mux.Handle("GET /api/v1/me/orders", s.requireCustomer(http.HandlerFunc(s.myOrders)))
	mux.Handle("PUT /api/v1/me/profile", s.requireCustomer(http.HandlerFunc(s.updateProfile)))
	mux.HandleFunc("GET /api/v1/ws", s.websocket)

	admin := http.NewServeMux()
	admin.HandleFunc("GET /api/v1/admin/dashboard", s.adminDashboard)
	admin.HandleFunc("GET /api/v1/admin/tables", s.adminTables)
	admin.HandleFunc("POST /api/v1/admin/tables", s.adminCreateTable)
	admin.HandleFunc("PUT /api/v1/admin/tables/{no}", s.adminUpdateTable)
	admin.HandleFunc("PATCH /api/v1/admin/tables/{no}", s.adminUpdateTable)
	admin.HandleFunc("DELETE /api/v1/admin/tables/{no}", s.adminDeleteTable)
	admin.HandleFunc("POST /api/v1/admin/tables/{no}/open", s.adminOpenTable)
	admin.HandleFunc("GET /api/v1/admin/orders", s.adminOrders)
	admin.HandleFunc("POST /api/v1/admin/orders/{id}/accept", s.adminAcceptOrder)
	admin.HandleFunc("POST /api/v1/admin/orders/{id}/serve", s.adminServeOrder)
	admin.HandleFunc("POST /api/v1/admin/orders/{id}/reject", s.adminRejectOrder)
	admin.HandleFunc("POST /api/v1/admin/sessions/{id}/settle", s.adminSettleSession)
	admin.HandleFunc("POST /api/v1/admin/sessions/{id}/close", s.adminCloseSession)
	admin.HandleFunc("GET /api/v1/admin/dishes", s.adminDishes)
	admin.HandleFunc("POST /api/v1/admin/dishes", s.adminCreateDish)
	admin.HandleFunc("PUT /api/v1/admin/dishes/{id}", s.adminUpdateDish)
	admin.HandleFunc("DELETE /api/v1/admin/dishes/{id}", s.adminDeleteDish)
	admin.HandleFunc("POST /api/v1/admin/dishes/{id}/toggle-online", s.adminToggleDishOnline)
	admin.HandleFunc("POST /api/v1/admin/dishes/{id}/toggle-soldout", s.adminToggleDishSoldOut)
	admin.HandleFunc("GET /api/v1/admin/categories", s.adminCategories)
	admin.HandleFunc("POST /api/v1/admin/categories", s.adminCreateCategory)
	admin.HandleFunc("PUT /api/v1/admin/categories/{id}", s.adminUpdateCategory)
	admin.HandleFunc("DELETE /api/v1/admin/categories/{id}", s.adminDeleteCategory)
	admin.HandleFunc("GET /api/v1/admin/service-calls", s.adminServiceCalls)
	admin.HandleFunc("POST /api/v1/admin/service-calls/{id}/done", s.adminServiceCallDone)
	admin.HandleFunc("GET /api/v1/admin/settings", s.adminSettings)
	admin.HandleFunc("PUT /api/v1/admin/settings", s.adminUpdateSettings)
	admin.HandleFunc("GET /api/v1/admin/events", s.adminEvents)
	mux.Handle("/api/v1/admin/", s.requireAuth(admin))

	return s.recoverer(s.logger(s.cors(mux)))
}

func (s *Server) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"status": "ok", "time": time.Now().UTC()})
}

func (s *Server) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && (s.corsOrigins[origin] || s.corsOrigins["*"]) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Max-Age", "86400")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) logger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		slog.Info("http request",
			"method", r.Method,
			"path", r.URL.Path,
			"duration", time.Since(start).String(),
		)
	})
}

func (s *Server) recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recovered := recover(); recovered != nil {
				slog.Error("panic", "error", recovered, "path", r.URL.Path)
				writeError(w, domain.NewError(500, "internal_error", "服务器内部错误"))
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := r.Header.Get("Authorization")
		if !strings.HasPrefix(header, "Bearer ") {
			writeError(w, domain.NewError(401, "unauthorized", "请先登录"))
			return
		}
		claims, err := s.auth.Parse(strings.TrimSpace(strings.TrimPrefix(header, "Bearer ")))
		if err != nil {
			writeError(w, domain.NewError(401, "unauthorized", "登录已过期，请重新登录"))
			return
		}
		if claims.Role == "customer" || claims.Role == "" {
			writeError(w, domain.NewError(403, "forbidden", "没有商家权限"))
			return
		}
		ctx := context.WithValue(r.Context(), claimsKey, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func claimsFrom(ctx context.Context) *auth.Claims {
	claims, _ := ctx.Value(claimsKey).(*auth.Claims)
	return claims
}

func (s *Server) optionalCustomer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := r.Header.Get("Authorization")
		if strings.HasPrefix(header, "Bearer ") {
			if claims, err := s.auth.Parse(strings.TrimSpace(strings.TrimPrefix(header, "Bearer "))); err == nil && claims.Role == "customer" {
				ctx := context.WithValue(r.Context(), claimsKey, claims)
				r = r.WithContext(ctx)
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireCustomer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := r.Header.Get("Authorization")
		if !strings.HasPrefix(header, "Bearer ") {
			writeError(w, domain.NewError(401, "unauthorized", "请先登录"))
			return
		}
		claims, err := s.auth.Parse(strings.TrimSpace(strings.TrimPrefix(header, "Bearer ")))
		if err != nil || claims.Role != "customer" {
			writeError(w, domain.NewError(401, "unauthorized", "登录已过期，请重新登录"))
			return
		}
		ctx := context.WithValue(r.Context(), claimsKey, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func customerIDFrom(ctx context.Context) string {
	if claims := claimsFrom(ctx); claims != nil && claims.Role == "customer" {
		return claims.CustomerID
	}
	return ""
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(payload); err != nil {
		slog.Error("write json", "error", err)
	}
}

func writeData(w http.ResponseWriter, status int, data any) {
	writeJSON(w, status, map[string]any{"data": data})
}

func writeError(w http.ResponseWriter, err error) {
	appErr := domain.AsError(err)
	if appErr == nil {
		appErr = domain.NewError(500, "internal_error", "服务器内部错误")
	}
	if appErr.Status >= 500 {
		slog.Error("api error", "code", appErr.Code, "error", appErr.Message)
	}
	writeJSON(w, appErr.Status, map[string]any{
		"error": map[string]string{"code": appErr.Code, "message": appErr.Message},
	})
}

func decodeOptionalJSON(w http.ResponseWriter, r *http.Request, target any) error {
	if r.Body == nil || r.ContentLength == 0 {
		return nil
	}
	return decodeJSON(w, r, target)
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 8<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		if errors.Is(err, io.EOF) {
			return domain.BadRequest("请求体不能为空")
		}
		return domain.BadRequest("请求参数格式错误: " + err.Error())
	}
	return nil
}
