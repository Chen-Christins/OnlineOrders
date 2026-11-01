package api

import (
	"net/http"
	"strings"

	"onlineorders/server/internal/domain"
)

func (s *Server) adminDashboard(w http.ResponseWriter, r *http.Request) {
	data, err := s.store.Dashboard(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, data)
}

func (s *Server) adminTables(w http.ResponseWriter, r *http.Request) {
	tables, err := s.store.ListAdminTables(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, tables)
}

func (s *Server) adminCreateTable(w http.ResponseWriter, r *http.Request) {
	var input domain.TableInput
	if err := decodeJSON(w, r, &input); err != nil {
		writeError(w, err)
		return
	}
	if err := s.store.CreateTable(r.Context(), input); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusCreated, map[string]any{"ok": true})
}

func (s *Server) adminUpdateTable(w http.ResponseWriter, r *http.Request) {
	var input domain.TableInput
	if err := decodeJSON(w, r, &input); err != nil {
		writeError(w, err)
		return
	}
	if strings.TrimSpace(input.No) == "" {
		input.No = r.PathValue("no")
	}
	if err := s.store.UpdateTable(r.Context(), r.PathValue("no"), input); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminDeleteTable(w http.ResponseWriter, r *http.Request) {
	if err := s.store.DeleteTable(r.Context(), r.PathValue("no")); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminOpenTable(w http.ResponseWriter, r *http.Request) {
	detail, err := s.store.EnsureSession(r.Context(), r.PathValue("no"), "")
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, detail)
}

func (s *Server) adminOrders(w http.ResponseWriter, r *http.Request) {
	orders, err := s.store.ListAdminOrders(r.Context(), r.URL.Query().Get("status"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, orders)
}

func (s *Server) adminAcceptOrder(w http.ResponseWriter, r *http.Request) {
	order, err := s.store.AcceptOrder(r.Context(), r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, order)
}

func (s *Server) adminServeOrder(w http.ResponseWriter, r *http.Request) {
	order, err := s.store.ServeOrder(r.Context(), r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, order)
}

type rejectRequest struct {
	Reason string `json:"reason"`
}

func (s *Server) adminRejectOrder(w http.ResponseWriter, r *http.Request) {
	var request rejectRequest
	if err := decodeOptionalJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	if strings.TrimSpace(request.Reason) == "" {
		request.Reason = "商家拒单"
	}
	order, err := s.store.RejectOrder(r.Context(), r.PathValue("id"), request.Reason)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, order)
}

func (s *Server) adminSettleSession(w http.ResponseWriter, r *http.Request) {
	if err := s.store.SettleSessionCash(r.Context(), r.PathValue("id")); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminCloseSession(w http.ResponseWriter, r *http.Request) {
	if err := s.store.CloseSession(r.Context(), r.PathValue("id")); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminDishes(w http.ResponseWriter, r *http.Request) {
	dishes, err := s.store.ListDishes(r.Context(), false)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, dishes)
}

func (s *Server) adminCreateDish(w http.ResponseWriter, r *http.Request) {
	var dish domain.Dish
	if err := decodeJSON(w, r, &dish); err != nil {
		writeError(w, err)
		return
	}
	created, err := s.store.CreateDish(r.Context(), dish)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusCreated, created)
}

func (s *Server) adminUpdateDish(w http.ResponseWriter, r *http.Request) {
	var dish domain.Dish
	if err := decodeJSON(w, r, &dish); err != nil {
		writeError(w, err)
		return
	}
	updated, err := s.store.UpdateDish(r.Context(), r.PathValue("id"), dish)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, updated)
}

func (s *Server) adminDeleteDish(w http.ResponseWriter, r *http.Request) {
	if err := s.store.DeleteDish(r.Context(), r.PathValue("id")); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminToggleDishOnline(w http.ResponseWriter, r *http.Request) {
	if err := s.store.ToggleDishOnline(r.Context(), r.PathValue("id")); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminToggleDishSoldOut(w http.ResponseWriter, r *http.Request) {
	if err := s.store.ToggleDishSoldOut(r.Context(), r.PathValue("id")); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminCategories(w http.ResponseWriter, r *http.Request) {
	categories, err := s.store.ListCategories(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, categories)
}

type categoryRequest struct {
	Name string `json:"name"`
	Icon string `json:"icon"`
	Sort int    `json:"sort"`
}

func (s *Server) adminCreateCategory(w http.ResponseWriter, r *http.Request) {
	var request categoryRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	category, err := s.store.CreateCategory(r.Context(), request.Name, request.Icon)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusCreated, category)
}

func (s *Server) adminUpdateCategory(w http.ResponseWriter, r *http.Request) {
	var request categoryRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, err)
		return
	}
	if err := s.store.UpdateCategory(r.Context(), r.PathValue("id"), request.Name, request.Icon, request.Sort); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminDeleteCategory(w http.ResponseWriter, r *http.Request) {
	if err := s.store.DeleteCategory(r.Context(), r.PathValue("id")); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminServiceCalls(w http.ResponseWriter, r *http.Request) {
	calls, err := s.store.ListServiceCalls(r.Context(), r.URL.Query().Get("status"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, calls)
}

func (s *Server) adminServiceCallDone(w http.ResponseWriter, r *http.Request) {
	if err := s.store.MarkServiceCallDone(r.Context(), r.PathValue("id")); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) adminSettings(w http.ResponseWriter, r *http.Request) {
	cfg, err := s.store.StoreConfig(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, cfg)
}

func (s *Server) adminUpdateSettings(w http.ResponseWriter, r *http.Request) {
	var cfg domain.StoreConfig
	if err := decodeJSON(w, r, &cfg); err != nil {
		writeError(w, err)
		return
	}
	if err := s.store.UpdateSettings(r.Context(), cfg); err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}
