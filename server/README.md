# 小满食堂 · Go 后端

堂食扫码点餐系统的 Go API 首版。与现有 uni-app 前端共享同一套领域模型：桌台会话、多轮加菜、先付/后付、接单/上菜/结账/清台、服务呼叫。

> 当前状态：**后端 v0.1 已完成，前端已完成核心 API 接入**（登录、菜单、桌台、下单、支付、商家管理），可通过 `VITE_USE_API=false` 回退本地 mock。

## 技术栈

| 项 | 选择 |
| --- | --- |
| 语言 | Go 1.26 |
| HTTP | 标准库 `net/http`（Go 1.22 路由） |
| 数据库 | PostgreSQL 16+ |
| 驱动 | `pgx/v5` + `pgxpool` |
| 鉴权 | JWT（HS256）+ bcrypt |
| 实时 | SSE（Server-Sent Events） |
| 支付 | `payment.Provider` 抽象，当前为 mock；微信支付占位 |
| 日志 | `log/slog` |
| 迁移 | 启动时自动执行嵌入式 SQL |
| 部署 | 单二进制 + Docker 配置（部署阶段再验证） |

## 已实现

### 顾客接口
- 微信静默登录（code2session） / H5 游客身份
- 菜单、分类、桌台、店铺配置
- 开台 / 加入进行中的桌台会话
- 多轮下单、规格校验、服务端计价
- 先付 / 餐后结账
- 模拟支付（成功 / 失败 / 取消）
- 顾客取消订单
- 呼叫服务员 / 请求结账
- 桌台账单与订单进度
- SSE 实时事件

### 商家接口（JWT）
- 工作台统计
- 桌台看板、开台、现金结账、清台
- 接单、上菜、拒单
- 服务呼叫队列
- 菜品、分类增删改与上下架 / 售罄
- 桌台增删改
- 店铺设置
- 商家 SSE 事件流

### 数据与安全
- 金额统一用**分**（`int64`），避免浮点误差
- 订单保存菜品名称、图片、规格、价格快照
- 规格必选 / 单选 / 多选上限由服务端校验
- 服务端重新计算价格，不信任客户端金额
- 同一桌台只允许一个进行中的会话（PostgreSQL 部分唯一索引）
- 订单状态机在服务端校验
- 密码 bcrypt 哈希，JWT 12 小时有效
- CORS 白名单
- 请求体限制 8MB

## 快速开始

### 前置条件

- Go 1.26+
- PostgreSQL 16+（本地或远程）
- 创建数据库和账号：

```bash
psql -d postgres -c "CREATE ROLE orders LOGIN PASSWORD 'orders';"
createdb -O orders online_orders
```

如果使用已有账号，修改 `DATABASE_URL` 即可。

### 启动

macOS Homebrew 启动 PostgreSQL：

```bash
brew services start postgresql@16
```

```bash
cd server
export DATABASE_URL='postgres://orders:orders@localhost:5432/online_orders?sslmode=disable'
export JWT_SECRET='dev-secret-change-me'
export ADMIN_USERNAME='admin'
export ADMIN_PASSWORD='admin123'
export CORS_ORIGINS='http://localhost:5173,http://127.0.0.1:5173'

go run ./cmd/api
```

首次启动会自动建表并写入：
- 6 个分类、20 道菜、10 张桌台
- 店铺设置
- 商家账号：`ADMIN_USERNAME` / `ADMIN_PASSWORD`（默认 `admin` / `admin123`）

> 注意：已存在同名账号时不会覆盖密码。修改 `ADMIN_PASSWORD` 后如需重置，请先删除 `staff_users` 中对应记录；完整的员工账号管理在 v0.4。

健康检查：

```bash
curl http://localhost:8080/api/v1/health
```

### 构建二进制

```bash
cd server
go build -trimpath -ldflags="-s -w" -o bin/api ./cmd/api
./bin/api -version
```

### Docker

