import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

/**
 * H5 字号缩放：
 * 只在 H5 构建时把 font-size: 28rpx 转成
 * font-size: calc(28rpx * var(--font-scale, 1))。
 * 这样切换字号时只影响文字，不影响布局尺寸。
 */
function fontScalePostcssPlugin() {
  return {
    postcssPlugin: 'uni-h5-font-scale',
    Declaration(decl: any) {
      if (decl.prop !== 'font-size') return
      const value = String(decl.value).trim()
      if (!/^\d*\.?\d+(rpx|rem|px)$/.test(value)) return
      decl.value = `calc(${value} * var(--font-scale, 1))`
    },
  }
}

const isH5 = process.env.UNI_PLATFORM === 'h5'

export default defineConfig({
  plugins: [uni()],
  css: {
    postcss: {
      plugins: isH5 ? [fontScalePostcssPlugin()] : [],
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
