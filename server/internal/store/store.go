package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"onlineorders/server/internal/domain"
	"onlineorders/server/internal/events"
	"onlineorders/server/internal/payment"
)

const (
	dishColumns    = `id, category_id, name, description, price_cents, image_url, emoji, color, tags, spec_groups, status, sold_out, sort`
	sessionColumns = `id, table_no, status, pay_timing, pay_method, opened_at, settled_at, closed_at`
	orderColumns   = `id, order_no, session_id, table_no, round, item_total_cents, note, status, pay_status, pay_timing, pay_method, created_at, paid_at, cooking_at, served_at, cancelled_at, cancel_reason`
)

type Store struct {
	DB      *pgxpool.Pool
	Events  *events.Hub
	Payment payment.Provider
}

func New(db *pgxpool.Pool, hub *events.Hub, provider payment.Provider) *Store {
	return &Store{DB: db, Events: hub, Payment: provider}
}

func newID(prefix string) string {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		panic(err)
	}
	return prefix + "_" + hex.EncodeToString(buf)
}

func (s *Store) publish(event events.Event) {
	if s.Events != nil {
		s.Events.Publish(event)
	}
}

func (s *Store) StoreConfig(ctx context.Context) (domain.StoreConfig, error) {
	var cfg domain.StoreConfig
	err := s.DB.QueryRow(ctx, `
		SELECT name, slogan, notice, business_hours, phone, address, pay_timing, service_call_enabled
		FROM store_settings WHERE id = 1
	`).Scan(
		&cfg.Name, &cfg.Slogan, &cfg.Notice, &cfg.BusinessHours,
		&cfg.Phone, &cfg.Address, &cfg.PayTiming, &cfg.ServiceCallEnabled,
	)
	if err != nil {
		return cfg, fmt.Errorf("load store settings: %w", err)
	}
	return cfg, nil
}

func (s *Store) ListCategories(ctx context.Context) ([]domain.Category, error) {
	rows, err := s.DB.Query(ctx, `SELECT id, name, icon, sort FROM categories ORDER BY sort, name`)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	defer rows.Close()

	categories := make([]domain.Category, 0)
	for rows.Next() {
		var item domain.Category
		if err := rows.Scan(&item.ID, &item.Name, &item.Icon, &item.Sort); err != nil {
			return nil, fmt.Errorf("scan category: %w", err)
		}
		categories = append(categories, item)
	}
	return categories, rows.Err()
}

func (s *Store) CreateCategory(ctx context.Context, name, icon string) (domain.Category, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return domain.Category{}, domain.BadRequest("分类名称不能为空")
	}
	if icon == "" {
		icon = "🍽️"
	}
	var sort int
	if err := s.DB.QueryRow(ctx, `SELECT COALESCE(MAX(sort), 0) + 1 FROM categories`).Scan(&sort); err != nil {
		return domain.Category{}, fmt.Errorf("next category sort: %w", err)
	}
	item := domain.Category{ID: newID("c"), Name: name, Icon: icon, Sort: sort}
	if _, err := s.DB.Exec(ctx, `INSERT INTO categories(id, name, icon, sort) VALUES ($1, $2, $3, $4)`,
		item.ID, item.Name, item.Icon, item.Sort); err != nil {
		return domain.Category{}, fmt.Errorf("insert category: %w", err)
	}
	return item, nil
}

