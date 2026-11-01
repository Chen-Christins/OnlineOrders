package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"onlineorders/server/internal/domain"
	"onlineorders/server/internal/events"
	"onlineorders/server/internal/payment"
)

type querier interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

func (s *Store) EnsureSession(ctx context.Context, tableNo, preferredTiming string) (*domain.SessionDetail, error) {
	tableNo = strings.ToUpper(strings.TrimSpace(tableNo))
	if tableNo == "" {
		return nil, domain.BadRequest("缺少桌号")
	}

	var exists bool
	if err := s.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM dining_tables WHERE no = $1)`, tableNo).Scan(&exists); err != nil {
		return nil, fmt.Errorf("check table: %w", err)
	}
	if !exists {
		return nil, domain.NotFound("桌台不存在")
	}

	var storeTiming string
	if err := s.DB.QueryRow(ctx, `SELECT pay_timing FROM store_settings WHERE id = 1`).Scan(&storeTiming); err != nil {
		return nil, fmt.Errorf("load pay timing: %w", err)
	}
	timing := resolvePayTiming(storeTiming, preferredTiming)

	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin ensure session: %w", err)
	}
	defer tx.Rollback(ctx)

	id := newID("s")
	tag, err := tx.Exec(ctx, `
		INSERT INTO table_sessions(id, table_no, status, pay_timing)
		VALUES ($1, $2, 'ordering', $3)
		ON CONFLICT DO NOTHING
	`, id, tableNo, timing)
	if err != nil {
		return nil, fmt.Errorf("insert session: %w", err)
	}

	row := tx.QueryRow(ctx, `SELECT `+sessionColumns+` FROM table_sessions WHERE table_no = $1 AND status <> 'closed'`, tableNo)
	session, err := scanSession(row)
	if err != nil {
		return nil, fmt.Errorf("load active session: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit ensure session: %w", err)
	}

	if tag.RowsAffected() > 0 {
		s.publish(events.Event{
			Type:      "session.opened",
			SessionID: session.ID,
			TableNo:   session.TableNo,
			Status:    session.Status,
		})
	}
	return s.GetSessionDetail(ctx, session.ID)
}

func (s *Store) GetSessionDetail(ctx context.Context, id string) (*domain.SessionDetail, error) {
	return s.sessionDetail(ctx, s.DB, id)
}

func (s *Store) GetActiveSessionByTable(ctx context.Context, tableNo string) (*domain.SessionDetail, error) {
	tableNo = strings.ToUpper(strings.TrimSpace(tableNo))
	if tableNo == "" {
		return nil, domain.BadRequest("缺少桌号")
	}
	var sessionID string
	if err := s.DB.QueryRow(ctx, `SELECT id FROM table_sessions WHERE table_no = $1 AND status <> 'closed' LIMIT 1`, tableNo).Scan(&sessionID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.NotFound("该桌台暂无进行中的用餐")
		}
		return nil, fmt.Errorf("load active session by table: %w", err)
	}
	return s.GetSessionDetail(ctx, sessionID)
}

func (s *Store) sessionDetail(ctx context.Context, q querier, id string) (*domain.SessionDetail, error) {
	session, err := scanSession(q.QueryRow(ctx, `SELECT `+sessionColumns+` FROM table_sessions WHERE id = $1`, id))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.NotFound("桌台会话不存在")
		}
		return nil, fmt.Errorf("load session: %w", err)
	}
	orders, err := s.loadOrders(ctx, q, `WHERE session_id = $1`, id)
	if err != nil {
		return nil, err
	}
	return &domain.SessionDetail{
		Session: session,
		Orders:  orders,
		Bill:    calcBill(orders),
	}, nil
}

func (s *Store) CreateOrder(ctx context.Context, sessionID string, input domain.CreateOrderInput, customerID string) (domain.Order, error) {
	if len(input.Items) == 0 {
		return domain.Order{}, domain.BadRequest("购物车是空的")
	}

	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return domain.Order{}, fmt.Errorf("begin create order: %w", err)
	}
	defer tx.Rollback(ctx)

	session, err := scanSession(tx.QueryRow(ctx, `SELECT `+sessionColumns+` FROM table_sessions WHERE id = $1 FOR UPDATE`, sessionID))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Order{}, domain.NotFound("桌台会话不存在")
		}
		return domain.Order{}, fmt.Errorf("lock session: %w", err)
	}
	if session.Status == domain.SessionClosed {
		return domain.Order{}, domain.Conflict("本桌已清台，请重新开台")
	}

	var existingOrders int
	var nextRound int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*), COALESCE(MAX(round), 0) + 1 FROM orders WHERE session_id = $1`, sessionID).
		Scan(&existingOrders, &nextRound); err != nil {
		return domain.Order{}, fmt.Errorf("count session orders: %w", err)
	}

	timing := session.PayTiming
	if existingOrders == 0 && input.PayTiming != "" {
		var storeTiming string
		if err := tx.QueryRow(ctx, `SELECT pay_timing FROM store_settings WHERE id = 1`).Scan(&storeTiming); err != nil {
			return domain.Order{}, fmt.Errorf("load pay timing: %w", err)
		}
		timing = resolvePayTiming(storeTiming, input.PayTiming)
	}

	items := make([]domain.OrderItem, 0, len(input.Items))
	var total int64
	for _, raw := range input.Items {
		if raw.Qty <= 0 || raw.Qty > 99 {
			return domain.Order{}, domain.BadRequest("菜品数量必须在 1-99 之间")
		}
		dish, err := scanDish(tx.QueryRow(ctx, `SELECT `+dishColumns+` FROM dishes WHERE id = $1`, raw.DishID))
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return domain.Order{}, domain.BadRequest("菜品不存在：" + raw.DishID)
			}
			return domain.Order{}, fmt.Errorf("load dish: %w", err)
		}
		if dish.Status != "on" || dish.SoldOut {
			return domain.Order{}, domain.Conflict("菜品已下架或售罄：" + dish.Name)
		}

		options, delta, err := resolveOptions(dish, raw.OptionIDs)
		if err != nil {
			return domain.Order{}, err
		}
		unitPrice := dish.PriceCents + delta
		amount := unitPrice * int64(raw.Qty)
		total += amount
		items = append(items, domain.OrderItem{
			DishID:         dish.ID,
			Name:           dish.Name,
			ImageURL:       dish.ImageURL,
			Emoji:          dish.Emoji,
			UnitPriceCents: unitPrice,
			Qty:            raw.Qty,
			Options:        options,
			Note:           strings.TrimSpace(raw.Note),
			AmountCents:    amount,
		})
	}

	var seq int64
	if err := tx.QueryRow(ctx, `SELECT nextval('order_no_seq')`).Scan(&seq); err != nil {
		return domain.Order{}, fmt.Errorf("next order no: %w", err)
	}
	orderID := newID("o")
	orderNo := fmt.Sprintf("%s-%04d", session.TableNo, seq)
	status := domain.OrderPendingAccept
	if timing == domain.PayTimingPrepay {
		status = domain.OrderPendingPay
	}

	var customer any
	if customerID != "" {
		customer = customerID
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO orders(id, order_no, session_id, table_no, round, item_total_cents, note, status, pay_status, pay_timing, customer_id)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'unpaid',$9,$10)
	`, orderID, orderNo, sessionID, session.TableNo, nextRound, total, strings.TrimSpace(input.Note), status, timing, customer); err != nil {
		return domain.Order{}, fmt.Errorf("insert order: %w", err)
	}
	for _, item := range items {
		optionsJSON, _ := json.Marshal(item.Options)
		if _, err := tx.Exec(ctx, `
			INSERT INTO order_items(order_id, dish_id, name, image_url, emoji, unit_price_cents, qty, options, note, amount_cents)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)
		`, orderID, item.DishID, item.Name, item.ImageURL, item.Emoji, item.UnitPriceCents, item.Qty, string(optionsJSON), item.Note, item.AmountCents); err != nil {
			return domain.Order{}, fmt.Errorf("insert order item: %w", err)
		}
	}
	if _, err := tx.Exec(ctx, `UPDATE table_sessions SET status = 'dining', pay_timing = $1 WHERE id = $2`, timing, sessionID); err != nil {
		return domain.Order{}, fmt.Errorf("update session after order: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.Order{}, fmt.Errorf("commit order: %w", err)
	}

	order, err := s.GetOrder(ctx, orderID)
	if err != nil {
		return domain.Order{}, err
	}
	s.publish(events.Event{
		Type:      "order.created",
		SessionID: order.SessionID,
		TableNo:   order.TableNo,
		OrderID:   order.ID,
		Status:    order.Status,
	})
	return order, nil
}

func resolveOptions(dish domain.Dish, optionIDs []string) ([]domain.SelectedOption, int64, error) {
	if len(dish.SpecGroups) == 0 {
		return []domain.SelectedOption{}, 0, nil
	}

	selectedSet := make(map[string]bool, len(optionIDs))
	for _, id := range optionIDs {
		selectedSet[id] = true
	}
	known := make(map[string]bool)
	selected := make([]domain.SelectedOption, 0)
	var delta int64

	for _, group := range dish.SpecGroups {
		count := 0
		for _, option := range group.Options {
			known[option.ID] = true
			if !selectedSet[option.ID] {
				continue
			}
			count++
			selected = append(selected, domain.SelectedOption{
				GroupID:         group.ID,
				GroupName:       group.Name,
				OptionID:        option.ID,
				OptionName:      option.Name,
				PriceDeltaCents: option.PriceDeltaCents,
			})
			delta += option.PriceDeltaCents
		}
		if group.Required && count == 0 {
			return nil, 0, domain.BadRequest("请选择" + group.Name)
		}
		if group.Type == "single" && count > 1 {
			return nil, 0, domain.BadRequest(group.Name + "只能选择一项")
		}
		if group.Type == "multi" && group.Max > 0 && count > group.Max {
			return nil, 0, domain.BadRequest(fmt.Sprintf("%s最多选择 %d 项", group.Name, group.Max))
		}
	}

	for _, id := range optionIDs {
		if !known[id] {
			return nil, 0, domain.BadRequest("规格选项不存在")
		}
	}
	return selected, delta, nil
}

func (s *Store) GetOrder(ctx context.Context, id string) (domain.Order, error) {
	orders, err := s.loadOrders(ctx, s.DB, `WHERE id = $1`, id)
	if err != nil {
		return domain.Order{}, err
	}
	if len(orders) == 0 {
		return domain.Order{}, domain.NotFound("订单不存在")
	}
	return orders[0], nil
}

func (s *Store) loadOrders(ctx context.Context, q querier, where string, args ...any) ([]domain.Order, error) {
	return s.queryOrders(ctx, q, `SELECT `+orderColumns+` FROM orders `+where+` ORDER BY round, created_at`, args...)
}

func (s *Store) queryOrders(ctx context.Context, q querier, query string, args ...any) ([]domain.Order, error) {
	rows, err := q.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list orders: %w", err)
	}
	defer rows.Close()

	orders := make([]domain.Order, 0)
	for rows.Next() {
		order, err := scanOrder(rows)
		if err != nil {
			return nil, err
		}
		orders = append(orders, order)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range orders {
		items, err := s.loadOrderItems(ctx, q, orders[i].ID)
		if err != nil {
			return nil, err
		}
		orders[i].Items = items
	}
	return orders, nil
}

func (s *Store) loadOrderItems(ctx context.Context, q querier, orderID string) ([]domain.OrderItem, error) {
	rows, err := q.Query(ctx, `
		SELECT dish_id, name, image_url, emoji, unit_price_cents, qty, options, note, amount_cents
		FROM order_items WHERE order_id = $1 ORDER BY id
	`, orderID)
	if err != nil {
		return nil, fmt.Errorf("list order items: %w", err)
	}
	defer rows.Close()

	items := make([]domain.OrderItem, 0)
	for rows.Next() {
		var item domain.OrderItem
		var optionsJSON []byte
		if err := rows.Scan(&item.DishID, &item.Name, &item.ImageURL, &item.Emoji, &item.UnitPriceCents, &item.Qty, &optionsJSON, &item.Note, &item.AmountCents); err != nil {
			return nil, fmt.Errorf("scan order item: %w", err)
		}
		if err := json.Unmarshal(optionsJSON, &item.Options); err != nil {
			return nil, fmt.Errorf("decode order item options: %w", err)
		}
		if item.Options == nil {
			item.Options = []domain.SelectedOption{}
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func scanSession(row pgx.Row) (domain.Session, error) {
	var session domain.Session
	err := row.Scan(
		&session.ID, &session.TableNo, &session.Status, &session.PayTiming,
		&session.PayMethod, &session.OpenedAt, &session.SettledAt, &session.ClosedAt,
	)
	return session, err
}

func scanOrder(row pgx.Row) (domain.Order, error) {
	var order domain.Order
	err := row.Scan(
		&order.ID, &order.OrderNo, &order.SessionID, &order.TableNo, &order.Round,
		&order.ItemTotalCents, &order.Note, &order.Status, &order.PayStatus,
		&order.PayTiming, &order.PayMethod, &order.CreatedAt, &order.PaidAt,
		&order.CookingAt, &order.ServedAt, &order.CancelledAt, &order.CancelReason,
	)
	return order, err
}

func calcBill(orders []domain.Order) domain.SessionBill {
	var bill domain.SessionBill
	for _, order := range orders {
		if order.Status == domain.OrderCancelled {
			continue
		}
		bill.TotalCents += order.ItemTotalCents
		if order.PayStatus == domain.PayPaid {
			bill.PaidCents += order.ItemTotalCents
		}
	}
	bill.UnpaidCents = bill.TotalCents - bill.PaidCents
	return bill
}

func resolvePayTiming(storeSetting, preferred string) string {
	if storeSetting == "both" {
		if preferred == domain.PayTimingPrepay {
			return domain.PayTimingPrepay
		}
		return domain.PayTimingPostpay
	}
	if storeSetting == domain.PayTimingPrepay {
		return domain.PayTimingPrepay
	}
	return domain.PayTimingPostpay
}

func (s *Store) PayOrder(ctx context.Context, orderID, method, outcome string) (domain.Order, payment.Result, error) {
	if err := payment.ValidateMethod(method); err != nil {
		return domain.Order{}, payment.Result{}, err
	}
	order, err := s.GetOrder(ctx, orderID)
	if err != nil {
		return order, payment.Result{}, err
	}
	if order.Status == domain.OrderCancelled {
		return order, payment.Result{}, domain.Conflict("订单已取消，无法支付")
	}
	if order.PayStatus == domain.PayPaid {
		return order, payment.Result{Success: true, Message: "订单已支付"}, nil
	}

	result, err := s.Payment.Pay(ctx, payment.Request{
		OrderID: orderID, AmountCents: order.ItemTotalCents, Method: method, Outcome: outcome,
	})
	if err != nil {
		return order, result, err
	}
	if !result.Success {
		return order, result, domain.NewError(402, "payment_failed", result.Message)
	}

	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return order, result, fmt.Errorf("begin pay order: %w", err)
	}
	defer tx.Rollback(ctx)

	locked, err := scanOrder(tx.QueryRow(ctx, `SELECT `+orderColumns+` FROM orders WHERE id = $1 FOR UPDATE`, orderID))
	if err != nil {
		return order, result, fmt.Errorf("lock order: %w", err)
	}
	if locked.Status == domain.OrderCancelled {
		return order, result, domain.Conflict("订单已取消，无法支付")
	}
	if locked.PayStatus != domain.PayPaid {
		status := locked.Status
		if status == domain.OrderPendingPay {
			status = domain.OrderPendingAccept
		}
		if _, err := tx.Exec(ctx, `UPDATE orders SET pay_status = 'paid', pay_method = $1, paid_at = now(), status = $2 WHERE id = $3`,
			method, status, orderID); err != nil {
			return order, result, fmt.Errorf("mark order paid: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO payments(id, order_id, provider, amount_cents, status, transaction_id, paid_at)
			VALUES ($1,$2,$3,$4,'paid',$5,now())
		`, newID("pay"), orderID, method, locked.ItemTotalCents, result.TransactionID); err != nil {
			return order, result, fmt.Errorf("insert payment: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return order, result, fmt.Errorf("commit pay order: %w", err)
	}

	updated, err := s.GetOrder(ctx, orderID)
	if err != nil {
		return order, result, err
	}
	s.publish(events.Event{
		Type: "order.updated", SessionID: updated.SessionID, TableNo: updated.TableNo,
		OrderID: updated.ID, Status: updated.Status,
	})
	return updated, result, nil
}

