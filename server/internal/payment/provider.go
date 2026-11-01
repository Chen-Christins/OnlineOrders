package payment

import (
	"context"
	"errors"
	"time"

	"onlineorders/server/internal/domain"
)

const (
	OutcomeSuccess = "success"
	OutcomeFail    = "fail"
	OutcomeCancel  = "cancel"

	MethodWechat = "wechat"
	MethodAlipay = "alipay"
)

type Request struct {
	OrderID     string
	SessionID   string
	AmountCents int64
	Method      string
	Outcome     string
}

type Result struct {
	Success       bool   `json:"success"`
	TransactionID string `json:"transactionId,omitempty"`
	Message       string `json:"message,omitempty"`
}

type Provider interface {
	Pay(ctx context.Context, request Request) (Result, error)
	Refund(ctx context.Context, transactionID string, amountCents int64) error
}

type MockProvider struct{}

func (MockProvider) Pay(_ context.Context, request Request) (Result, error) {
	if request.Method == MethodAlipay {
		return Result{Success: false, Message: "支付宝暂未开放"}, nil
	}
	switch request.Outcome {
	case OutcomeFail:
		return Result{Success: false, Message: "支付失败，请重试"}, nil
	case OutcomeCancel:
		return Result{Success: false, Message: "已取消支付"}, nil
	default:
		return Result{
			Success:       true,
			TransactionID: "MOCK_" + request.Method + "_" + time.Now().Format("20060102150405"),
			Message:       "支付成功",
		}, nil
	}
}

func (MockProvider) Refund(context.Context, string, int64) error { return nil }

// WeChatPayProvider 是真实微信支付的占位实现。
// 接入时需要：商户号、证书序列号、APIv3 密钥、商户私钥、AppID 和公网回调地址。
type WeChatPayProvider struct{}

func (WeChatPayProvider) Pay(context.Context, Request) (Result, error) {
	return Result{}, errors.New("微信支付尚未配置，请设置 PAYMENT_MODE=mock 或实现 WeChatPayProvider")
}

func (WeChatPayProvider) Refund(context.Context, string, int64) error {
	return errors.New("微信退款尚未配置")
}

func New(mode string) Provider {
	switch mode {
	case "wechat":
		return WeChatPayProvider{}
	default:
		return MockProvider{}
	}
}

func ValidateMethod(method string) error {
	if method != MethodWechat && method != MethodAlipay {
		return domain.BadRequest("支付方式必须是 wechat 或 alipay")
	}
	return nil
}
