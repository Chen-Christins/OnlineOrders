package store

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"

	"onlineorders/server/internal/domain"
)

func (s *Store) UpsertCustomerByOpenID(ctx context.Context, openid, nickname, avatarURL string) (domain.Customer, error) {
	openid = strings.TrimSpace(openid)
	if openid == "" {
		return domain.Customer{}, domain.BadRequest("缺少 openid")
	}
	var customer domain.Customer
	err := s.DB.QueryRow(ctx, `
		INSERT INTO customers(id, openid, nickname, avatar_url, last_login_at)
		VALUES ($1, $2, $3, $4, now())
		ON CONFLICT (openid) DO UPDATE SET
			nickname = CASE WHEN EXCLUDED.nickname <> '' THEN EXCLUDED.nickname ELSE customers.nickname END,
			avatar_url = CASE WHEN EXCLUDED.avatar_url <> '' THEN EXCLUDED.avatar_url ELSE customers.avatar_url END,
			last_login_at = now()
		RETURNING id, COALESCE(openid, ''), COALESCE(device_id, ''), nickname, avatar_url, created_at
	`, newID("cus"), openid, strings.TrimSpace(nickname), strings.TrimSpace(avatarURL)).
		Scan(&customer.ID, &customer.OpenID, &customer.DeviceID, &customer.Nickname, &customer.AvatarURL, &customer.CreatedAt)
	if err != nil {
		return domain.Customer{}, fmt.Errorf("upsert customer by openid: %w", err)
	}
	return customer, nil
}

func (s *Store) UpsertCustomerByDevice(ctx context.Context, deviceID string) (domain.Customer, error) {
	deviceID = strings.TrimSpace(deviceID)
	if deviceID == "" {
		return domain.Customer{}, domain.BadRequest("缺少 deviceId")
	}
	if len(deviceID) > 128 {
		return domain.Customer{}, domain.BadRequest("deviceId 过长")
	}
	var customer domain.Customer
	err := s.DB.QueryRow(ctx, `
		INSERT INTO customers(id, device_id, last_login_at)
		VALUES ($1, $2, now())
		ON CONFLICT (device_id) DO UPDATE SET last_login_at = now()
		RETURNING id, COALESCE(openid, ''), COALESCE(device_id, ''), nickname, avatar_url, created_at
	`, newID("cus"), deviceID).
		Scan(&customer.ID, &customer.OpenID, &customer.DeviceID, &customer.Nickname, &customer.AvatarURL, &customer.CreatedAt)
	if err != nil {
		return domain.Customer{}, fmt.Errorf("upsert customer by device: %w", err)
	}
	return customer, nil
}

func (s *Store) GetCustomer(ctx context.Context, id string) (domain.Customer, error) {
	var customer domain.Customer
	err := s.DB.QueryRow(ctx, `
		SELECT id, COALESCE(openid, ''), COALESCE(device_id, ''), nickname, avatar_url, created_at
		FROM customers WHERE id = $1
	`, id).Scan(&customer.ID, &customer.OpenID, &customer.DeviceID, &customer.Nickname, &customer.AvatarURL, &customer.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return customer, domain.NotFound("顾客不存在")
		}
		return customer, fmt.Errorf("load customer: %w", err)
	}
	return customer, nil
}

func (s *Store) UpdateCustomerProfile(ctx context.Context, id, nickname, avatarURL string) (domain.Customer, error) {
	nickname = strings.TrimSpace(nickname)
	avatarURL = strings.TrimSpace(avatarURL)
	if len([]rune(nickname)) > 30 {
		return domain.Customer{}, domain.BadRequest("昵称最多 30 个字符")
	}
	if len(avatarURL) > 2_000_000 {
		return domain.Customer{}, domain.BadRequest("头像文件过大")
	}
	var customer domain.Customer
	err := s.DB.QueryRow(ctx, `
		UPDATE customers SET nickname = $1, avatar_url = $2, last_login_at = now()
		WHERE id = $3
		RETURNING id, COALESCE(openid, ''), COALESCE(device_id, ''), nickname, avatar_url, created_at
	`, nickname, avatarURL, id).
		Scan(&customer.ID, &customer.OpenID, &customer.DeviceID, &customer.Nickname, &customer.AvatarURL, &customer.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return customer, domain.NotFound("顾客不存在")
		}
		return customer, fmt.Errorf("update customer profile: %w", err)
	}
	return customer, nil
}

func (s *Store) CustomerOrders(ctx context.Context, customerID string) ([]domain.Order, error) {
	if customerID == "" {
		return nil, domain.BadRequest("缺少顾客身份")
	}
	return s.queryOrders(ctx, s.DB, `SELECT `+orderColumns+` FROM orders WHERE customer_id = $1 ORDER BY created_at DESC`, customerID)
}