func (s *Store) PaySession(ctx context.Context, sessionID, method, outcome string) (payment.Result, error) {
	if err := payment.ValidateMethod(method); err != nil {
		return payment.Result{}, err
	}
	detail, err := s.GetSessionDetail(ctx, sessionID)
	if err != nil {
		return payment.Result{}, err
	}
	if detail.Session.Status == domain.SessionClosed {
		return payment.Result{}, domain.Conflict("本桌已清台")
	}
	if detail.Bill.UnpaidCents <= 0 {
		return payment.Result{Success: true, Message: "本桌已结清"}, nil
	}

	result, err := s.Payment.Pay(ctx, payment.Request{
		SessionID: sessionID, AmountCents: detail.Bill.UnpaidCents, Method: method, Outcome: outcome,
	})
	if err != nil {
		return result, err
	}
	if !result.Success {
		return result, domain.NewError(402, "payment_failed", result.Message)
	}

	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return result, fmt.Errorf("begin pay session: %w", err)
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `
		UPDATE orders SET pay_status = 'paid', pay_method = $1, paid_at = COALESCE(paid_at, now())
		WHERE session_id = $2 AND status <> 'cancelled' AND pay_status <> 'paid'
	`, method, sessionID); err != nil {
		return result, fmt.Errorf("mark session orders paid: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE table_sessions SET status = 'settling', settled_at = now(), pay_method = $1 WHERE id = $2
	`, method, sessionID); err != nil {
		return result, fmt.Errorf("mark session settled: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO payments(id, session_id, provider, amount_cents, status, transaction_id, paid_at)
		VALUES ($1,$2,$3,$4,'paid',$5,now())
	`, newID("pay"), sessionID, method, detail.Bill.UnpaidCents, result.TransactionID); err != nil {
		return result, fmt.Errorf("insert session payment: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return result, fmt.Errorf("commit pay session: %w", err)
	}
	s.publish(events.Event{Type: "session.updated", SessionID: sessionID, TableNo: detail.Session.TableNo, Status: domain.SessionSettling})
	return result, nil
}

func (s *Store) SettleSessionCash(ctx context.Context, sessionID string) error {
	detail, err := s.GetSessionDetail(ctx, sessionID)
	if err != nil {
		return err
	}
	if detail.Session.Status == domain.SessionClosed {
		return domain.Conflict("本桌已清台")
	}
	if detail.Bill.UnpaidCents <= 0 {
		return nil
	}

	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin settle session: %w", err)
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `
		UPDATE orders SET pay_status = 'paid', pay_method = 'cash', paid_at = COALESCE(paid_at, now())
		WHERE session_id = $1 AND status <> 'cancelled' AND pay_status <> 'paid'
	`, sessionID); err != nil {
		return fmt.Errorf("mark cash orders paid: %w", err)
	}
	if _, err := tx.Exec(ctx, `UPDATE table_sessions SET status = 'settling', settled_at = now(), pay_method = 'cash' WHERE id = $1`, sessionID); err != nil {
		return fmt.Errorf("mark session cash settled: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO payments(id, session_id, provider, amount_cents, status, transaction_id, paid_at)
		VALUES ($1,$2,'cash',$3,'paid','CASH',now())
	`, newID("pay"), sessionID, detail.Bill.UnpaidCents); err != nil {
		return fmt.Errorf("insert cash payment: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit settle session: %w", err)
	}
	s.publish(events.Event{Type: "session.updated", SessionID: sessionID, TableNo: detail.Session.TableNo, Status: domain.SessionSettling})
	return nil
}

func (s *Store) CloseSession(ctx context.Context, sessionID string) error {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin close session: %w", err)
	}
	defer tx.Rollback(ctx)

	session, err := scanSession(tx.QueryRow(ctx, `SELECT `+sessionColumns+` FROM table_sessions WHERE id = $1 FOR UPDATE`, sessionID))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.NotFound("桌台会话不存在")
		}
		return fmt.Errorf("lock session: %w", err)
	}
	if session.Status == domain.SessionClosed {
		return nil
	}
	var unpaid int64
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(item_total_cents), 0) FROM orders
		WHERE session_id = $1 AND status <> 'cancelled' AND pay_status <> 'paid'
	`, sessionID).Scan(&unpaid); err != nil {
		return fmt.Errorf("calc session unpaid: %w", err)
	}
	if unpaid > 0 {
		return domain.Conflict("本桌还有未结账金额，请先结账")
	}
	if _, err := tx.Exec(ctx, `UPDATE table_sessions SET status = 'closed', closed_at = now() WHERE id = $1`, sessionID); err != nil {
		return fmt.Errorf("close session: %w", err)
	}
	if _, err := tx.Exec(ctx, `UPDATE service_calls SET status = 'done', done_at = now() WHERE session_id = $1 AND status = 'pending'`, sessionID); err != nil {
		return fmt.Errorf("close session calls: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit close session: %w", err)
	}
	s.publish(events.Event{Type: "session.updated", SessionID: sessionID, TableNo: session.TableNo, Status: domain.SessionClosed})
	return nil
}

func (s *Store) AcceptOrder(ctx context.Context, orderID string) (domain.Order, error) {
	return s.transitionOrder(ctx, orderID, domain.OrderPendingAccept, domain.OrderCooking, `status = 'cooking', cooking_at = now()`)
}

func (s *Store) ServeOrder(ctx context.Context, orderID string) (domain.Order, error) {
	return s.transitionOrder(ctx, orderID, domain.OrderCooking, domain.OrderServed, `status = 'served', served_at = now()`)
}

func (s *Store) transitionOrder(ctx context.Context, orderID, from, to, setClause string) (domain.Order, error) {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return domain.Order{}, fmt.Errorf("begin transition order: %w", err)
	}
	defer tx.Rollback(ctx)

	order, err := scanOrder(tx.QueryRow(ctx, `SELECT `+orderColumns+` FROM orders WHERE id = $1 FOR UPDATE`, orderID))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Order{}, domain.NotFound("订单不存在")
		}
		return domain.Order{}, fmt.Errorf("lock order: %w", err)
	}
	if order.Status != from {
		return domain.Order{}, domain.Conflict("当前订单状态不可执行该操作")
	}
	if _, err := tx.Exec(ctx, `UPDATE orders SET `+setClause+` WHERE id = $1`, orderID); err != nil {
		return domain.Order{}, fmt.Errorf("transition order: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Order{}, fmt.Errorf("commit transition order: %w", err)
	}
	updated, err := s.GetOrder(ctx, orderID)
	if err != nil {
		return domain.Order{}, err
	}
	s.publish(events.Event{
		Type: "order.updated", SessionID: updated.SessionID, TableNo: updated.TableNo,
		OrderID: updated.ID, Status: to,
	})
	return updated, nil
}

