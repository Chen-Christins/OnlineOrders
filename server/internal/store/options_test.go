package store

import (
	"testing"

	"onlineorders/server/internal/domain"
)

func testDish() domain.Dish {
	return domain.Dish{
		ID: "d_test", Name: "测试菜", PriceCents: 3800,
		SpecGroups: []domain.SpecGroup{
			{
				ID: "g_portion", Name: "份量", Type: "single", Required: true, Max: 1,
				Options: []domain.SpecOption{
					{ID: "o_small", Name: "小份"},
					{ID: "o_large", Name: "大份", PriceDeltaCents: 1000},
				},
			},
			{
				ID: "g_addon", Name: "加料", Type: "multi", Max: 2,
				Options: []domain.SpecOption{
					{ID: "o_egg", Name: "加蛋", PriceDeltaCents: 300},
					{ID: "o_meat", Name: "加肉", PriceDeltaCents: 800},
					{ID: "o_veg", Name: "加青菜", PriceDeltaCents: 300},
				},
			},
		},
	}
}

func TestResolveOptions(t *testing.T) {
	options, delta, err := resolveOptions(testDish(), []string{"o_large", "o_egg", "o_meat"})
	if err != nil {
		t.Fatalf("resolve options: %v", err)
	}
	if len(options) != 3 {
		t.Fatalf("expected 3 options, got %d", len(options))
	}
	if delta != 2100 {
		t.Fatalf("expected delta 2100, got %d", delta)
	}
	if options[0].GroupName != "份量" || options[0].OptionName != "大份" {
		t.Fatalf("unexpected option snapshot: %+v", options[0])
	}
}

func TestResolveOptionsRequired(t *testing.T) {
	_, _, err := resolveOptions(testDish(), nil)
	if err == nil {
		t.Fatal("expected required spec error")
	}
	appErr := domain.AsError(err)
	if appErr.Code != "bad_request" {
		t.Fatalf("unexpected error: %+v", appErr)
	}
}

func TestResolveOptionsUnknown(t *testing.T) {
	_, _, err := resolveOptions(testDish(), []string{"o_large", "o_unknown"})
	if err == nil {
		t.Fatal("expected unknown option error")
	}
}

func TestResolveOptionsMax(t *testing.T) {
	_, _, err := resolveOptions(testDish(), []string{"o_large", "o_egg", "o_meat", "o_veg"})
	if err == nil {
		t.Fatal("expected max option error")
	}
}

func TestResolveOptionsSingle(t *testing.T) {
	_, _, err := resolveOptions(testDish(), []string{"o_small", "o_large"})
	if err == nil {
		t.Fatal("expected single option error")
	}
}

func TestCalcBill(t *testing.T) {
	orders := []domain.Order{
		{ItemTotalCents: 6800, Status: domain.OrderPendingAccept, PayStatus: domain.PayUnpaid},
		{ItemTotalCents: 3800, Status: domain.OrderServed, PayStatus: domain.PayPaid},
		{ItemTotalCents: 9999, Status: domain.OrderCancelled, PayStatus: domain.PayRefunded},
	}
	bill := calcBill(orders)
	if bill.TotalCents != 10600 || bill.PaidCents != 3800 || bill.UnpaidCents != 6800 {
		t.Fatalf("unexpected bill: %+v", bill)
	}
}

func TestResolvePayTiming(t *testing.T) {
	cases := []struct {
		setting   string
		preferred string
		want      string
	}{
		{"both", "prepay", domain.PayTimingPrepay},
		{"both", "", domain.PayTimingPostpay},
		{"prepay", "postpay", domain.PayTimingPrepay},
		{"postpay", "prepay", domain.PayTimingPostpay},
	}
	for _, tc := range cases {
		if got := resolvePayTiming(tc.setting, tc.preferred); got != tc.want {
			t.Fatalf("resolvePayTiming(%q, %q) = %q, want %q", tc.setting, tc.preferred, got, tc.want)
		}
	}
}
