import { apiRequest } from '@/services/api'
import { USE_API } from '@/services/runtimeConfig'
import {
  clearCustomerSession,
  getCustomerToken,
  setCustomerSession,
} from '@/services/token'
import type { Customer } from '@/types'

const DEVICE_KEY = 'xiaoman_customer_device_v1'

interface CustomerLoginResponse {
  token: string
  customer: Customer
}

let pending: Promise<void> | null = null

function getDeviceId(): string {
  try {
    const existing = String(uni.getStorageSync(DEVICE_KEY) || '')
    if (existing) return existing
    const next = `dev_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 12)}`
    uni.setStorageSync(DEVICE_KEY, next)
    return next
  } catch (error) {
    console.warn('[customer] 读取设备 ID 失败', error)
    return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
  }
}

function wechatLoginCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    uni.login({
      provider: 'weixin',
      success: (result) => {
        if (result.code) resolve(result.code)
        else reject(new Error('微信登录未返回 code'))
      },
      fail: reject,
    })
  })
}

async function guestLogin(): Promise<void> {
  const result = await apiRequest<CustomerLoginResponse>('/auth/guest', {
    method: 'POST',
    body: { deviceId: getDeviceId() },
    auth: 'none',
  })
  setCustomerSession(result.token, result.customer)
}

/**
 * 保证顾客已有身份：
 * - 微信小程序：静默 uni.login -> /auth/wechat
 * - 微信登录未配置/失败：回退到设备游客身份
 * - H5：设备游客身份
 */
export async function ensureCustomerSession(force = false): Promise<void> {
  if (!USE_API) return
  if (!force && getCustomerToken()) return
  if (pending) return pending

  pending = (async () => {
    if (force) clearCustomerSession()

    // #ifdef MP-WEIXIN
    try {
      const code = await wechatLoginCode()
      const result = await apiRequest<CustomerLoginResponse>('/auth/wechat', {
        method: 'POST',
        body: { code },
        auth: 'none',
      })
      setCustomerSession(result.token, result.customer)
      return
    } catch (error) {
      console.warn('[customer] 微信登录失败，回退游客身份', error)
    }
    // #endif

    await guestLogin()
  })()

  try {
    await pending
  } finally {
    pending = null
  }
}