func (s *Store) RejectOrder(ctx context.Context, orderID, reason string) (domain.Order, error) {
	return s.cancelOrder(ctx, orderID, reason, false)
}

func (s *Store) CancelOrderByCustomer(ctx context.Context, orderID string) (domain.Order, error) {
	return s.cancelOrder(ctx, orderID, "顾客取消", true)
}

func (s *Store) cancelOrder(ctx context.Context, orderID, reason string, customer bool) (domain.Order, error) {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return domain.Order{}, fmt.Errorf("begin cancel order: %w", err)
	}
	defer tx.Rollback(ctx)

	order, err := scanOrder(tx.QueryRow(ctx, `SELECT `+orderColumns+` FROM orders WHERE id = $1 FOR UPDATE`, orderID))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Order{}, domain.NotFound("订单不存在")
		}
		return domain.Order{}, fmt.Errorf("lock order: %w", err)
	}
	if order.Status == domain.OrderCancelled {
		return order, nil
	}
	if customer && order.Status != domain.OrderPendingPay && order.Status != domain.OrderPendingAccept {
		return domain.Order{}, domain.Conflict("商家已开始制作，请联系服务员取消")
	}
	if !customer && order.Status == domain.OrderServed {
		return domain.Order{}, domain.Conflict("已上菜的订单不能取消")
	}
	if reason == "" {
		reason = "订单取消"
	}
	if _, err := tx.Exec(ctx, `
		UPDATE orders SET status = 'cancelled', cancel_reason = $1, cancelled_at = now(),
			pay_status = CASE WHEN pay_status = 'paid' THEN 'refunded' ELSE pay_status END
		WHERE id = $2
	`, reason, orderID); err != nil {
		return domain.Order{}, fmt.Errorf("cancel order: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE table_sessions SET status = CASE
			WHEN EXISTS(SELECT 1 FROM orders WHERE session_id = $1 AND status <> 'cancelled') THEN 'dining'
			ELSE 'ordering'
		END
		WHERE id = $1 AND status IN ('ordering', 'dining')
	`, order.SessionID); err != nil {
		return domain.Order{}, fmt.Errorf("sync session after cancel: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Order{}, fmt.Errorf("commit cancel order: %w", err)
	}
	updated, err := s.GetOrder(ctx, orderID)
	if err != nil {
		return domain.Order{}, err
	}
	s.publish(events.Event{
		Type: "order.updated", SessionID: updated.SessionID, TableNo: updated.TableNo,
		OrderID: updated.ID, Status: domain.OrderCancelled,
	})
	return updated, nil
}

func (s *Store) CreateServiceCall(ctx context.Context, sessionID, callType, note string) (domain.ServiceCall, error) {
	if callType != domain.CallService && callType != domain.CallCheckout {
		return domain.ServiceCall{}, domain.BadRequest("呼叫类型无效")
	}
	session, err := scanSession(s.DB.QueryRow(ctx, `SELECT `+sessionColumns+` FROM table_sessions WHERE id = $1`, sessionID))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.ServiceCall{}, domain.NotFound("桌台会话不存在")
		}
		return domain.ServiceCall{}, fmt.Errorf("load session: %w", err)
	}
	if session.Status == domain.SessionClosed {
		return domain.ServiceCall{}, domain.Conflict("本桌已清台")
	}

	var existing domain.ServiceCall
	err = s.DB.QueryRow(ctx, `
		SELECT id, table_no, session_id, type, note, status, created_at, done_at
		FROM service_calls WHERE session_id = $1 AND type = $2 AND status = 'pending'
		ORDER BY created_at DESC LIMIT 1
	`, sessionID, callType).Scan(
		&existing.ID, &existing.TableNo, &existing.SessionID, &existing.Type,
		&existing.Note, &existing.Status, &existing.CreatedAt, &existing.DoneAt,
	)
	if err == nil {
		return existing, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return domain.ServiceCall{}, fmt.Errorf("load pending call: %w", err)
	}

	call := domain.ServiceCall{
		ID: newID("call"), TableNo: session.TableNo, SessionID: sessionID,
		Type: callType, Note: strings.TrimSpace(note), Status: "pending", CreatedAt: time.Now().UTC(),
	}
	if _, err := s.DB.Exec(ctx, `
		INSERT INTO service_calls(id, table_no, session_id, type, note, status)
		VALUES ($1,$2,$3,$4,$5,'pending')
	`, call.ID, call.TableNo, call.SessionID, call.Type, call.Note); err != nil {
		return domain.ServiceCall{}, fmt.Errorf("insert service call: %w", err)
	}
	if callType == domain.CallCheckout {
		if _, err := s.DB.Exec(ctx, `UPDATE table_sessions SET status = 'settling' WHERE id = $1 AND status = 'dining'`, sessionID); err != nil {
			return domain.ServiceCall{}, fmt.Errorf("mark session settling: %w", err)
		}
	}
	s.publish(events.Event{Type: "service_call.created", SessionID: sessionID, TableNo: session.TableNo, Status: "pending"})
	return call, nil
}

func (s *Store) ListServiceCalls(ctx context.Context, status string) ([]domain.ServiceCall, error) {
	query := `SELECT id, table_no, session_id, type, note, status, created_at, done_at FROM service_calls`
	args := []any{}
	if status != "" && status != "all" {
		query += ` WHERE status = $1`
		args = append(args, status)
	}
	query += ` ORDER BY created_at DESC`

	rows, err := s.DB.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list service calls: %w", err)
	}
	defer rows.Close()

	calls := make([]domain.ServiceCall, 0)
	for rows.Next() {
		var call domain.ServiceCall
		if err := rows.Scan(&call.ID, &call.TableNo, &call.SessionID, &call.Type, &call.Note, &call.Status, &call.CreatedAt, &call.DoneAt); err != nil {
			return nil, fmt.Errorf("scan service call: %w", err)
		}
		calls = append(calls, call)
	}
	return calls, rows.Err()
}

func (s *Store) MarkServiceCallDone(ctx context.Context, id string) error {
	tag, err := s.DB.Exec(ctx, `UPDATE service_calls SET status = 'done', done_at = now() WHERE id = $1 AND status = 'pending'`, id)
	if err != nil {
		return fmt.Errorf("mark service call done: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.NotFound("呼叫不存在或已处理")
	}
	s.publish(events.Event{Type: "service_call.done"})
	return nil
}
