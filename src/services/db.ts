import { reactive } from 'vue'
import type { Database } from '@/types'
import { createSeedDb, DB_SCHEMA_VERSION } from '@/mock/seed'
import { USE_API } from '@/services/runtimeConfig'

export const DB_KEY = 'xiaoman_orders_db_v1'
export const CART_KEY = 'xiaoman_orders_cart_v1'

function emptyDatabase(): Database {
  return {
    schemaVersion: DB_SCHEMA_VERSION,
    updatedAt: Date.now(),
    seq: 0,
    config: {
      name: '小满食堂',
      slogan: '好好吃饭，慢慢生活',
      notice: '',
      businessHours: '10:30 - 21:30',
      phone: '',
      address: '',
      payTiming: 'both',
      serviceCallEnabled: true,
    },
    categories: [],
    dishes: [],
    tables: [],
    sessions: [],
    orders: [],
    serviceCalls: [],
  }
}

export const db = reactive<Database>(
  USE_API ? emptyDatabase() : createSeedDb(),
)

let initialized = false

function readStored(): Database | null {
  try {
    const raw = uni.getStorageSync(DB_KEY)
    if (!raw) return null
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as Database) : (raw as Database)
    if (!parsed || typeof parsed !== 'object' || !parsed.config) return null
    if (parsed.schemaVersion !== DB_SCHEMA_VERSION) return null
    return parsed
  } catch (error) {
    console.warn('[db] 读取本地数据失败', error)
    return null
  }
}

export function initDb(): void {
  if (initialized) return
  if (USE_API) {
    initialized = true
    return
  }
  const stored = readStored()
  if (stored) {
    Object.assign(db, stored)
  } else {
    Object.assign(db, createSeedDb())
    persist()
  }
  initialized = true
}

export function persist(): void {
  if (USE_API) return
  db.updatedAt = Date.now()
  try {
    uni.setStorageSync(DB_KEY, JSON.stringify(db))
  } catch (error) {
    console.warn('[db] 保存本地数据失败', error)
    uni.showToast({ title: '本地存储写入失败', icon: 'none' })
  }
}

/** 读取其他标签页/页面写入的数据，返回是否发生了变化 */
export function refreshDb(): boolean {
  if (USE_API) return false
  if (!initialized) {
    initDb()
    return true
  }
  const stored = readStored()
  if (!stored) return false
  if (stored.updatedAt === db.updatedAt) return false
  Object.assign(db, stored)
  return true
}

export function mutate(fn: (data: Database) => void): void {
  initDb()
  fn(db)
  persist()
}

export function resetDb(): void {
  if (USE_API) {
    Object.assign(db, emptyDatabase())
    return
  }
  Object.assign(db, createSeedDb())
  persist()
  try {
    uni.removeStorageSync(CART_KEY)
  } catch (error) {
    console.warn('[db] 清理购物车失败', error)
  }
}
