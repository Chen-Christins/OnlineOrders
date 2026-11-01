# API 文档

Base URL：`http://localhost:8080/api/v1`

所有金额单位为**分**（`int64`），前端接入时自行转换为元。

## 统一响应

成功：

```json
{
  "data": {}
}
```

失败：

```json
{
  "error": {
    "code": "bad_request",
    "message": "缺少桌号"
  }
}
```

| HTTP | code | 场景 |
| --- | --- | --- |
| 400 | `bad_request` | 参数错误、规格未选、请求体为空 |
| 401 | `unauthorized` / `invalid_credentials` | 未登录、Token 过期、账号密码错误 |
| 402 | `payment_failed` | 模拟支付失败 / 取消 |
| 404 | `not_found` | 资源不存在 |
| 409 | `conflict` | 状态冲突、桌台占用、未结账、重复桌号 |
| 500 | `internal_error` | 服务端异常 |

## 鉴权

商家接口需要：

```http
Authorization: Bearer <token>
```

### 登录

```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "username": "admin",
  "password": "admin123"
}
```

响应：

```json
{
  "data": {
    "token": "eyJ...",
    "user": {
      "id": "staff_xxx",
      "username": "admin",
      "name": "店长",
      "role": "admin"
    }
  }
}
```

Token 有效期 12 小时。

### 顾客游客登录（H5）

```http
POST /api/v1/auth/guest
Content-Type: application/json

{ "deviceId": "dev_xxx" }
```

响应：

```json
{
  "data": {
    "token": "eyJ...",
    "customer": {
      "id": "cus_xxx",
      "nickname": "",
      "avatarUrl": "",
      "createdAt": "..."
    }
  }
}
```

同一 `deviceId` 会复用同一个顾客身份。

### 微信小程序登录

```http
POST /api/v1/auth/wechat
Content-Type: application/json

{ "code": "wx.login 返回的 code" }
```

后端调用微信 `jscode2session` 换 openid，按 openid 复用顾客身份。

- 未配置 `WECHAT_APPID` / `WECHAT_SECRET` 时返回 503 `wechat_not_configured`
- 前端会回退到游客身份

### 当前顾客

```http
GET /api/v1/me
Authorization: Bearer <customer_token>
```

### 我的历史订单

```http
GET /api/v1/me/orders
Authorization: Bearer <customer_token>
```

返回该顾客在所有桌台会话中下过的订单（含明细），按时间倒序。

### 更新头像昵称

```http
PUT /api/v1/me/profile
Authorization: Bearer <customer_token>
Content-Type: application/json

{
  "nickname": "小王",
  "avatarUrl": "data:image/jpeg;base64,... 或 https://..."
}
```

微信从 2022 年起不再允许静默获取真实头像/昵称，小程序端需要使用
`<button open-type="chooseAvatar">` 和 `<input type="nickname">` 让用户主动填写。

当前演示版头像保存为 base64 文本，正式环境建议改为对象存储 URL。

---

## 顾客接口

### 店铺配置

```http
GET /api/v1/store
```

```json
{
  "data": {
    "name": "小满食堂",
    "slogan": "好好吃饭，慢慢生活",
    "notice": "本店所有菜品现点现做...",
    "businessHours": "10:30 - 21:30",
    "phone": "0571-8888 6666",
    "address": "杭州市西湖区文三路 88 号 1 层",
    "payTiming": "both",
    "serviceCallEnabled": true
  }
}
```

`payTiming`：`prepay` | `postpay` | `both`

### 菜单

```http
GET /api/v1/menu
```

```json
{
  "data": {
    "store": {},
    "categories": [
      { "id": "c1", "name": "招牌推荐", "icon": "🔥", "sort": 1 }
    ],
    "dishes": [
      {
        "id": "d1",
        "categoryId": "c1",
        "name": "招牌红烧肉",
        "description": "五花肉慢炖两小时...",
        "priceCents": 3800,
        "imageUrl": "",
        "emoji": "🍖",
        "color": "#FDE7E1",
        "tags": ["招牌", "下饭"],
        "specGroups": [
          {
            "id": "g_portion",
            "name": "份量",
            "type": "single",
            "required": true,
            "max": 1,
            "options": [
              { "id": "o_small", "name": "小份", "priceDeltaCents": 0 },
              { "id": "o_large", "name": "大份", "priceDeltaCents": 1000 }
            ]
          }
        ],
        "status": "on",
        "soldOut": false,
        "sort": 1
      }
    ]
  }
}
```

