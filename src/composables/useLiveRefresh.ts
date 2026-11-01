import { onMounted, onUnmounted } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { initDb, refreshDb } from '@/services/db'

/**
 * 本地 mock 模式的“准实时”刷新：
 * 同一浏览器里顾客端和商家端共享 localStorage，
 * 定时比对 updatedAt 即可拿到另一端的改动。
 */
export function useLiveRefresh(interval = 2000) {
  let timer: ReturnType<typeof setInterval> | null = null

  const stop = () => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  const start = () => {
    initDb()
    refreshDb()
    stop()
    timer = setInterval(() => {
      refreshDb()
    }, interval)
  }

  onMounted(start)
  onShow(() => {
    start()
  })
  onHide(stop)
  onUnmounted(stop)

  return { refresh: refreshDb, start, stop }
}
