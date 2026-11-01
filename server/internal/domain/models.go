package domain

import (
	"fmt"
	"time"
)

const (
	OrderPendingPay    = "pending_pay"
	OrderPendingAccept = "pending_accept"
	OrderCooking       = "cooking"
	OrderServed        = "served"
	OrderCancelled     = "cancelled"

	PayUnpaid   = "unpaid"
	PayPaid     = "paid"
	PayRefunded = "refunded"

	SessionOrdering = "ordering"
	SessionDining   = "dining"
	SessionSettling = "settling"
	SessionClosed   = "closed"

	PayTimingPrepay  = "prepay"
	PayTimingPostpay = "postpay"

	CallService  = "service"
	CallCheckout = "checkout"
)

type Error struct {
	Status  int
	Code    string
	Message string
}

func (e *Error) Error() string { return e.Message }

func NewError(status int, code, message string) *Error {
	return &Error{Status: status, Code: code, Message: message}
}

func BadRequest(message string) *Error {
	return NewError(400, "bad_request", message)
}

func NotFound(message string) *Error {
	return NewError(404, "not_found", message)
}

func Conflict(message string) *Error {
	return NewError(409, "conflict", message)
}

func AsError(err error) *Error {
	if err == nil {
		return nil
	}
	if appErr, ok := err.(*Error); ok {
		return appErr
	}
	return NewError(500, "internal_error", fmt.Sprintf("internal error: %v", err))
}

type StoreConfig struct {
	Name               string `json:"name"`
	Slogan             string `json:"slogan"`
	Notice             string `json:"notice"`
	BusinessHours      string `json:"businessHours"`
	Phone              string `json:"phone"`
	Address            string `json:"address"`
	PayTiming          string `json:"payTiming"`
	ServiceCallEnabled bool   `json:"serviceCallEnabled"`
}

type Category struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Icon string `json:"icon"`
	Sort int    `json:"sort"`
}

type SpecOption struct {
	ID              string `json:"id"`
	Name            string `json:"name"`
	PriceDeltaCents int64  `json:"priceDeltaCents"`
}

type SpecGroup struct {
	ID       string       `json:"id"`
	Name     string       `json:"name"`
	Type     string       `json:"type"`
	Required bool         `json:"required"`
	Max      int          `json:"max"`
	Options  []SpecOption `json:"options"`
}

type Dish struct {
	ID          string      `json:"id"`
	CategoryID  string      `json:"categoryId"`
	Name        string      `json:"name"`
	Description string      `json:"description"`
	PriceCents  int64       `json:"priceCents"`
	ImageURL    string      `json:"imageUrl,omitempty"`
	Emoji       string      `json:"emoji"`
	Color       string      `json:"color"`
	Tags        []string    `json:"tags"`
	SpecGroups  []SpecGroup `json:"specGroups"`
	Status      string      `json:"status"`
	SoldOut     bool        `json:"soldOut"`
	Sort        int         `json:"sort"`
}

type TableInfo struct {
	No     string `json:"no"`
	Seats  int    `json:"seats"`
	Zone   string `json:"zone"`
	Active bool   `json:"active"`
}

type Session struct {
	ID        string     `json:"id"`
	TableNo   string     `json:"tableNo"`
	Status    string     `json:"status"`
	PayTiming string     `json:"payTiming"`
	PayMethod string     `json:"payMethod"`
	OpenedAt  time.Time  `json:"openedAt"`
	SettledAt *time.Time `json:"settledAt,omitempty"`
	ClosedAt  *time.Time `json:"closedAt,omitempty"`
}

type SessionBill struct {
	TotalCents  int64 `json:"totalCents"`
	PaidCents   int64 `json:"paidCents"`
	UnpaidCents int64 `json:"unpaidCents"`
}

type SessionDetail struct {
	Session Session     `json:"session"`
	Orders  []Order     `json:"orders"`
	Bill    SessionBill `json:"bill"`
}

type SelectedOption struct {
	GroupID         string `json:"groupId"`
	GroupName       string `json:"groupName"`
	OptionID        string `json:"optionId"`
	OptionName      string `json:"optionName"`
	PriceDeltaCents int64  `json:"priceDeltaCents"`
}

