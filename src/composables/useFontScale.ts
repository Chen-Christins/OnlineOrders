import { ref } from 'vue'

export type FontScale = 'standard' | 'large' | 'xlarge'

export const FONT_SCALE_KEY = 'xiaoman_font_scale_v1'

export const fontScaleOptions: Array<{
  value: FontScale
  label: string
  hint: string
}> = [
  { value: 'standard', label: '标准', hint: '默认' },
  { value: 'large', label: '大', hint: '+12%' },
  { value: 'xlarge', label: '特大', hint: '+24%' },
]

const SCALE_MAP: Record<FontScale, number> = {
  standard: 1,
  large: 1.12,
  xlarge: 1.24,
}

const fontScale = ref<FontScale>('standard')

export function readFontScale(): FontScale {
  try {
    const stored = uni.getStorageSync(FONT_SCALE_KEY)
    if (stored === 'large' || stored === 'xlarge' || stored === 'standard') {
      return stored
    }
  } catch (error) {
    console.warn('[font] 读取字号设置失败', error)
  }
  return 'standard'
}

export function applyFontScale(scale: FontScale): void {
  fontScale.value = scale
  // #ifdef H5
  document.documentElement.style.setProperty(
    '--font-scale',
    String(SCALE_MAP[scale]),
  )
  // #endif
}

export function setFontScale(scale: FontScale): void {
  applyFontScale(scale)
  try {
    uni.setStorageSync(FONT_SCALE_KEY, scale)
  } catch (error) {
    console.warn('[font] 保存字号设置失败', error)
  }
}

export function initFontScale(): void {
  applyFontScale(readFontScale())
}

export function useFontScale() {
  return {
    fontScale,
    options: fontScaleOptions,
    setFontScale,
  }
}
