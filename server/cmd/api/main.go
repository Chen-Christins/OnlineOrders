package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/joho/godotenv"

	"onlineorders/server/internal/api"
	"onlineorders/server/internal/auth"
	"onlineorders/server/internal/config"
	"onlineorders/server/internal/database"
	"onlineorders/server/internal/events"
	"onlineorders/server/internal/payment"
	"onlineorders/server/internal/store"
	"onlineorders/server/internal/wechat"
)

var version = "0.1.0"

func main() {
	showVersion := flag.Bool("version", false, "print version and exit")
	flag.Parse()
	if *showVersion {
		fmt.Printf("online-orders-api %s\n", version)
		return
	}

	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})))
	// 本地开发自动读取 .env；已存在的环境变量优先级更高。
	_ = godotenv.Load(".env")
	_ = godotenv.Load("server/.env")
	cfg := config.Load()
	if cfg.WeChatAppID != "" && cfg.WeChatSecret != "" {
		slog.Info("wechat login enabled", "appid", cfg.WeChatAppID)
	} else {
		slog.Warn("wechat login disabled: WECHAT_APPID / WECHAT_SECRET not set")
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("open database", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	if err := database.Migrate(ctx, pool); err != nil {
		slog.Error("run migrations", "error", err)
		os.Exit(1)
	}
	hub := events.NewHub()
	storeInstance := store.New(pool, hub, payment.New(cfg.PaymentMode))
	if err := storeInstance.Seed(ctx, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		slog.Error("seed database", "error", err)
		os.Exit(1)
	}

	server := &http.Server{
		Addr:              cfg.Addr,
		Handler:           api.New(storeInstance, auth.NewManager(cfg.JWTSecret), hub, wechat.New(cfg.WeChatAppID, cfg.WeChatSecret), cfg.CORSOrigins).Handler(),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       90 * time.Second,
		// WriteTimeout must stay 0 because SSE connections are long-lived.
		WriteTimeout: 0,
	}

	go func() {
		slog.Info("server started", "addr", cfg.Addr, "paymentMode", cfg.PaymentMode)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("http server", "error", err)
			stop()
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		slog.Error("shutdown", "error", err)
	}
	slog.Info("server stopped")
}
