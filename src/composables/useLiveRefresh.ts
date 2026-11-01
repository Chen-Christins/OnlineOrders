import { onMounted, onUnmounted } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { initDb } from '@/services/db'

type Loader = () => Promise<unknown> | unknown

/**
 * 页面数据刷新：
 * - 进入页面立即执行一次
 * - 定时执行 loader
 * - 页面重新显示时恢复轮询
 *
 * 真实数据模式下 loader 调用 API；mock 模式下 loader 内部刷新本地存储缓存。
 */
export function useLiveRefresh(interval = 2000, loader?: Loader) {
  let timer: ReturnType<typeof setInterval> | null = null
  let running = false

  const stop = () => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  const run = async () => {
    if (!loader || running) return
    running = true
    try {
      await loader()
    } catch (error) {
      console.warn('[refresh] 数据刷新失败', error)
    } finally {
      running = false
    }
  }

  const start = () => {
    initDb()
    stop()
    if (!loader) return
    void run()
    timer = setInterval(() => {
      void run()
    }, interval)
  }

  onMounted(start)
  onShow(() => {
    start()
  })
  onHide(stop)
  onUnmounted(stop)

  return { refresh: run, start, stop }
}
