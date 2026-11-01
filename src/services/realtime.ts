import { API_BASE_URL } from '@/services/runtimeConfig'
import { getAuthToken, getCustomerToken } from '@/services/token'
import { ensureCustomerSession } from '@/services/customerAuth'

export type RealtimeScope = 'admin' | 'session'

export interface RealtimeEvent {
  type: string
  sessionId?: string
  tableNo?: string
  orderId?: string
  status?: string
  at?: string
}

export interface RealtimeHandlers {
  onOpen?: () => void
  onEvent?: (event: RealtimeEvent) => void
  onClose?: () => void
}

export interface RealtimeConnection {
  close: () => void
}

function wsBaseURL(): string {
  return API_BASE_URL.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:')
}

function tokenFor(scope: RealtimeScope): string {
  return scope === 'admin' ? getAuthToken() : getCustomerToken()
}

export async function connectRealtime(
  scope: RealtimeScope,
  sessionId: string,
  handlers: RealtimeHandlers,
): Promise<RealtimeConnection | null> {
  if (scope === 'session') {
    if (!sessionId) return null
    if (!getCustomerToken()) {
      try {
        await ensureCustomerSession()
      } catch (error) {
        console.warn('[realtime] 顾客身份初始化失败', error)
      }
    }
  }

  let closed = false
  let task: any = null
  let retry = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectScheduled = false

  const buildURL = (): string => {
    const token = tokenFor(scope)
    if (!token) return ''
    let query = `scope=${encodeURIComponent(scope)}&token=${encodeURIComponent(token)}`
    if (scope === 'session') {
      query += `&sessionId=${encodeURIComponent(sessionId)}`
    }
    return `${wsBaseURL()}/ws?${query}`
  }

  const scheduleReconnect = () => {
    if (closed || reconnectScheduled) return
    reconnectScheduled = true
    const delay = Math.min(15000, 1000 * 2 ** retry)
    retry += 1
    retryTimer = setTimeout(() => {
      reconnectScheduled = false
      open()
    }, delay)
  }

  const open = () => {
    if (closed) return
    const url = buildURL()
    if (!url) {
      scheduleReconnect()
      return
    }
    task = uni.connectSocket({
      url,
      complete: () => undefined,
    } as any)

    task.onOpen(() => {
      retry = 0
      handlers.onOpen?.()
    })

    task.onMessage((message: any) => {
      const raw = message?.data
      if (typeof raw !== 'string') return
      try {
        const event = JSON.parse(raw) as RealtimeEvent
        if (event.type === 'connected') return
        handlers.onEvent?.(event)
      } catch (error) {
        console.warn('[realtime] 消息解析失败', error)
      }
    })

    task.onError(() => {
      try {
        task?.close?.({})
      } catch {
        scheduleReconnect()
      }
    })

    task.onClose(() => {
      handlers.onClose?.()
      scheduleReconnect()
    })
  }

  open()

  return {
    close() {
      closed = true
      if (retryTimer) clearTimeout(retryTimer)
      try {
        task?.close?.({})
      } catch {
        // ignore
      }
    },
  }
}
