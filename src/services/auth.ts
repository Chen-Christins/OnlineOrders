import { apiRequest } from '@/services/api'
import { USE_API } from '@/services/runtimeConfig'
import {
  clearAuthSession,
  getAuthToken,
  getAuthUser,
  setAuthSession,
} from '@/services/token'
import type { StaffUser } from '@/types'

interface LoginResponse {
  token: string
  user: StaffUser
}

export async function staffLogin(
  username: string,
  password: string,
): Promise<StaffUser> {
  const result = await apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { username, password },
  })
  setAuthSession(result.token, result.user)
  return result.user
}

export function staffLogout(): void {
  clearAuthSession()
  uni.reLaunch({ url: '/pages-merchant/login/login' })
}

export function hasStaffToken(): boolean {
  return !!getAuthToken()
}

export function currentStaff(): StaffUser | null {
  return getAuthUser()
}

export function requireStaff(): boolean {
  if (!USE_API || hasStaffToken()) return true
  uni.redirectTo({ url: '/pages-merchant/login/login' })
  return false
}