`Dockerfile`、`docker-compose.yml`、`.env.example` 已预留。当前环境 Docker Hub 拉取受限，**部署阶段再验证**。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HTTP_ADDR` | `:8080` | 监听地址 |
| `DATABASE_URL` | `postgres://orders:orders@localhost:5432/online_orders?sslmode=disable` | PostgreSQL DSN |
| `JWT_SECRET` | `dev-secret-change-me` | 生产必须替换 |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | 逗号分隔，`*` 允许全部 |
| `ADMIN_USERNAME` | `admin` | 初始管理员 |
| `ADMIN_PASSWORD` | `admin123` | 初始密码，生产必须替换 |
| `PAYMENT_MODE` | `mock` | `mock` 或 `wechat`（占位） |
| `WECHAT_APPID` | 空 | 小程序 AppID，微信登录用 |
| `WECHAT_SECRET` | 空 | 小程序 Secret，微信登录用 |

本地开发可直接复制 `.env`：

```bash
cp .env.example .env
# 填入 WECHAT_APPID / WECHAT_SECRET，然后重启服务
```

启动日志会明确打印 `wechat login enabled` 或 `wechat login disabled`。

## API 文档

完整接口、示例、错误码见：

- [`docs/API.md`](../docs/API.md)
- [`docs/SCHEMA.md`](../docs/SCHEMA.md)
- [`ROADMAP.md`](../ROADMAP.md)

## 测试

```bash
cd server
go test ./...
go vet ./...

# 启动 PostgreSQL 和 API 后，可跑完整接口冒烟：
./scripts/smoke.sh
```

`scripts/smoke.sh` 覆盖登录、建桌、开台、下单、接单、上菜、结账、清台、先付、服务呼叫，并自动清理测试桌台。

当前测试覆盖：

- 规格解析与校验（必选 / 单选 / 多选上限 / 未知选项）
- 账单计算（排除取消订单、已付/未付）
- 付款时机解析
- 模拟支付三种结果
- JWT 签发与校验

数据库层面的集成测试留到前端接入阶段，配合 PostgreSQL 运行完整下单流程。

## 目录结构

```text
server/
├── cmd/api/                 入口
├── internal/
│   ├── api/                 HTTP 路由、中间件、公开/商家接口、SSE
│   ├── auth/                JWT
│   ├── config/              环境变量
│   ├── database/            pgx 连接与迁移
│   │   └── migrations/      SQL 迁移
│   ├── domain/              领域模型、状态常量、错误
│   ├── events/              进程内事件 Hub
│   ├── payment/             支付抽象 + mock + 微信占位
│   └── store/               数据访问与业务规则
├── Dockerfile
├── docker-compose.yml
├── Makefile
└── .env.example
```

## 关键设计

### 金额

所有金额字段使用 `*_cents` / `*Cents`，单位为分。前端当前使用元，接入时统一在适配层转换。

### 规格快照

下单时服务端根据 `dishId + optionIds`：

1. 读取菜品和规格定义
2. 校验必选、单选、多选上限、选项归属
3. 计算单价与总价
4. 把选中的规格名称和价格差快照写入 `order_items.options`

后续菜品改价或改规格不影响历史订单。

### 会话与账单

- `table_sessions` 表示一次开台
- 同一桌台最多一个 `status <> 'closed'` 的会话
- `orders.round` 表示第几轮加菜
- 账单金额实时由未取消订单汇总
- 清台前必须结清

### 状态机

```text
订单：pending_pay -> pending_accept -> cooking -> served
                    \-> cancelled
支付：unpaid -> paid -> refunded
会话：ordering -> dining -> settling -> closed
```

## 当前限制

- 前端核心流程已接入 API；WebSocket 实时刷新、跨会话历史订单已完成
- 没有真实微信支付；微信 Provider 为占位，当前为后端 mock 支付
- 微信登录需要配置 `WECHAT_APPID` / `WECHAT_SECRET`，未配置时前端回退游客身份
- WebSocket token 放在查询参数，生产环境需使用 WSS 并做日志脱敏
- 没有菜品图片上传；目前接受 `imageUrl`
- 没有员工角色细分（目前只有 admin 种子账号，登录态已接入）
- SSE 是进程内 Hub，多实例部署需要 Redis pub/sub
- Docker 配置未在当前环境验证
- 未做限流、审计、备份、监控
- 未做顾客身份鉴权；知道 sessionId 即可读取账单

这些都在 [`ROADMAP.md`](../ROADMAP.md) 中有对应阶段。