func (s *Store) UpdateCategory(ctx context.Context, id, name, icon string, sort int) error {
	name = strings.TrimSpace(name)
	if name == "" {
		return domain.BadRequest("分类名称不能为空")
	}
	if icon == "" {
		icon = "🍽️"
	}
	tag, err := s.DB.Exec(ctx, `UPDATE categories SET name = $1, icon = $2, sort = $3 WHERE id = $4`,
		name, icon, sort, id)
	if err != nil {
		return fmt.Errorf("update category: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.NotFound("分类不存在")
	}
	return nil
}

func (s *Store) DeleteCategory(ctx context.Context, id string) error {
	var count int
	if err := s.DB.QueryRow(ctx, `SELECT COUNT(*) FROM dishes WHERE category_id = $1`, id).Scan(&count); err != nil {
		return fmt.Errorf("count category dishes: %w", err)
	}
	if count > 0 {
		return domain.Conflict("该分类下还有菜品，不能删除")
	}
	tag, err := s.DB.Exec(ctx, `DELETE FROM categories WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete category: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.NotFound("分类不存在")
	}
	return nil
}

func (s *Store) ListDishes(ctx context.Context, publicOnly bool) ([]domain.Dish, error) {
	query := `SELECT ` + dishColumns + ` FROM dishes`
	if publicOnly {
		query += ` WHERE status = 'on'`
	}
	query += ` ORDER BY category_id, sort, name`

	rows, err := s.DB.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list dishes: %w", err)
	}
	defer rows.Close()

	dishes := make([]domain.Dish, 0)
	for rows.Next() {
		item, err := scanDish(rows)
		if err != nil {
			return nil, err
		}
		dishes = append(dishes, item)
	}
	return dishes, rows.Err()
}

func (s *Store) GetDish(ctx context.Context, id string) (domain.Dish, error) {
	row := s.DB.QueryRow(ctx, `SELECT `+dishColumns+` FROM dishes WHERE id = $1`, id)
	item, err := scanDish(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Dish{}, domain.NotFound("菜品不存在")
		}
		return domain.Dish{}, err
	}
	return item, nil
}

func (s *Store) CreateDish(ctx context.Context, dish domain.Dish) (domain.Dish, error) {
	if strings.TrimSpace(dish.Name) == "" {
		return domain.Dish{}, domain.BadRequest("菜品名称不能为空")
	}
	if dish.PriceCents < 0 {
		return domain.Dish{}, domain.BadRequest("菜品价格不能为负数")
	}
	if err := s.ensureCategory(ctx, dish.CategoryID); err != nil {
		return domain.Dish{}, err
	}
	if dish.ID == "" {
		dish.ID = newID("d")
	}
	if dish.Status == "" {
		dish.Status = "on"
	}
	if dish.Emoji == "" {
		dish.Emoji = "🍽️"
	}
	if dish.Color == "" {
		dish.Color = "#FDE7E1"
	}
	if dish.Sort == 0 {
		_ = s.DB.QueryRow(ctx, `SELECT COALESCE(MAX(sort), 0) + 1 FROM dishes WHERE category_id = $1`, dish.CategoryID).Scan(&dish.Sort)
	}
	tags := marshalJSON(dish.Tags)
	specs := marshalJSON(dish.SpecGroups)

	_, err := s.DB.Exec(ctx, `
		INSERT INTO dishes(id, category_id, name, description, price_cents, image_url, emoji, color, tags, spec_groups, status, sold_out, sort)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13)
	`, dish.ID, dish.CategoryID, dish.Name, dish.Description, dish.PriceCents, dish.ImageURL,
		dish.Emoji, dish.Color, string(tags), string(specs), dish.Status, dish.SoldOut, dish.Sort)
	if err != nil {
		return domain.Dish{}, fmt.Errorf("insert dish: %w", err)
	}
	return s.GetDish(ctx, dish.ID)
}

func (s *Store) UpdateDish(ctx context.Context, id string, dish domain.Dish) (domain.Dish, error) {
	if strings.TrimSpace(dish.Name) == "" {
		return domain.Dish{}, domain.BadRequest("菜品名称不能为空")
	}
	if dish.PriceCents < 0 {
		return domain.Dish{}, domain.BadRequest("菜品价格不能为负数")
	}
	if err := s.ensureCategory(ctx, dish.CategoryID); err != nil {
		return domain.Dish{}, err
	}
	if dish.Status == "" {
		dish.Status = "on"
	}
	if dish.Emoji == "" {
		dish.Emoji = "🍽️"
	}
	if dish.Color == "" {
		dish.Color = "#FDE7E1"
	}
	if dish.Sort == 0 {
		_ = s.DB.QueryRow(ctx, `SELECT sort FROM dishes WHERE id = $1`, id).Scan(&dish.Sort)
	}
	tags := marshalJSON(dish.Tags)
	specs := marshalJSON(dish.SpecGroups)
	tag, err := s.DB.Exec(ctx, `
		UPDATE dishes SET
			category_id = $1, name = $2, description = $3, price_cents = $4,
			image_url = $5, emoji = $6, color = $7, tags = $8::jsonb, spec_groups = $9::jsonb,
			status = $10, sold_out = $11, sort = $12, updated_at = now()
		WHERE id = $13
	`, dish.CategoryID, dish.Name, dish.Description, dish.PriceCents, dish.ImageURL,
		dish.Emoji, dish.Color, string(tags), string(specs), dish.Status, dish.SoldOut, dish.Sort, id)
	if err != nil {
		return domain.Dish{}, fmt.Errorf("update dish: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.Dish{}, domain.NotFound("菜品不存在")
	}
	return s.GetDish(ctx, id)
}

func (s *Store) DeleteDish(ctx context.Context, id string) error {
	tag, err := s.DB.Exec(ctx, `DELETE FROM dishes WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete dish: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.NotFound("菜品不存在")
	}
	return nil
}

