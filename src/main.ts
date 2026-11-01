import { createSSRApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { initDb } from '@/services/db'

export function createApp() {
  initDb()
  const app = createSSRApp(App)
  app.use(createPinia())
  return { app }
}
