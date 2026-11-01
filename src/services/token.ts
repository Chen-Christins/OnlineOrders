import type { StaffUser } from '@/types'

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
