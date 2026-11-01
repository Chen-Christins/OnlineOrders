import { ref } from 'vue'
import { apiRequest, errorMessage } from '@/services/api'
import { USE_API } from '@/services/runtimeConfig'
import {
  clearCustomerSession,
  getCustomerProvider,
  getCustomerToken,
  getCustomerUser,
  setCustomerSession,
  type CustomerProvider,
} from '@/services/token'
import type { Customer } from '@/types'

const DEVICE_KEY = 'xiaoman_customer_device_v1'

interface CustomerLoginResponse {
  token: string
  customer: Customer
}

export const customerUser = ref<Customer | null>(getCustomerUser())
export const customerProvider = ref<CustomerProvider | ''>(getCustomerProvider())
export const customerLoginError = ref('')

let pending: Promise<CustomerProvider> | null = null

function syncState(): void {
  customerUser.value = getCustomerUser()
  customerProvider.value = getCustomerProvider()
}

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

async function guestLogin(): Promise<CustomerProvider> {
  const result = await apiRequest<CustomerLoginResponse>('/auth/guest', {
    method: 'POST',
    body: { deviceId: getDeviceId() },
    auth: 'none',
  })
  setCustomerSession(result.token, result.customer, 'guest')
  syncState()
  return 'guest'
}

/**
 * 保证顾客已有身份：
 * - 微信小程序：静默 uni.login -> /auth/wechat
 * - 微信登录未配置/失败：回退到设备游客身份
 * - H5：设备游客身份
 *
 * 小程序即使之前是游客身份，也会在配置好微信登录后尝试升级。
 */
export async function ensureCustomerSession(
  force = false,
): Promise<CustomerProvider> {
  if (!USE_API) return 'guest'
  if (pending) return pending

  pending = (async (): Promise<CustomerProvider> => {
    const existingToken = getCustomerToken()
    const existingProvider = getCustomerProvider()

    // #ifdef MP-WEIXIN
    if (!force && existingToken && existingProvider === 'wechat') {
      syncState()
      return 'wechat'
    }
    try {
      const code = await wechatLoginCode()
      const result = await apiRequest<CustomerLoginResponse>('/auth/wechat', {
        method: 'POST',
        body: { code },
        auth: 'none',
      })
      setCustomerSession(result.token, result.customer, 'wechat')
      customerLoginError.value = ''
      syncState()
      return 'wechat'
    } catch (error) {
      customerLoginError.value = errorMessage(error, '微信登录失败')
      console.warn('[customer] 微信登录失败，尝试游客身份', error)
      if (existingToken) {
        syncState()
        return existingProvider === 'wechat' ? 'wechat' : 'guest'
      }
    }
    // #endif

    if (!force && existingToken) {
      syncState()
      return existingProvider === 'wechat' ? 'wechat' : 'guest'
    }

    if (force) {
      clearCustomerSession()
      syncState()
    }
    return guestLogin()
  })()

  try {
    return await pending
  } finally {
    pending = null
  }
}


export async function updateCustomerProfile(
  nickname: string,
  avatarUrl: string,
): Promise<Customer> {
  await ensureCustomerSession()
  const customer = await apiRequest<Customer>('/me/profile', {
    method: 'PUT',
    body: { nickname: nickname.trim(), avatarUrl },
  })
  const provider: CustomerProvider =
    customerProvider.value === 'wechat' ? 'wechat' : 'guest'
  setCustomerSession(getCustomerToken(), customer, provider)
  syncState()
  return customer
}
