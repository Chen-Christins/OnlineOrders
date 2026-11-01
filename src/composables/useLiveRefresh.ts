import { onMounted, onUnmounted, watch } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { initDb } from '@/services/db'
import { USE_API } from '@/services/runtimeConfig'
import {
  connectRealtime,
  type RealtimeConnection,
  type RealtimeScope,
} from '@/services/realtime'

type Loader = () => Promise<unknown> | unknown

interface RealtimeOptions {
  scope: RealtimeScope
  getSessionId?: () => string
}

/**
 * 页面数据刷新：
 * - 进入页面立即执行一次
 * - 有 realtime 配置时使用 WebSocket，收到事件后重新拉取
 * - WebSocket 断线自动重连，同时保留 15 秒兜底轮询
 * - 没有 realtime 配置时按 interval 轮询
 */
export function useLiveRefresh(
  interval = 2000,
  loader?: Loader,
  realtime?: RealtimeOptions,
) {
  let timer: ReturnType<typeof setInterval> | null = null
  let eventTimer: ReturnType<typeof setTimeout> | null = null
  let running = false
  const activeRealtime = USE_API ? realtime : undefined
  let connection: RealtimeConnection | null = null
  let connectedSessionId = ''

  const stop = () => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    if (eventTimer) {
      clearTimeout(eventTimer)
      eventTimer = null
    }
    connection?.close()
    connection = null
    connectedSessionId = ''
  }

  const ensureRealtime = async () => {
    if (!activeRealtime) return
    if (activeRealtime.scope === 'admin') {
      if (connection) return
      connection = await connectRealtime('admin', '', {
        onEvent: scheduleRun,
      })
      return
    }

    const sessionId = activeRealtime.getSessionId?.() || ''
    if (!sessionId) return
    if (connection && connectedSessionId === sessionId) return

    connection?.close()
    const next = await connectRealtime('session', sessionId, {
      onEvent: scheduleRun,
    })
    connection = next
    connectedSessionId = sessionId
  }

  const run = async () => {
    if (!loader || running) return
    running = true
    try {
      await loader()
      await ensureRealtime()
    } catch (error) {
      console.warn('[refresh] 数据刷新失败', error)
    } finally {
      running = false
    }
  }

  function scheduleRun() {
    if (eventTimer) clearTimeout(eventTimer)
    eventTimer = setTimeout(() => {
      eventTimer = null
      void run()
    }, 250)
  }

  const start = () => {
    initDb()
    stop()
    if (!loader) return
    void run()
    const pollInterval = activeRealtime
      ? Math.max(interval, 15000)
      : realtime
        ? Math.min(interval, 2000)
        : interval
    timer = setInterval(() => {
      void run()
    }, pollInterval)
  }

  onMounted(start)
  onShow(() => {
    start()
  })
  onHide(stop)
  onUnmounted(stop)

  if (activeRealtime?.getSessionId) {
    watch(
      () => activeRealtime.getSessionId?.() || '',
      (sessionId) => {
        if (!sessionId || sessionId === connectedSessionId) return
        connection?.close()
        connection = null
        connectedSessionId = ''
        void ensureRealtime()
      },
      { flush: 'post' },
    )
  }

  return { refresh: run, start, stop }
}
