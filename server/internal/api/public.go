package api

import (
	"net/http"
	"strings"

	"golang.org/x/crypto/bcrypt"

	"onlineorders/server/internal/domain"
	"onlineorders/server/internal/payment"
)

func (s *Server) publicStore(w http.ResponseWriter, r *http.Request) {
	cfg, err := s.store.StoreConfig(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, cfg)
}

func (s *Server) publicMenu(w http.ResponseWriter, r *http.Request) {
	cfg, err := s.store.StoreConfig(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	categories, err := s.store.ListCategories(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	dishes, err := s.store.ListDishes(r.Context(), true)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{
		"store":      cfg,
		"categories": categories,
		"dishes":     dishes,
	})
}

func (s *Server) publicTables(w http.ResponseWriter, r *http.Request) {
	tables, err := s.store.ListTables(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, tables)
}

type createSessionRequest struct {
	TableNo   string `json:"tableNo"`
	PayTiming string `json:"payTiming"`
}

func (s *Server) createSession(w http.ResponseWriter, r *http.Request) {
	var request createSessionRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	detail, err := s.store.EnsureSession(r.Context(), request.TableNo, request.PayTiming)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, detail)
}

func (s *Server) getActiveSession(w http.ResponseWriter, r *http.Request) {
	detail, err := s.store.GetActiveSessionByTable(r.Context(), r.URL.Query().Get("tableNo"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, detail)
}

func (s *Server) getSession(w http.ResponseWriter, r *http.Request) {
	detail, err := s.store.GetSessionDetail(r.Context(), r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, detail)
}

func (s *Server) createOrder(w http.ResponseWriter, r *http.Request) {
	var input domain.CreateOrderInput
	if err := decodeJSON(w, r, &input); err != nil {
		writeError(w, err)
		return
	}
	order, err := s.store.CreateOrder(r.Context(), r.PathValue("id"), input, customerIDFrom(r.Context()))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusCreated, order)
}

func (s *Server) getOrder(w http.ResponseWriter, r *http.Request) {
	order, err := s.store.GetOrder(r.Context(), r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, order)
}

func (s *Server) cancelOrder(w http.ResponseWriter, r *http.Request) {
	order, err := s.store.CancelOrderByCustomer(r.Context(), r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, order)
}

type payRequest struct {
	Method  string `json:"method"`
	Outcome string `json:"outcome"`
}

func normalizePay(request payRequest) (string, string) {
	method := strings.TrimSpace(request.Method)
	if method == "" {
		method = payment.MethodWechat
	}
	outcome := strings.TrimSpace(request.Outcome)
	if outcome == "" {
		outcome = payment.OutcomeSuccess
	}
	return method, outcome
}

func (s *Server) payOrder(w http.ResponseWriter, r *http.Request) {
	var request payRequest
	if err := decodeOptionalJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	method, outcome := normalizePay(request)
	order, result, err := s.store.PayOrder(r.Context(), r.PathValue("id"), method, outcome)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{
		"order":   order,
		"payment": result,
	})
}

func (s *Server) paySession(w http.ResponseWriter, r *http.Request) {
	var request payRequest
	if err := decodeOptionalJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	method, outcome := normalizePay(request)
	result, err := s.store.PaySession(r.Context(), r.PathValue("id"), method, outcome)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{
		"sessionId": r.PathValue("id"),
		"payment":   result,
	})
}

type serviceCallRequest struct {
	SessionID string `json:"sessionId"`
	Type      string `json:"type"`
	Note      string `json:"note"`
}

func (s *Server) createServiceCall(w http.ResponseWriter, r *http.Request) {
	var request serviceCallRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	call, err := s.store.CreateServiceCall(r.Context(), request.SessionID, request.Type, request.Note)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusCreated, call)
}

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var request loginRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	user, err := s.store.GetStaffByUsername(r.Context(), strings.TrimSpace(request.Username))
	if err != nil {
		writeError(w, domain.NewError(401, "invalid_credentials", "用户名或密码错误"))
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(request.Password)); err != nil {
		writeError(w, domain.NewError(401, "invalid_credentials", "用户名或密码错误"))
		return
	}
	token, err := s.auth.Issue(user)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  user,
	})
}
