import type { Customer, StaffUser } from '@/types'

export const TOKEN_KEY = 'xiaoman_staff_token_v1'
export const USER_KEY = 'xiaoman_staff_user_v1'

export function getAuthToken(): string {
  try {
    return String(uni.getStorageSync(TOKEN_KEY) || '')
  } catch (error) {
    console.warn('[auth] 读取 token 失败', error)
    return ''
  }
}

export function getAuthUser(): StaffUser | null {
  try {
    const raw = uni.getStorageSync(USER_KEY)
    if (!raw) return null
    return typeof raw === 'string' ? (JSON.parse(raw) as StaffUser) : (raw as StaffUser)
  } catch (error) {
    console.warn('[auth] 读取用户失败', error)
    return null
  }
}

export function setAuthSession(token: string, user: StaffUser): void {
  try {
    uni.setStorageSync(TOKEN_KEY, token)
    uni.setStorageSync(USER_KEY, JSON.stringify(user))
  } catch (error) {
    console.warn('[auth] 保存登录态失败', error)
  }
}

export function clearAuthSession(): void {
  try {
    uni.removeStorageSync(TOKEN_KEY)
    uni.removeStorageSync(USER_KEY)
  } catch (error) {
    console.warn('[auth] 清理登录态失败', error)
  }
}


export const CUSTOMER_TOKEN_KEY = 'xiaoman_customer_token_v1'
export const CUSTOMER_USER_KEY = 'xiaoman_customer_user_v1'
export const CUSTOMER_PROVIDER_KEY = 'xiaoman_customer_provider_v1'

export type CustomerProvider = 'wechat' | 'guest'

export function getCustomerToken(): string {
  try {
    return String(uni.getStorageSync(CUSTOMER_TOKEN_KEY) || '')
  } catch (error) {
    console.warn('[auth] 读取顾客 token 失败', error)
    return ''
  }
}

export function getCustomerUser(): Customer | null {
  try {
    const raw = uni.getStorageSync(CUSTOMER_USER_KEY)
    if (!raw) return null
    return typeof raw === 'string' ? (JSON.parse(raw) as Customer) : (raw as Customer)
  } catch (error) {
    console.warn('[auth] 读取顾客信息失败', error)
    return null
  }
}

export function setCustomerSession(
  token: string,
  customer: Customer,
  provider: CustomerProvider,
): void {
  try {
    uni.setStorageSync(CUSTOMER_TOKEN_KEY, token)
    uni.setStorageSync(CUSTOMER_USER_KEY, JSON.stringify(customer))
    uni.setStorageSync(CUSTOMER_PROVIDER_KEY, provider)
  } catch (error) {
    console.warn('[auth] 保存顾客登录态失败', error)
  }
}

export function getCustomerProvider(): CustomerProvider | '' {
  try {
    const value = String(uni.getStorageSync(CUSTOMER_PROVIDER_KEY) || '')
    return value === 'wechat' || value === 'guest' ? value : ''
  } catch (error) {
    console.warn('[auth] 读取顾客登录方式失败', error)
    return ''
  }
}

export function clearCustomerSession(): void {
  try {
    uni.removeStorageSync(CUSTOMER_TOKEN_KEY)
    uni.removeStorageSync(CUSTOMER_USER_KEY)
    uni.removeStorageSync(CUSTOMER_PROVIDER_KEY)
  } catch (error) {
    console.warn('[auth] 清理顾客登录态失败', error)
  }
}
