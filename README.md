# 小满食堂 · 堂食扫码点餐

基于 **uni-app + Vue 3 + TypeScript** 的堂食扫码点餐系统，一套代码可构建 **微信小程序** 和 **H5**。包含顾客点餐端与商家管理端，默认使用 Go + PostgreSQL 后端，也保留无需后端的本地演示模式。

## 功能

### 顾客端
- 微信小程序静默登录（`uni.login` + `code2session`）；H5 自动游客身份
- 微信头像/昵称需用户主动设置（微信已不允许静默获取）
- 扫码 / 选择桌号进入，自动开台或加入本桌进行中的用餐
- 分类菜单、菜品规格 / 加料、单品备注、整单备注
- 规格弹窗实时展示已选规格；点餐页购物车浮层可直接查看菜品、规格、备注和改数量
- 购物车、数量修改、下单轮次
- 下单先付 / 餐后结账（由商家设置，或顾客自选）
- 模拟微信支付（成功 / 失败 / 取消），支付宝占位
- 本桌账单：多轮加菜合并、已付 / 待付金额
- 订单进度、跨会话历史订单
- 呼叫服务员、请求到桌结账
- WebSocket 实时刷新（小程序 / H5）

### 商家端
- 工作台：今日营业额、待接单、使用中桌台、待收金额、服务呼叫
- 桌台看板：空闲 / 就餐中 / 待结账，开台、查看账单、现金结账、清台，可进入桌台管理增删改
- 接单台：待接单 / 制作中 / 已上菜 / 已取消，接单、拒单、上菜
- 服务呼叫队列：一键标记已处理
- 菜品管理：上下架、售罄、规格组 / 加料编辑、菜品图片上传
- 分类管理、店铺设置、付款时机、桌台增删改、重置演示数据

## 技术栈

| 项 | 说明 |
| --- | --- |
| uni-app | `3.0.0-5030420261029002`（Vue 3） |
| Vue | 3.5 + `<script setup>` + TypeScript |
| 状态管理 | Pinia |
| 构建 | Vite 5 |
| 样式 | SCSS + rpx + 设计令牌 |
| 前端数据 | 默认 Go API；可切换本地 mock |
| 后端 | Go 1.26 + `net/http` + PostgreSQL + pgx |
| 后端能力 | JWT、SSE、服务端计价、支付抽象 |
| 测试 | vue-tsc + Playwright（mock + API）+ Go 单元测试 |

## 快速开始

环境要求：

- Node.js 18+（开发使用 Node 24）
- Go 1.26+
- PostgreSQL 16+

前端默认使用 Go API。先启动数据库和后端：

```bash
# macOS Homebrew（如果尚未安装）
brew install postgresql@16
brew services start postgresql@16
```


```bash
# 创建数据库和账号（首次）
psql -d postgres -c "CREATE ROLE orders LOGIN PASSWORD 'orders';"
createdb -O orders online_orders

cd server
export DATABASE_URL='postgres://orders:orders@localhost:5432/online_orders?sslmode=disable'
export JWT_SECRET='dev-secret-change-me'
go run ./cmd/api
```

后端启动后自动建表并写入菜单、桌台和 `admin/admin123` 账号。

再启动前端：

```bash
npm install
npm run dev:h5
```

- 顾客端：<http://localhost:5173/>
- 商家端：<http://localhost:5173/#/pages-merchant/dashboard/dashboard>
- 商家账号：`admin` / `admin123`

### 只用前端演示（不启动后端）

```bash
npm run dev:h5:mock
```

mock 模式使用 localStorage 和内置示例数据，适合没有数据库时快速看界面。

## 前后端对接

- 默认 `VITE_USE_API=true`，接口地址 `VITE_API_BASE_URL`，默认 `http://localhost:8080/api/v1`
- 请求封装：`src/services/api.ts`
- 数据适配：`src/services/apiAdapters.ts`（金额分 ↔ 元）
- 前端缓存与加载：`src/services/apiData.ts`
- 统一业务门面：`src/services/appService.ts`（API / mock 自动切换）
- 商家登录态：`src/services/auth.ts`
- 顾客身份：`src/services/customerAuth.ts`（微信授权/游客）
- 实时通道：`src/services/realtime.ts`（WebSocket）
- 商家登录页：`src/pages-merchant/login/login.vue`

切换 mock：

```bash
# .env
VITE_USE_API=false
```

小程序开发者工具需要勾选「不校验合法域名」，或把 API 换成已备案的 HTTPS 域名。

## Go 后端（v0.1）

后端代码在 `server/`，技术栈为 Go 1.26 + PostgreSQL。当前前端已完成核心 API 接入（v0.2 核心），可回退 mock。

- 后端说明：`server/README.md`
- 接口文档：`docs/API.md`
- 数据库设计：`docs/SCHEMA.md`
- 路线图：`ROADMAP.md`

Docker 配置已预留在 `server/docker-compose.yml`，部署阶段再验证。

