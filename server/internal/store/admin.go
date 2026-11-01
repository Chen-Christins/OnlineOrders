package store

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"

	"onlineorders/server/internal/domain"
)

func (s *Store) Dashboard(ctx context.Context) (domain.Dashboard, error) {
	var result domain.Dashboard
	if err := s.DB.QueryRow(ctx, `
		SELECT COALESCE(SUM(item_total_cents), 0)
		FROM orders
		WHERE pay_status = 'paid' AND paid_at >= date_trunc('day', now())
	`).Scan(&result.RevenueCents); err != nil {
		return result, fmt.Errorf("dashboard revenue: %w", err)
	}
	if err := s.DB.QueryRow(ctx, `
		SELECT COUNT(*) FROM orders
		WHERE created_at >= date_trunc('day', now()) AND status <> 'cancelled'
	`).Scan(&result.TodayOrders); err != nil {
		return result, fmt.Errorf("dashboard today orders: %w", err)
	}
	if err := s.DB.QueryRow(ctx, `SELECT COUNT(*) FROM orders WHERE status = 'pending_accept'`).Scan(&result.PendingAccept); err != nil {
		return result, fmt.Errorf("dashboard pending accept: %w", err)
	}
	if err := s.DB.QueryRow(ctx, `SELECT COUNT(*) FROM orders WHERE status = 'cooking'`).Scan(&result.Cooking); err != nil {
		return result, fmt.Errorf("dashboard cooking: %w", err)
	}
	if err := s.DB.QueryRow(ctx, `SELECT COUNT(*) FROM table_sessions WHERE status <> 'closed'`).Scan(&result.ActiveTables); err != nil {
		return result, fmt.Errorf("dashboard active tables: %w", err)
	}
	if err := s.DB.QueryRow(ctx, `SELECT COUNT(*) FROM table_sessions WHERE status = 'settling'`).Scan(&result.SettlingTables); err != nil {
		return result, fmt.Errorf("dashboard settling tables: %w", err)
	}
	if err := s.DB.QueryRow(ctx, `
		SELECT COALESCE(SUM(o.item_total_cents), 0)
		FROM orders o
		JOIN table_sessions s ON s.id = o.session_id
		WHERE s.status <> 'closed' AND o.status <> 'cancelled' AND o.pay_status <> 'paid'
	`).Scan(&result.UnpaidCents); err != nil {
		return result, fmt.Errorf("dashboard unpaid: %w", err)
	}
	if err := s.DB.QueryRow(ctx, `SELECT COUNT(*) FROM service_calls WHERE status = 'pending'`).Scan(&result.PendingCalls); err != nil {
		return result, fmt.Errorf("dashboard pending calls: %w", err)
	}
	return result, nil
}

func (s *Store) ListAdminTables(ctx context.Context) ([]domain.AdminTable, error) {
	tables, err := s.ListTables(ctx)
	if err != nil {
		return nil, err
	}
	result := make([]domain.AdminTable, 0, len(tables))
	for _, table := range tables {
		item := domain.AdminTable{No: table.No, Seats: table.Seats, Zone: table.Zone}
		session, err := scanSession(s.DB.QueryRow(ctx, `
			SELECT `+sessionColumns+` FROM table_sessions
			WHERE table_no = $1 AND status <> 'closed' LIMIT 1
		`, table.No))
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("load table session: %w", err)
		}
		if err == nil {
			item.Session = &session
			orders, err := s.loadOrders(ctx, s.DB, `WHERE session_id = $1`, session.ID)
			if err != nil {
				return nil, err
			}
			bill := calcBill(orders)
			item.Bill = &bill
		}
		result = append(result, item)
	}
	return result, nil
}

func (s *Store) ListAdminOrders(ctx context.Context, status string) ([]domain.Order, error) {
	query := `SELECT ` + orderColumns + ` FROM orders`
	args := []any{}
	status = strings.TrimSpace(status)
	if status != "" && status != "all" {
		query += ` WHERE status = $1`
		args = append(args, status)
	}
	if status == domain.OrderPendingAccept || status == domain.OrderCooking {
		query += ` ORDER BY created_at ASC`
	} else {
		query += ` ORDER BY created_at DESC`
	}
	return s.queryOrders(ctx, s.DB, query, args...)
}

func (s *Store) UpdateSettings(ctx context.Context, cfg domain.StoreConfig) error {
	cfg.Name = strings.TrimSpace(cfg.Name)
	if cfg.Name == "" {
		return domain.BadRequest("店铺名称不能为空")
	}
	switch cfg.PayTiming {
	case "prepay", "postpay", "both":
	default:
		return domain.BadRequest("付款时机必须是 prepay、postpay 或 both")
	}
	_, err := s.DB.Exec(ctx, `
		UPDATE store_settings SET
			name = $1, slogan = $2, notice = $3, business_hours = $4,
			phone = $5, address = $6, pay_timing = $7,
			service_call_enabled = $8, updated_at = now()
		WHERE id = 1
	`, cfg.Name, strings.TrimSpace(cfg.Slogan), strings.TrimSpace(cfg.Notice),
		strings.TrimSpace(cfg.BusinessHours), strings.TrimSpace(cfg.Phone),
		strings.TrimSpace(cfg.Address), cfg.PayTiming, cfg.ServiceCallEnabled)
	if err != nil {
		return fmt.Errorf("update store settings: %w", err)
	}
	return nil
}
