import {
  clearAuthSession,
  clearCustomerSession,
  getAuthToken,
  getCustomerToken,
} from '@/services/token'
import { API_BASE_URL } from '@/services/runtimeConfig'

export class ApiError extends Error {
  status: number
  code: string

  constructor(message: string, status = 0, code = 'network_error') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export type ApiAuthMode = 'auto' | 'staff' | 'customer' | 'none'

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  timeout?: number
  auth?: ApiAuthMode
}

export function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const authMode =
    options.auth ||
    (path.startsWith('/admin') || path.startsWith('/auth/login')
      ? 'staff'
      : 'customer')
  let token = ''
  if (authMode === 'staff') token = getAuthToken()
  else if (authMode === 'customer') token = getCustomerToken()
  else if (authMode === 'auto') token = getAuthToken() || getCustomerToken()

  const header: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (token) header.Authorization = `Bearer ${token}`

  return new Promise<T>((resolve, reject) => {
    uni.request({
      url: `${API_BASE_URL}${path}`,
      method: (options.method || 'GET') as any,
      data: options.body as any,
      header,
      timeout: options.timeout ?? 12000,
      success: (res) => {
        const status = Number(res.statusCode || 0)
        const body = res.data as any
        if (status >= 200 && status < 300) {
          resolve((body?.data ?? body) as T)
          return
        }
        if (status === 401) {
          if (authMode === 'staff') {
            clearAuthSession()
            try {
              const pages = getCurrentPages()
              const current = pages[pages.length - 1]?.route || ''
              if (
                current.startsWith('pages-merchant/') &&
                !current.includes('login')
              ) {
                uni.redirectTo({ url: '/pages-merchant/login/login' })
              }
            } catch (error) {
              console.warn('[api] 跳转登录失败', error)
            }
          } else if (authMode === 'customer') {
            clearCustomerSession()
          }
        }
        const message =
          body?.error?.message ||
          (typeof body === 'string' ? body : '') ||
          `请求失败（${status}）`
        reject(
          new ApiError(
            message,
            status,
            body?.error?.code || 'http_error',
          ),
        )
      },
      fail: (error) => {
        reject(new ApiError(error.errMsg || '网络连接失败', 0, 'network_error'))
      },
    })
  })
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

export function errorMessage(error: unknown, fallback = '操作失败'): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}