### 微信小程序

1. 打开 `src/manifest.json`，把 `mp-weixin.appid` 从 `touristappid` 换成你的小程序 AppID。
2. 开发模式：

```bash
npm run dev:mp-weixin
```

3. 微信开发者工具导入 `dist/dev/mp-weixin`。
4. 生产构建：

```bash
npm run build:mp-weixin
```

导入 `dist/build/mp-weixin`。没有 AppID 时可继续使用 `touristappid` 测试模式，但无法使用真实微信支付。

## 演示流程

API 模式（默认）使用 PostgreSQL 共享数据，多台设备可同时操作同一桌。

1. 顾客端选择 **A03** 桌 → 开始点餐。
2. 点「招牌红烧肉」选大份，或点「宫保鸡丁」选辣度；再点主食「米饭」。
3. 购物车填写备注 → 去下单 → 选择「餐后结账」→ 提交订单。
4. 商家端首次进入会跳转登录，使用 `admin/admin123`。
5. 商家端工作台出现 A03 待接单 → 接单 → 接单台标记已上菜。
6. 顾客端订单详情约 2 秒内同步为「菜品已上齐」。
7. 商家端桌台 → A03「结账」（模拟现金）→「清台」，桌台回到空闲。
8. 换 A05 体验「下单先付」：提交后进入收银台 → 模拟支付成功。
9. 顾客端订单详情点「呼叫服务员」，商家端「服务」页收到呼叫。
10. 菜单 → 分类管理 / 菜品编辑 / 店铺设置可修改全部数据。

mock 模式（`npm run dev:h5:mock`）仍保留之前的 A02 / B01 演示订单和「重置演示数据」。

## 桌号 / 扫码

### H5

打开带桌号的链接：

```text
http://localhost:5173/#/pages/index/index?tableNo=A03
```

首页会读取 `tableNo` 并自动进入桌号确认页。

### 微信小程序

- 小程序内「扫码」按钮调用 `uni.scanCode`，支持扫描包含以下内容的二维码：
  - 纯桌号：`A03`
  - URL：`https://example.com/#/pages/index/index?tableNo=A03`
- 正式桌码建议由后端调用微信 `wxacode.getUnlimited` 生成小程序码，`scene` 传 `A03`（本项目同时兼容 `scene=A03` 和 `scene=tableNo=A03`）。

生成小程序码需要后端持有 `access_token`，不要在小程序端直接调用。

## 数据与多人协作

API 模式（默认）：

- 菜品、桌台、会话、订单、账单、服务呼叫全部存 PostgreSQL
- 顾客端和商家端可跨设备协作，同一桌多人扫码会合并到同一个桌台会话
- 商家端和顾客端使用 WebSocket 实时刷新，断线自动重连，并保留 15 秒兜底轮询
- 顾客身份：小程序走微信 openid，H5 走设备游客 ID
- 购物车仍保存在本机，不跨设备同步

mock 模式：

- 数据保存在 `uni.setStorageSync`，只适合同一浏览器演示
- `src/mock/seed.ts` 和 `src/services/db.ts` 保留给离线演示与 Playwright mock 测试

## H5 字号

H5 端支持应用内切换字号：

- 顾客端：「我的 → 字体大小」
- 商家端：「店铺设置 → 字体大小」
- 三档：标准 / 大（+12%）/ 特大（+24%）
- 设置保存在本机，刷新后保留；只缩放文字，不改变图片、间距和布局
- 同时已去掉 `user-scalable=no`，H5 可以正常双指缩放

实现方式：仅 H5 构建时，PostCSS 会把 `font-size: Nrpx` 转成 `calc(Nrpx * var(--font-scale, 1))`，再通过根节点 CSS 变量切换比例。小程序端不注入这段逻辑，继续使用微信自身的字体缩放能力。

## 支付说明

当前支付为 **模拟支付**，不会发生真实扣款：

- API 模式：Go 后端 `payment.Provider` 处理，支持成功 / 失败 / 取消
- mock 模式：前端 `createMockProvider` 模拟
- 微信支付真实接入步骤见 [`src/services/payment/README.md`](src/services/payment/README.md) 与 `server/README.md`
- 支付宝入口已展示但标记「即将开放」

真实收款必须满足：

1. 企业主体小程序 + 微信支付商户号
2. 后端使用商户私钥调用微信支付 v3 JSAPI 下单
3. 小程序端用返回的签名参数调用 `uni.requestPayment`
4. 后端接收支付回调、验签、幂等更新订单

**私钥和 APIv3 密钥只能放在服务端。**

## 目录结构

