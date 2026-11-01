# 数据库设计

数据库：PostgreSQL 16+

迁移文件：`server/internal/database/migrations/001_init.sql`

服务启动时自动执行未应用的迁移，并记录到 `schema_migrations`。

## 金额与时间

- 所有金额字段以**分**存储（`bigint` / `*_cents`），例如 `3800` = ¥38.00
- 时间统一使用 `timestamptz`
- 订单号来自 PostgreSQL 序列 `order_no_seq`，格式 `桌号-序号`，例如 `A03-0001`

## 表结构

### schema_migrations

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| version | text PK | 迁移文件名 |
| applied_at | timestamptz | 执行时间 |

### store_settings

单店配置，固定 `id = 1`。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | integer PK | 固定 1 |
| name | text | 店名 |
| slogan | text | 标语 |
| notice | text | 公告 |
| business_hours | text | 营业时间 |
| phone | text | 电话 |
| address | text | 地址 |
| pay_timing | text | `prepay` / `postpay` / `both` |
| service_call_enabled | boolean | 是否允许呼叫 |
| updated_at | timestamptz | 更新时间 |

### customers

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | text PK | `cus_xxx` |
| openid | text UNIQUE | 微信小程序 openid |
| device_id | text UNIQUE | H5 游客设备 ID |
| nickname | text | 昵称 |
| avatar_url | text | 头像 |
| created_at | timestamptz | 创建时间 |
| last_login_at | timestamptz | 最近登录 |

同一顾客通过 openid（小程序）或 device_id（H5）复用身份。

### staff_users

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | text PK | `staff_xxx` |
| username | text UNIQUE | 登录名 |
| password_hash | text | bcrypt |
| name | text | 显示名 |
| role | text | `admin` / `manager` / `staff` |
| created_at | timestamptz | 创建时间 |

当前只提供 admin 种子账号，角色细分在路线图 v0.4。

### categories

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | text PK | `c1`、`c_xxx` |
| name | text | 分类名 |
| icon | text | emoji |
| sort | integer | 排序，越小越前 |

### dishes

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | text PK | `d1` 或 `d_xxx` |
| category_id | text FK -> categories | 分类 |
| name | text | 菜品名 |
| description | text | 描述 |
| price_cents | bigint | 基础价，分 |
| image_url | text | 图片 URL，可为空 |
| emoji | text | 无图片时的图标 |
| color | text | 无图片时卡片底色 |
| tags | jsonb | 字符串数组 |
| spec_groups | jsonb | 规格组数组 |
| status | text | `on` / `off` |
| sold_out | boolean | 售罄 |
| sort | integer | 分类内排序 |
| created_at / updated_at | timestamptz | 时间 |

索引：`(category_id, sort)`

#### spec_groups JSON

```json
[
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
]
```

- `type`：`single` | `multi`
- `max`：多选上限，`0` 表示不限
- 服务端下单时重新校验并计算价格

### dining_tables

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| no | text PK | 桌号，如 `A01` |
| seats | integer | 座位数 |
| zone | text | 区域 |
| created_at | timestamptz | 创建时间 |

桌台删除不级联删除历史会话和订单；进行中的会话会阻止删除。

### table_sessions

一次开台 / 用餐会话。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | text PK | `s_xxx` |
| table_no | text | 桌号 |
| status | text | `ordering` / `dining` / `settling` / `closed` |
| pay_timing | text | `prepay` / `postpay` |
| pay_method | text | `none` / `wechat` / `cash` |
| opened_at | timestamptz | 开台时间 |
| settled_at | timestamptz | 结清时间 |
| closed_at | timestamptz | 清台时间 |

关键索引：

```sql
CREATE UNIQUE INDEX one_active_session_per_table
ON table_sessions(table_no) WHERE status <> 'closed';
```

保证同一桌台最多一个进行中的会话。

### orders

