import { createSSRApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { initDb } from '@/services/db'
import { initFontScale } from '@/composables/useFontScale'

export function createApp() {
  initDb()
  initFontScale()
  const app = createSSRApp(App)
  app.use(createPinia())
  return { app }
}
