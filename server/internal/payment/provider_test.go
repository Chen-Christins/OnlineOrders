package payment

import (
	"context"
	"testing"
)

func TestMockProviderOutcomes(t *testing.T) {
	provider := MockProvider{}
	cases := []struct {
		outcome string
		success bool
	}{
		{OutcomeSuccess, true},
		{OutcomeFail, false},
		{OutcomeCancel, false},
	}
	for _, tc := range cases {
		result, err := provider.Pay(context.Background(), Request{
			Method: MethodWechat, Outcome: tc.outcome, AmountCents: 100,
		})
		if err != nil {
			t.Fatalf("pay %s: %v", tc.outcome, err)
		}
		if result.Success != tc.success {
			t.Fatalf("outcome %s: got success=%v", tc.outcome, result.Success)
		}
	}
}

func TestMockProviderAlipayUnavailable(t *testing.T) {
	result, err := MockProvider{}.Pay(context.Background(), Request{
		Method: MethodAlipay, Outcome: OutcomeSuccess,
	})
	if err != nil {
		t.Fatal(err)
	}
	if result.Success {
		t.Fatal("alipay should not be available")
	}
}

func TestValidateMethod(t *testing.T) {
	if err := ValidateMethod(MethodWechat); err != nil {
		t.Fatal(err)
	}
	if err := ValidateMethod("unknown"); err == nil {
		t.Fatal("expected invalid method error")
	}
}