### 桌台列表（顾客端）

```http
GET /api/v1/tables
```

```json
{
  "data": [
    { "no": "A01", "seats": 2, "zone": "大厅", "active": false },
    { "no": "A02", "seats": 4, "zone": "大厅", "active": true }
  ]
}
```

### 开台 / 加入会话

```http
POST /api/v1/sessions
Content-Type: application/json

{
  "tableNo": "A03",
  "payTiming": "postpay"
}
```

- `payTiming` 可选；为空时使用店铺设置。
- 如果该桌已有进行中的会话，直接返回已有会话。
- 同一桌台并发开台由数据库部分唯一索引兜底。

响应 `SessionDetail`：

```json
{
  "data": {
    "session": {
      "id": "s_xxx",
      "tableNo": "A03",
      "status": "ordering",
      "payTiming": "postpay",
      "payMethod": "none",
      "openedAt": "2026-11-02T10:00:00Z"
    },
    "orders": [],
    "bill": {
      "totalCents": 0,
      "paidCents": 0,
      "unpaidCents": 0
    }
  }
}
```

### 查询桌台进行中的会话

```http
GET /api/v1/sessions/active?tableNo=A03
```

- 返回 `SessionDetail`
- 该桌没有进行中的会话时返回 404
- 桌面确认页用它展示当前消费，不会提前开台

### 会话详情 / 本桌账单

```http
GET /api/v1/sessions/{id}
```

返回同上的 `SessionDetail`，`orders` 按轮次排序。

### 下单 / 加菜

```http
POST /api/v1/sessions/{id}/orders
Content-Type: application/json

{
  "items": [
    {
      "dishId": "d1",
      "qty": 1,
      "optionIds": ["o_large"],
      "note": "少盐"
    },
    {
      "dishId": "d13",
      "qty": 2,
      "optionIds": []
    }
  ],
  "note": "米饭晚一点上",
  "payTiming": "postpay"
}
```

规则：

- 客户端只传 `dishId` 和 `optionIds`，**价格由服务端计算**
- 必选规格未选会返回 400
- 单选规格只能选一个
- 多选规格不能超过 `max`（`max=0` 表示不限）
- 菜品下架或售罄返回 409
- 同一会话已有订单时，付款时机沿用会话设置，忽略本次 `payTiming`

响应：`Order`

```json
{
  "data": {
    "id": "o_xxx",
    "orderNo": "A03-0001",
    "sessionId": "s_xxx",
    "tableNo": "A03",
    "round": 1,
    "items": [
      {
        "dishId": "d1",
        "name": "招牌红烧肉",
        "imageUrl": "",
        "emoji": "🍖",
        "unitPriceCents": 4800,
        "qty": 1,
        "options": [
          {
            "groupId": "g_portion",
            "groupName": "份量",
            "optionId": "o_large",
            "optionName": "大份",
            "priceDeltaCents": 1000
          }
        ],
        "note": "少盐",
        "amountCents": 4800
      }
    ],
    "itemTotalCents": 5400,
    "note": "米饭晚一点上",
    "status": "pending_accept",
    "payStatus": "unpaid",
    "payTiming": "postpay",
    "payMethod": "none",
    "createdAt": "2026-11-02T10:01:00Z"
  }
}
```

### 订单详情

```http
GET /api/v1/orders/{id}
```

### 单轮先付

```http
POST /api/v1/orders/{id}/pay
Content-Type: application/json

{
  "method": "wechat",
  "outcome": "success"
}
```

- `outcome`：`success` | `fail` | `cancel`，仅 mock 模式使用
- 真实微信支付时，这里应改为创建支付单并返回调起参数
- 失败返回 402

响应：

```json
{
  "data": {
    "order": {},
    "payment": {
      "success": true,
      "transactionId": "MOCK_wechat_20261102100200",
      "message": "支付成功"
    }
  }
}
```

### 整桌结账（顾客在线支付）

```http
POST /api/v1/sessions/{id}/pay
Content-Type: application/json

{
  "method": "wechat",
  "outcome": "success"
}
```

结清本桌所有未付订单，会话进入 `settling`，等待商家清台。

### 顾客取消订单

```http
POST /api/v1/orders/{id}/cancel
```

仅允许 `pending_pay` / `pending_accept`。

### 呼叫服务员 / 请求结账

