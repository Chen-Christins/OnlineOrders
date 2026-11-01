export type PayOutcome = 'success' | 'fail' | 'cancel'

export type PayMethodId = 'wechat' | 'alipay'

export interface PayRequest {
  amount: number
  orderId?: string
  sessionId?: string
  method: PayMethodId
}

export interface PayResult {
  success: boolean
  transactionId?: string
  message?: string
}

export interface PaymentProvider {
  id: PayMethodId
  label: string
  description: string
  available: boolean
  pay(request: PayRequest): Promise<PayResult>
}

export const payMethodOptions = [
  {
    id: 'wechat' as PayMethodId,
    label: '微信支付',
    description: '推荐使用，支付即时到账',
    icon: '💚',
    available: true,
  },
  {
    id: 'alipay' as PayMethodId,
    label: '支付宝',
    description: '即将开放，敬请期待',
    icon: '💙',
    available: false,
  },
]

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 本地演示支付。
 * 真实接入时替换为后端下单 + 微信/支付宝 SDK 调起，见 services/payment/README.md
 */
export function createMockProvider(
  method: PayMethodId,
  outcome: PayOutcome,
): PaymentProvider {
  const meta = payMethodOptions.find((item) => item.id === method)!
  return {
    id: method,
    label: meta.label,
    description: meta.description,
    available: meta.available,
    async pay(request: PayRequest): Promise<PayResult> {
      await wait(700)
      if (outcome === 'success') {
        return {
          success: true,
          transactionId: `MOCK_${method}_${Date.now().toString(36).toUpperCase()}`,
          message: '支付成功',
        }
      }
      if (outcome === 'cancel') {
        return { success: false, message: '已取消支付' }
      }
      return { success: false, message: '支付失败，请重试' }
    },
  }
}

/**
 * 真实微信支付接入位置（当前未启用）：
 *
 * 1. 后端调用微信支付 v3 JSAPI 下单，返回 prepay_id 与签名参数
 * 2. 小程序端调用 uni.requestPayment({ provider: 'wxpay', ... })
 * 3. 后端接收支付回调，校验签名并更新订单
 *
 * 注意：纯前端 + 本地 mock 无法真实收款，需要 AppID、商户号和后端签名服务。
 */
export async function requestWechatPay(_request: PayRequest): Promise<PayResult> {
  return {
    success: false,
    message: '微信支付需接入后端，当前为演示模式',
  }
}

/**
 * 真实支付宝接入位置（后续版本）：
 * 支付宝小程序使用 my.tradePay，H5 使用支付宝收银台跳转。
 */
export async function requestAlipay(_request: PayRequest): Promise<PayResult> {
  return {
    success: false,
    message: '支付宝支付即将开放',
  }
}