每一轮下单 / 加菜。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | text PK | `o_xxx` |
| order_no | text UNIQUE | `A03-0001` |
| session_id | text FK -> table_sessions | 会话 |
| table_no | text | 冗余桌号，便于查询 |
| round | integer | 第几轮 |
| item_total_cents | bigint | 订单总额，分 |
| note | text | 整单备注 |
| status | text | 见状态机 |
| pay_status | text | `unpaid` / `paid` / `refunded` |
| pay_timing | text | `prepay` / `postpay` |
| pay_method | text | `none` / `wechat` / `cash` |
| created_at | timestamptz | 下单时间 |
| paid_at | timestamptz | 支付时间 |
| cooking_at | timestamptz | 开始制作 |
| served_at | timestamptz | 上菜时间 |
| cancelled_at | timestamptz | 取消时间 |
| cancel_reason | text | 取消原因 |
| customer_id | text FK -> customers | 下单顾客，可空（兼容旧数据） |

索引：

- `(session_id, round)`
- `(status, created_at)`
- `(table_no, created_at)`

### order_items

订单明细快照，菜品改价不影响历史订单。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | bigserial PK | 自增 |
| order_id | text FK -> orders | 订单 |
| dish_id | text | 菜品 ID |
| name | text | 下单时菜名 |
| image_url | text | 下单时图片 |
| emoji | text | 下单时图标 |
| unit_price_cents | bigint | 单价（含规格加价） |
| qty | integer | 数量 |
| options | jsonb | 规格快照 |
| note | text | 单品备注 |
| amount_cents | bigint | 小计 |

#### options JSON

```json
[
  {
    "groupId": "g_portion",
    "groupName": "份量",
    "optionId": "o_large",
    "optionName": "大份",
    "priceDeltaCents": 1000
  }
]
```

### service_calls

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | text PK | `call_xxx` |
| table_no | text | 桌号 |
| session_id | text FK -> table_sessions | 会话 |
| type | text | `service` / `checkout` |
| note | text | 备注 |
| status | text | `pending` / `done` |
| created_at | timestamptz | 创建时间 |
| done_at | timestamptz | 处理时间 |

索引：`(status, created_at)`

### payments

支付流水。当前 mock 模式也写入，便于后续对账。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | text PK | `pay_xxx` |
| order_id | text FK -> orders | 单轮支付，可空 |
| session_id | text FK -> table_sessions | 整桌支付，可空 |
| provider | text | `wechat` / `cash` / `alipay` |
| amount_cents | bigint | 金额 |
| status | text | `created` / `paid` / `failed` / `refunded` |
| transaction_id | text | 第三方交易号 / mock 号 |
| raw | jsonb | 原始回调，预留 |
| created_at | timestamptz | 创建时间 |
| paid_at | timestamptz | 支付时间 |

索引：`order_id`、`session_id`

### order_no_seq

全局订单号序列。每轮下单 `nextval` 后格式化为 `桌号-四位序号`。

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

## 设计决策

1. **金额用分**：避免浮点误差，便于支付对接。
2. **订单明细快照**：菜名、图片、规格、单价写入订单明细，后续改菜不影响历史。
3. **服务端计价**：客户端只传菜品和选项 ID，金额完全由服务端计算。
4. **部分唯一索引**：数据库层保证一桌一个进行中会话，避免并发开台。
5. **桌台删除不级联**：保留历史会话和订单，删除前检查是否使用中。
6. **支付流水独立表**：先 mock 也可对账，真实支付接入只需补齐 provider 与回调。
7. **软状态而非软删除**：订单和会话通过状态表达生命周期，便于查询和统计。

## 后续迁移方向

- `store_id` 多租户字段（多店 / SaaS）
- `staff_store` 关联与角色权限
- 菜品图片对象存储字段与 CDN
- 支付回调原始报文、退款单表
- 审计日志表
- 库存 / 沽清记录
- 会员、优惠、发票
