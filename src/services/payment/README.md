# 真实支付接入手册

当前项目使用 `createMockProvider` 模拟支付，**不会产生真实扣款**。本文档说明如何把模拟支付替换为微信支付和支付宝。

> 安全底线：商户私钥、APIv3 密钥、微信 `access_token` 只能保存在后端，绝不能打进小程序或 H5 包。

## 现有抽象

```ts
// src/services/payment/index.ts
export interface PaymentProvider {
  id: 'wechat' | 'alipay'
  label: string
  available: boolean
  pay(request: PayRequest): Promise<PayResult>
}

export interface PayRequest {
  amount: number
  orderId?: string      // 单轮先付
  sessionId?: string    // 整桌后付
  method: 'wechat' | 'alipay'
}

export interface PayResult {
  success: boolean
  transactionId?: string
  message?: string
}
```

页面调用点：`src/pages/order/pay.vue`。

替换步骤：

1. 后端创建支付单成功后，前端调用真实 Provider。
2. Provider 内部调用 `uni.requestPayment` / `my.tradePay`。
3. 支付成功只代表客户端流程完成，**最终以服务端回调 / 主动查单结果为准**。
4. 前端拿到服务端确认结果后，再调用 `payOrder` / `settleSession` 更新本地状态。

## 一、微信支付（JSAPI / 小程序支付）

### 1. 准备材料

| 配置 | 说明 |
| --- | --- |
| 小程序 AppID | 企业主体，已开通微信支付 |
| 商户号 `mchid` | 微信支付商户平台 |
| 商户 API 证书序列号 | `serial_no` |
| 商户私钥 | `apiclient_key.pem`，仅后端 |
| APIv3 密钥 | 回调验签、解密，仅后端 |
| 支付回调地址 | 必须是 HTTPS 公网地址 |

### 2. 登录换 openid

小程序端：

```ts
const login = await uni.login({ provider: 'weixin' })
// login.code 发给后端
```

后端用 `code` 调用：

```text
POST https://api.weixin.qq.com/sns/jscode2session
  ?appid=APPID&secret=SECRET&js_code=CODE&grant_type=authorization_code
```

得到 `openid`，与当前用户 / 桌台会话绑定。

### 3. 后端下单

调用微信支付 v3：

```text
POST https://api.mch.weixin.qq.com/v3/pay/transactions/jsapi
```

请求要点：

```json
{
  "appid": "wx...",
  "mchid": "1900000000",
  "description": "小满食堂-A03-第1轮",
  "out_trade_no": "ORDER_OR_SESSION_ID",
  "notify_url": "https://api.example.com/api/pay/wechat/notify",
  "amount": { "total": 5100, "currency": "CNY" },
  "payer": { "openid": "o..." },
  "attach": "sessionId=A03_SESSION_ID"
}
```

- `amount.total` 单位是**分**
- `out_trade_no` 必须唯一，建议 `orderId` 或 `sessionId + 时间戳`
- 金额由后端根据数据库订单重新计算，不能信任前端传的金额

后端返回 `prepay_id` 后，再生成小程序调起支付参数：

```json
{
  "timeStamp": "1710000000",
  "nonceStr": "random",
  "package": "prepay_id=wx...",
  "signType": "RSA",
  "paySign": "base64-signature"
}
```

签名串：

```text
appId\n
timeStamp\n
nonceStr\n
package\n
```

使用商户私钥 SHA256withRSA 签名，Base64 输出。

### 4. 小程序端调起支付

```ts
export const wechatProvider: PaymentProvider = {
  id: 'wechat',
  label: '微信支付',
  available: true,
  async pay(request) {
    const prepay = await api.post('/api/pay/wechat/prepay', {
      orderId: request.orderId,
      sessionId: request.sessionId,
    })

    try {
      await uni.requestPayment({
        provider: 'wxpay',
        timeStamp: prepay.timeStamp,
        nonceStr: prepay.nonceStr,
        package: prepay.package,
        signType: prepay.signType,
        paySign: prepay.paySign,
      })
    } catch (error) {
      return { success: false, message: '用户取消支付' }
    }

    // 不要仅凭客户端成功就改单，轮询后端支付状态
    const status = await api.get(`/api/pay/status?outTradeNo=${prepay.outTradeNo}`)
    return status.paid
      ? { success: true, transactionId: status.transactionId }
      : { success: false, message: '支付结果确认中，请稍后刷新' }
  },
}
```