type OrderItem struct {
	DishID         string           `json:"dishId"`
	Name           string           `json:"name"`
	ImageURL       string           `json:"imageUrl,omitempty"`
	Emoji          string           `json:"emoji"`
	UnitPriceCents int64            `json:"unitPriceCents"`
	Qty            int              `json:"qty"`
	Options        []SelectedOption `json:"options"`
	Note           string           `json:"note"`
	AmountCents    int64            `json:"amountCents"`
}

type Order struct {
	ID             string      `json:"id"`
	OrderNo        string      `json:"orderNo"`
	SessionID      string      `json:"sessionId"`
	TableNo        string      `json:"tableNo"`
	Round          int         `json:"round"`
	Items          []OrderItem `json:"items"`
	ItemTotalCents int64       `json:"itemTotalCents"`
	Note           string      `json:"note"`
	Status         string      `json:"status"`
	PayStatus      string      `json:"payStatus"`
	PayTiming      string      `json:"payTiming"`
	PayMethod      string      `json:"payMethod"`
	CreatedAt      time.Time   `json:"createdAt"`
	PaidAt         *time.Time  `json:"paidAt,omitempty"`
	CookingAt      *time.Time  `json:"cookingAt,omitempty"`
	ServedAt       *time.Time  `json:"servedAt,omitempty"`
	CancelledAt    *time.Time  `json:"cancelledAt,omitempty"`
	CancelReason   string      `json:"cancelReason,omitempty"`
}

type CreateOrderItemInput struct {
	DishID    string   `json:"dishId"`
	Qty       int      `json:"qty"`
	OptionIDs []string `json:"optionIds"`
	Note      string   `json:"note"`
}

type CreateOrderInput struct {
	Items     []CreateOrderItemInput `json:"items"`
	Note      string                 `json:"note"`
	PayTiming string                 `json:"payTiming"`
}

type ServiceCall struct {
	ID        string     `json:"id"`
	TableNo   string     `json:"tableNo"`
	SessionID string     `json:"sessionId"`
	Type      string     `json:"type"`
	Note      string     `json:"note"`
	Status    string     `json:"status"`
	CreatedAt time.Time  `json:"createdAt"`
	DoneAt    *time.Time `json:"doneAt,omitempty"`
}

type Customer struct {
	ID        string    `json:"id"`
	OpenID    string    `json:"-"`
	DeviceID  string    `json:"-"`
	Nickname  string    `json:"nickname"`
	AvatarURL string    `json:"avatarUrl"`
	CreatedAt time.Time `json:"createdAt"`
}

type StaffUser struct {
	ID           string `json:"id"`
	Username     string `json:"username"`
	Name         string `json:"name"`
	Role         string `json:"role"`
	PasswordHash string `json:"-"`
}

type AdminTable struct {
	No      string       `json:"no"`
	Seats   int          `json:"seats"`
	Zone    string       `json:"zone"`
	Session *Session     `json:"session,omitempty"`
	Bill    *SessionBill `json:"bill,omitempty"`
}

type Dashboard struct {
	RevenueCents   int64 `json:"revenueCents"`
	TodayOrders    int   `json:"todayOrders"`
	PendingAccept  int   `json:"pendingAccept"`
	Cooking        int   `json:"cooking"`
	ActiveTables   int   `json:"activeTables"`
	SettlingTables int   `json:"settlingTables"`
	UnpaidCents    int64 `json:"unpaidCents"`
	PendingCalls   int   `json:"pendingCalls"`
}

type TableInput struct {
	No    string `json:"no"`
	Seats int    `json:"seats"`
	Zone  string `json:"zone"`
}

type Payment struct {
	ID            string    `json:"id"`
	OrderID       string    `json:"orderId,omitempty"`
	SessionID     string    `json:"sessionId,omitempty"`
	Provider      string    `json:"provider"`
	AmountCents   int64     `json:"amountCents"`
	Status        string    `json:"status"`
	TransactionID string    `json:"transactionId,omitempty"`
	CreatedAt     time.Time `json:"createdAt"`
}