```http
POST /api/v1/service-calls
Content-Type: application/json

{
  "sessionId": "s_xxx",
  "type": "service",
  "note": "需要两套餐具"
}
```

`type`：`service` | `checkout`

同一会话同类型的 pending 呼叫会去重。

### 顾客实时事件（SSE）

```http
GET /api/v1/events?sessionId=s_xxx
```

或：

```http
GET /api/v1/events?tableNo=A03
```

事件格式：

```text
event: order.updated
data: {"type":"order.updated","sessionId":"s_xxx","tableNo":"A03","orderId":"o_xxx","status":"cooking","at":"2026-11-02T10:03:00Z"}
```

### 顾客 WebSocket

```text
ws://localhost:8080/api/v1/ws?scope=session&sessionId=s_xxx&token=<customer_token>
```

### 商家 WebSocket

```text
ws://localhost:8080/api/v1/ws?scope=admin&token=<staff_token>
```

消息为 JSON 事件，与 SSE 事件结构一致：

```json
{
  "type": "order.updated",
  "sessionId": "s_xxx",
  "tableNo": "A03",
  "orderId": "o_xxx",
  "status": "cooking",
  "at": "2026-11-02T10:03:00Z"
}
```

- 客户端连接建立后会先收到 `{"type":"connected"}`
- 服务端每 20 秒发送 WebSocket ping
- H5 / 小程序均可使用 `uni.connectSocket`
- 当前 token 通过查询参数传递，生产环境请使用 `wss://` 并注意日志脱敏
- 断线重连由前端处理，同时保留低频轮询兜底

事件类型：

- `session.opened`
- `session.updated`
- `order.created`
- `order.updated`
- `service_call.created`
- `service_call.done`
- `table.updated`
- `table.deleted`

---

## 商家接口

### 工作台

```http
GET /api/v1/admin/dashboard
Authorization: Bearer <token>
```

```json
{
  "data": {
    "revenueCents": 0,
    "todayOrders": 0,
    "pendingAccept": 0,
    "cooking": 0,
    "activeTables": 0,
    "settlingTables": 0,
    "unpaidCents": 0,
    "pendingCalls": 0
  }
}
```

### 桌台看板

```http
GET /api/v1/admin/tables
```

返回桌台 + 当前会话 + 账单：

```json
{
  "data": [
    {
      "no": "A02",
      "seats": 4,
      "zone": "大厅",
      "session": {
        "id": "s_xxx",
        "tableNo": "A02",
        "status": "dining",
        "payTiming": "postpay",
        "payMethod": "none",
        "openedAt": "2026-11-02T09:00:00Z"
      },
      "bill": {
        "totalCents": 10600,
        "paidCents": 0,
        "unpaidCents": 10600
      }
    }
  ]
}
```

### 开台

```http
POST /api/v1/admin/tables/{no}/open
```

### 新增桌台

```http
POST /api/v1/admin/tables
Content-Type: application/json

{ "no": "C01", "seats": 6, "zone": "包间" }
```

### 编辑桌台

```http
PUT /api/v1/admin/tables/{no}
Content-Type: application/json

{ "no": "C02", "seats": 6, "zone": "包间" }
```

- 使用中的桌台不能改桌号，只能改座位/区域
- 桌号修改会同步更新历史会话和订单的桌号

### 删除桌台

```http
DELETE /api/v1/admin/tables/{no}
```

使用中的桌台不能删除。

### 订单队列

```http
GET /api/v1/admin/orders?status=pending_accept
```

`status`：`pending_accept` | `cooking` | `served` | `cancelled` | `all`

响应为 `Order` 数组，包含完整明细。

### 接单

```http
POST /api/v1/admin/orders/{id}/accept
```

`pending_accept -> cooking`

### 上菜

```http
POST /api/v1/admin/orders/{id}/serve
```

`cooking -> served`

### 拒单

```http
POST /api/v1/admin/orders/{id}/reject
Content-Type: application/json

{ "reason": "菜品售罄" }
```

已支付订单会标记 `refunded`（当前为状态标记，真实退款在 v0.3 接入）。

### 现金结账

```http
POST /api/v1/admin/sessions/{id}/settle
```

把本桌未付订单标记为现金支付，会话进入 `settling`。

### 清台

```http
POST /api/v1/admin/sessions/{id}/close
```

本桌存在未结账金额时返回 409。

### 菜品管理

