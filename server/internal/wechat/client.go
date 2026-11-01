package wechat

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"time"

	"onlineorders/server/internal/domain"
)

type Client struct {
	appID  string
	secret string
	http   *http.Client
}

func New(appID, secret string) *Client {
	return &Client{
		appID:  appID,
		secret: secret,
		http:   &http.Client{Timeout: 6 * time.Second},
	}
}

type sessionResponse struct {
	OpenID  string `json:"openid"`
	ErrCode int    `json:"errcode"`
	ErrMsg  string `json:"errmsg"`
}

// Code2Session 调用微信 jscode2session 换 openid。
// 只保留 openid，不保存 session_key。
func (c *Client) Code2Session(ctx context.Context, code string) (string, error) {
	if c.appID == "" || c.secret == "" {
		return "", domain.NewError(503, "wechat_not_configured", "微信登录未配置，请设置 WECHAT_APPID 和 WECHAT_SECRET")
	}
	values := url.Values{}
	values.Set("appid", c.appID)
	values.Set("secret", c.secret)
	values.Set("js_code", code)
	values.Set("grant_type", "authorization_code")
	requestURL := "https://api.weixin.qq.com/sns/jscode2session?" + values.Encode()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, requestURL, nil)
	if err != nil {
		return "", fmt.Errorf("build wechat request: %w", err)
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("request wechat: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", domain.NewError(502, "wechat_unavailable", "微信登录服务暂时不可用")
	}
	var payload sessionResponse
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return "", fmt.Errorf("decode wechat response: %w", err)
	}
	if payload.ErrCode != 0 || payload.OpenID == "" {
		return "", domain.NewError(401, "wechat_login_failed", "微信登录失败："+payload.ErrMsg)
	}
	return payload.OpenID, nil
}