```text
src/
├── pages/                 顾客端
│   ├── index/             首页 / 扫码入口
│   ├── table/confirm      确认桌号
│   ├── menu/              点餐菜单 + 规格
│   ├── cart/              购物车
│   ├── order/             确认、收银台、详情、历史
│   ├── session/           本桌账单
│   └── mine/              我的 / 重置演示数据
├── pages-merchant/        商家端分包
│   ├── dashboard/         工作台
│   ├── tables/            桌台看板
│   ├── orders/            接单台
│   ├── service/           服务呼叫
│   ├── dishes/            菜品管理
│   ├── dish-edit/         菜品编辑（含规格）
│   ├── categories/        分类管理
│   ├── settings/          店铺设置
│   └── login/             商家登录
├── components/            菜品卡、规格弹窗、购物车栏、商家导航
├── stores/cart.ts         购物车状态
├── composables/           页面轮询同步、H5 字号缩放等组合式函数
├── utils/                 金额、时间、ID 格式化、图片压缩
├── services/
│   ├── api.ts             HTTP 客户端 + 错误处理
│   ├── apiAdapters.ts     后端 DTO ↔ 前端模型（分/元、日期）
│   ├── apiData.ts         API 数据加载与缓存
│   ├── apiSessionService.ts / apiOrderService.ts / apiAdminService.ts
│   ├── appService.ts      API / mock 统一业务门面
│   ├── auth.ts            商家登录态
│   ├── db.ts              本地缓存 / mock 数据
│   ├── sessionService.ts  mock：开台 / 账单 / 结账 / 清台 / 呼叫
│   ├── orderService.ts    mock：下单 / 支付 / 接单 / 上菜 / 拒单
│   ├── adminService.ts    mock：菜品、分类、桌台、店铺设置
│   └── payment/           前端 mock 支付 + 接入手册
├── mock/seed.ts           示例菜品、桌台、订单
├── types/                 数据模型与状态文案
├── styles/                全局样式
└── static/                静态资源（favicon 等）

scripts/
├── smoke.mjs              顾客 + 商家主流程冒烟
└── smoke-admin.mjs        后台管理冒烟

server/                    Go 后端 v0.1
├── cmd/api/               入口
├── internal/              API / store / auth / payment / events
├── Dockerfile
└── docker-compose.yml

docs/
├── API.md                 接口文档
└── SCHEMA.md              数据库设计

ROADMAP.md                 版本路线图
```

## 常用命令

```bash
npm run dev:h5           # H5 开发，默认使用 Go API
npm run dev:h5:mock      # H5 开发，使用本地 mock 数据
npm run dev:mp-weixin    # 微信小程序开发构建
npm run build:h5         # H5 生产构建
npm run build:mp-weixin  # 微信小程序生产构建
npm run type-check       # TypeScript / Vue 模板类型检查

# API 模式（需后端运行）
npm run smoke:api        # 顾客 + 商家完整链路
npm run smoke:api:admin  # 菜品 / 分类 / 桌台 / 登录 / 退出
npm run smoke:realtime   # 顾客身份 / WebSocket / 历史订单

# mock 模式（需先 npm run dev:h5:mock）
npm run smoke
npm run smoke:admin

cd server && go test ./...    # 后端单元测试
cd server && go vet ./...     # 后端静态检查
cd server && go build -o bin/api ./cmd/api
```

`smoke:api` 覆盖登录、开台、下单、接单、上菜、结账、清台、服务呼叫和先付支付；`smoke:api:admin` 覆盖菜品编辑、分类增删、桌台增删改和退出登录。

## 已知限制

- 商家端已有 JWT 登录，但只有初始 admin 账号，没有员工角色细分
- 支付为模拟（前端 mock + 后端 mock），支付宝未接入
- WebSocket 鉴权 token 放在查询参数中，生产环境应使用 WSS 并注意日志脱敏
- 微信登录需要后端配置 `WECHAT_APPID` / `WECHAT_SECRET`；未配置时小程序回退游客身份
- 后端会自动读取 `server/.env`；配置方式：
  ```bash
  cp server/.env.example server/.env
  # 编辑 WECHAT_APPID / WECHAT_SECRET 后重启后端
  ```
- 菜品图片在 API 模式会保存为 base64 文本；正式环境应改为对象存储并保存 URL
- Docker 配置未在当前环境验证
- 无优惠、会员、发票、后厨 KDS、打印
- H5 字体大小设置不作用于小程序端；小程序请使用微信系统字体缩放
- 无后厨 KDS、打印小票、优惠券、会员、发票、退款审核
- 微信小程序扫码依赖真机或开发者工具模拟

## 后续路线

完整版本计划见 [`ROADMAP.md`](ROADMAP.md)。

1. **v0.2 前端接入**：已完成（API + 顾客/商家登录 + WebSocket + 跨会话历史）
2. **v0.3 真实支付**：微信登录、JSAPI 支付、回调、退款、对账
3. **v0.4 生产化**：对象存储、RBAC、审计、备份、监控、Docker 部署、备案
4. **v0.5 实时增强**：Redis pub/sub、WebSocket、后厨 KDS、打印
5. **v0.6 多店与支付宝**：多租户、会员、支付宝支付