func (s *Store) ToggleDishOnline(ctx context.Context, id string) error {
	tag, err := s.DB.Exec(ctx, `UPDATE dishes SET status = CASE WHEN status = 'on' THEN 'off' ELSE 'on' END, updated_at = now() WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("toggle dish: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.NotFound("菜品不存在")
	}
	return nil
}

func (s *Store) ToggleDishSoldOut(ctx context.Context, id string) error {
	tag, err := s.DB.Exec(ctx, `UPDATE dishes SET sold_out = NOT sold_out, updated_at = now() WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("toggle dish sold out: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.NotFound("菜品不存在")
	}
	return nil
}

func (s *Store) ensureCategory(ctx context.Context, id string) error {
	var exists bool
	if err := s.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM categories WHERE id = $1)`, id).Scan(&exists); err != nil {
		return fmt.Errorf("check category: %w", err)
	}
	if !exists {
		return domain.BadRequest("分类不存在")
	}
	return nil
}

func (s *Store) ListTables(ctx context.Context) ([]domain.TableInfo, error) {
	rows, err := s.DB.Query(ctx, `
		SELECT t.no, t.seats, t.zone,
		       EXISTS(SELECT 1 FROM table_sessions s WHERE s.table_no = t.no AND s.status <> 'closed') AS active
		FROM dining_tables t
		ORDER BY t.no
	`)
	if err != nil {
		return nil, fmt.Errorf("list tables: %w", err)
	}
	defer rows.Close()

	tables := make([]domain.TableInfo, 0)
	for rows.Next() {
		var item domain.TableInfo
		if err := rows.Scan(&item.No, &item.Seats, &item.Zone, &item.Active); err != nil {
			return nil, fmt.Errorf("scan table: %w", err)
		}
		tables = append(tables, item)
	}
	return tables, rows.Err()
}

func (s *Store) CreateTable(ctx context.Context, input domain.TableInput) error {
	no := strings.ToUpper(strings.TrimSpace(input.No))
	if no == "" {
		return domain.BadRequest("桌号不能为空")
	}
	if input.Seats <= 0 {
		input.Seats = 4
	}
	if input.Zone == "" {
		input.Zone = "大厅"
	}
	_, err := s.DB.Exec(ctx, `INSERT INTO dining_tables(no, seats, zone) VALUES ($1, $2, $3)`, no, input.Seats, input.Zone)
	if err != nil {
		if isUniqueViolation(err) {
			return domain.Conflict("桌号已存在")
		}
		return fmt.Errorf("insert table: %w", err)
	}
	return nil
}

func (s *Store) UpdateTable(ctx context.Context, originalNo string, input domain.TableInput) error {
	originalNo = strings.ToUpper(strings.TrimSpace(originalNo))
	nextNo := strings.ToUpper(strings.TrimSpace(input.No))
	if nextNo == "" {
		return domain.BadRequest("桌号不能为空")
	}
	if input.Seats <= 0 {
		input.Seats = 4
	}
	if input.Zone == "" {
		input.Zone = "大厅"
	}

	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin update table: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM dining_tables WHERE no = $1)`, originalNo).Scan(&exists); err != nil {
		return fmt.Errorf("check table: %w", err)
	}
	if !exists {
		return domain.NotFound("桌台不存在")
	}

	if nextNo != originalNo {
		var active bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM table_sessions WHERE table_no = $1 AND status <> 'closed')`, originalNo).Scan(&active); err != nil {
			return fmt.Errorf("check active table session: %w", err)
		}
		if active {
			return domain.Conflict("该桌台正在使用，请先清台再修改桌号")
		}
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM dining_tables WHERE no = $1)`, nextNo).Scan(&exists); err != nil {
			return fmt.Errorf("check next table no: %w", err)
		}
		if exists {
			return domain.Conflict("桌号已存在")
		}
		if _, err := tx.Exec(ctx, `UPDATE dining_tables SET no = $1, seats = $2, zone = $3 WHERE no = $4`, nextNo, input.Seats, input.Zone, originalNo); err != nil {
			return fmt.Errorf("rename table: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE table_sessions SET table_no = $1 WHERE table_no = $2`, nextNo, originalNo); err != nil {
			return fmt.Errorf("rename table sessions: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE orders SET table_no = $1 WHERE table_no = $2`, nextNo, originalNo); err != nil {
			return fmt.Errorf("rename table orders: %w", err)
		}
		if _, err := tx.Exec(ctx, `UPDATE service_calls SET table_no = $1 WHERE table_no = $2`, nextNo, originalNo); err != nil {
			return fmt.Errorf("rename table calls: %w", err)
		}
	} else {
		if _, err := tx.Exec(ctx, `UPDATE dining_tables SET seats = $1, zone = $2 WHERE no = $3`, input.Seats, input.Zone, originalNo); err != nil {
			return fmt.Errorf("update table: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit update table: %w", err)
	}
	s.publish(events.Event{Type: "table.updated", TableNo: nextNo})
	return nil
}

func (s *Store) DeleteTable(ctx context.Context, no string) error {
	no = strings.ToUpper(strings.TrimSpace(no))
	var active bool
	if err := s.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM table_sessions WHERE table_no = $1 AND status <> 'closed')`, no).Scan(&active); err != nil {
		return fmt.Errorf("check active table: %w", err)
	}
	if active {
		return domain.Conflict("该桌台还有进行中的用餐，不能删除")
	}
	tag, err := s.DB.Exec(ctx, `DELETE FROM dining_tables WHERE no = $1`, no)
	if err != nil {
		return fmt.Errorf("delete table: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.NotFound("桌台不存在")
	}
	s.publish(events.Event{Type: "table.deleted", TableNo: no})
	return nil
}

func (s *Store) GetStaffByUsername(ctx context.Context, username string) (domain.StaffUser, error) {
	var user domain.StaffUser
	err := s.DB.QueryRow(ctx, `SELECT id, username, name, role, password_hash FROM staff_users WHERE username = $1`, username).
		Scan(&user.ID, &user.Username, &user.Name, &user.Role, &user.PasswordHash)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return user, domain.NotFound("用户名或密码错误")
		}
		return user, fmt.Errorf("load staff: %w", err)
	}
	return user, nil
}

func scanDish(row pgx.Row) (domain.Dish, error) {
	var dish domain.Dish
	var tagsJSON, specsJSON []byte
	err := row.Scan(
		&dish.ID, &dish.CategoryID, &dish.Name, &dish.Description, &dish.PriceCents,
		&dish.ImageURL, &dish.Emoji, &dish.Color, &tagsJSON, &specsJSON,
		&dish.Status, &dish.SoldOut, &dish.Sort,
	)
	if err != nil {
		return dish, err
	}
	if err := json.Unmarshal(tagsJSON, &dish.Tags); err != nil {
		return dish, fmt.Errorf("decode dish tags: %w", err)
	}
	if err := json.Unmarshal(specsJSON, &dish.SpecGroups); err != nil {
		return dish, fmt.Errorf("decode dish specs: %w", err)
	}
	if dish.Tags == nil {
		dish.Tags = []string{}
	}
	if dish.SpecGroups == nil {
		dish.SpecGroups = []domain.SpecGroup{}
	}
	return dish, nil
}

func marshalJSON(value any) []byte {
	if value == nil {
		return []byte("[]")
	}
	data, err := json.Marshal(value)
	if err != nil {
		return []byte("[]")
	}
	return data
}

func isUniqueViolation(err error) bool {
	return strings.Contains(strings.ToLower(err.Error()), "unique")
}
