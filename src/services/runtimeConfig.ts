export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1'
).replace(/\/+$/, '')

/**
 * 默认使用 Go 后端。
 * 需要回到本地演示数据时，在 .env 设置 VITE_USE_API=false。
 */
export const USE_API = (import.meta.env.VITE_USE_API ?? 'true') !== 'false'