```http
GET    /api/v1/admin/dishes
POST   /api/v1/admin/dishes
PUT    /api/v1/admin/dishes/{id}
DELETE /api/v1/admin/dishes/{id}
POST   /api/v1/admin/dishes/{id}/toggle-online
POST   /api/v1/admin/dishes/{id}/toggle-soldout
```

菜品请求体：

```json
{
  "categoryId": "c1",
  "name": "招牌红烧肉",
  "description": "五花肉慢炖两小时",
  "priceCents": 3800,
  "imageUrl": "https://cdn.example.com/dish.jpg",
  "emoji": "🍖",
  "color": "#FDE7E1",
  "tags": ["招牌", "下饭"],
  "specGroups": [
    {
      "id": "g_portion",
      "name": "份量",
      "type": "single",
      "required": true,
      "max": 1,
      "options": [
        { "id": "o_small", "name": "小份", "priceDeltaCents": 0 },
        { "id": "o_large", "name": "大份", "priceDeltaCents": 1000 }
      ]
    }
  ],
  "status": "on",
  "soldOut": false,
  "sort": 1
}
```

`imageUrl` 当前只接受 URL；图片上传在 v0.4 接入对象存储。

### 分类管理

```http
GET    /api/v1/admin/categories
POST   /api/v1/admin/categories
PUT    /api/v1/admin/categories/{id}
DELETE /api/v1/admin/categories/{id}
```

```json
{ "name": "甜品", "icon": "🍰", "sort": 7 }
```

分类下仍有菜品时不能删除。

### 服务呼叫

```http
GET  /api/v1/admin/service-calls?status=pending
POST /api/v1/admin/service-calls/{id}/done
```

### 店铺设置

```http
GET /api/v1/admin/settings
PUT /api/v1/admin/settings
```

请求体同 `StoreConfig`。

### 商家实时事件（SSE）

```http
GET /api/v1/admin/events
Authorization: Bearer <token>
```

返回所有事件。

---

## 典型联调流程

### 1. 顾客下单（后付）

```bash
BASE=http://localhost:8080/api/v1

curl -s "$BASE/menu"
curl -s "$BASE/tables"

SESSION=$(curl -s -X POST "$BASE/sessions" \
  -H 'Content-Type: application/json' \
  -d '{"tableNo":"A03"}' | jq -r '.data.session.id')

curl -s -X POST "$BASE/sessions/$SESSION/orders" \
  -H 'Content-Type: application/json' \
  -d '{
    "items":[{"dishId":"d1","qty":1,"optionIds":["o_large"]}],
    "note":"少盐",
    "payTiming":"postpay"
  }'
```

### 2. 商家登录并接单

```bash
TOKEN=$(curl -s -X POST "$BASE/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin123"}' | jq -r '.data.token')

curl -s "$BASE/admin/orders?status=pending_accept" \
  -H "Authorization: Bearer $TOKEN"

ORDER=<上一步返回的订单 id>

curl -s -X POST "$BASE/admin/orders/$ORDER/accept" \
  -H "Authorization: Bearer $TOKEN"

curl -s -X POST "$BASE/admin/orders/$ORDER/serve" \
  -H "Authorization: Bearer $TOKEN"
```

### 3. 结账并清台

```bash
curl -s -X POST "$BASE/admin/sessions/$SESSION/settle" \
  -H "Authorization: Bearer $TOKEN"

curl -s -X POST "$BASE/admin/sessions/$SESSION/close" \
  -H "Authorization: Bearer $TOKEN"
```

### 4. 先付流程

```bash
ORDER=$(curl -s -X POST "$BASE/sessions/$SESSION/orders" \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"dishId":"d18","qty":1,"optionIds":["o_less"]}],"payTiming":"prepay"}' \
  | jq -r '.data.id')

curl -s -X POST "$BASE/orders/$ORDER/pay" \
  -H 'Content-Type: application/json' \
  -d '{"method":"wechat","outcome":"success"}'
```

## 状态机

```text
订单：
  pending_pay -> pending_accept -> cooking -> served
  pending_pay / pending_accept / cooking -> cancelled

支付：
  unpaid -> paid -> refunded

会话：
  ordering -> dining -> settling -> closed
```

约束：

- 只有 `pending_pay` 支付成功后进入 `pending_accept`
- 只有 `pending_accept` 可接单
- 只有 `cooking` 可上菜
- 已上菜不能拒单
- 清台前必须结清
- 同一桌台只有一个未关闭会话
