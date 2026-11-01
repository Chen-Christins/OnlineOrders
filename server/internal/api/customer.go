package api

import (
	"net/http"

	"onlineorders/server/internal/domain"
)

type guestLoginRequest struct {
	DeviceID string `json:"deviceId"`
}

type wechatLoginRequest struct {
	Code      string `json:"code"`
	Nickname  string `json:"nickname"`
	AvatarURL string `json:"avatarUrl"`
}

func (s *Server) issueCustomer(customer domain.Customer) (string, error) {
	return s.auth.IssueCustomer(customer)
}

func (s *Server) guestLogin(w http.ResponseWriter, r *http.Request) {
	var request guestLoginRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	customer, err := s.store.UpsertCustomerByDevice(r.Context(), request.DeviceID)
	if err != nil {
		writeError(w, err)
		return
	}
	token, err := s.issueCustomer(customer)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"token": token, "customer": customer})
}

func (s *Server) wechatLogin(w http.ResponseWriter, r *http.Request) {
	var request wechatLoginRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	if request.Code == "" {
		writeError(w, domain.BadRequest("缺少微信登录 code"))
		return
	}
	openid, err := s.wechat.Code2Session(r.Context(), request.Code)
	if err != nil {
		writeError(w, err)
		return
	}
	customer, err := s.store.UpsertCustomerByOpenID(r.Context(), openid, request.Nickname, request.AvatarURL)
	if err != nil {
		writeError(w, err)
		return
	}
	token, err := s.issueCustomer(customer)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"token": token, "customer": customer})
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	customer, err := s.store.GetCustomer(r.Context(), customerIDFrom(r.Context()))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, customer)
}

func (s *Server) myOrders(w http.ResponseWriter, r *http.Request) {
	orders, err := s.store.CustomerOrders(r.Context(), customerIDFrom(r.Context()))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, orders)
}

type profileRequest struct {
	Nickname  string `json:"nickname"`
	AvatarURL string `json:"avatarUrl"`
}

func (s *Server) updateProfile(w http.ResponseWriter, r *http.Request) {
	var request profileRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	customer, err := s.store.UpdateCustomerProfile(
		r.Context(), customerIDFrom(r.Context()), request.Nickname, request.AvatarURL,
	)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, customer)
}