### 5. 支付回调

后端接收：

```text
POST /api/pay/wechat/notify
```

必须：

1. 验证 `Wechatpay-Signature`、`Wechatpay-Timestamp`、`Wechatpay-Nonce`、`Wechatpay-Serial`
2. 用 APIv3 密钥解密 `resource`
3. 校验 `out_trade_no`、金额、商户号
4. **幂等**更新订单：已支付则直接返回成功
5. 返回 HTTP 200 + `{"code":"SUCCESS","message":"成功"}`

回调可能重复、乱序，不能依赖回调到达顺序。

### 6. 主动查单

```text
GET https://api.mch.weixin.qq.com/v3/pay/transactions/out-trade-no/{out_trade_no}?mchid={mchid}
```

用于客户端支付后确认、回调丢失补偿、对账。

### 7. 退款

```text
POST https://api.mch.weixin.qq.com/v3/refund/domestic/refunds
```

本项目的「拒单 / 顾客取消」目前只把 `payStatus` 改成 `refunded`，真实接入时需：

1. 后端调用退款接口
2. 收到退款回调后更新退款状态
3. 记录退款单号、金额、原因，便于对账

## 二、支付宝（后续版本）

支付宝接入取决于运行端：

### 支付宝小程序

```ts
my.tradePay({
  tradeNO: tradeNo, // 后端 alipay.trade.create 返回
  success: (res) => {
    // res.resultCode === '9000' 表示成功
  },
})
```

### H5

后端调用 `alipay.trade.page.pay` 生成收银台表单，前端跳转支付宝页面，同步 `return_url` + 异步 `notify_url`。

### 后端流程

1. 使用应用私钥对 `alipay.trade.create` / `alipay.trade.page.pay` 参数签名
2. 校验支付宝异步通知签名（支付宝公钥）
3. 幂等更新订单
4. 处理退款 `alipay.trade.refund`

`src/services/payment/index.ts` 中已预留 `requestAlipay`。

## 三、建议的后端接口

```text
POST /api/auth/wechat/login          code -> openid + token
GET  /api/menu                       分类 + 菜品 + 规格
POST /api/sessions                   开台 / 加入本桌
GET  /api/sessions/:id               本桌会话 + 账单
POST /api/orders                     下单（后端计算金额）
POST /api/orders/:id/cancel          顾客取消
POST /api/orders/:id/accept          商家接单
POST /api/orders/:id/serve           上菜
POST /api/sessions/:id/settle        整桌结账
POST /api/sessions/:id/close         清台
POST /api/service-calls              呼叫服务员
POST /api/pay/wechat/prepay          微信下单
GET  /api/pay/status                 查询支付状态
POST /api/pay/wechat/notify          微信回调
POST /api/pay/alipay/notify          支付宝回调
```

## 四、金额与一致性

- 金额统一用**分**存整数，展示时除以 100；当前项目用元（浮点）便于演示，接后端时建议改为分。
- 下单、加菜、结账都要由后端重新计算总价，前端价格仅用于展示。
- 支付回调、退款回调、清台操作都要幂等。
- 先付模式下，支付成功才允许商家接单；后付模式下，清台前必须结清。
- 建议给 `out_trade_no` 建唯一索引，并记录第三方交易号。

## 五、联调清单

- [ ] 小程序 AppID 与商户号已绑定
- [ ] 商户私钥、APIv3 密钥只存在服务端环境变量
- [ ] 支付回调地址 HTTPS 可访问，验签通过
- [ ] 支付成功 / 失败 / 取消三种路径都有 UI
- [ ] 重复回调不会重复加钱或重复改状态
- [ ] 支付后主动查单兜底
- [ ] 退款有独立状态与记录
- [ ] 真机测试（开发者工具无法完整验证微信支付）
