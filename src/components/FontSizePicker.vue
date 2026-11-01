<script setup lang="ts">
import { useFontScale } from '@/composables/useFontScale'

const { fontScale, options, setFontScale } = useFontScale()
</script>

<template>
  <view class="font-picker">
    <view class="font-options">
      <view
        v-for="option in options"
        :key="option.value"
        class="font-option"
        :class="{ active: fontScale === option.value }"
        @tap="setFontScale(option.value)"
      >
        <text class="font-preview" :class="`font-preview--${option.value}`">
          A
        </text>
        <view class="font-copy">
          <view class="font-label">{{ option.label }}</view>
          <view class="font-hint">{{ option.hint }}</view>
        </view>
      </view>
    </view>
    <view class="font-tip">仅调整文字大小，不影响布局；设置保存在本机。</view>
  </view>
</template>

<style lang="scss" scoped>
.font-options {
  display: flex;
  gap: 14rpx;
}

.font-option {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  padding: 16rpx 10rpx;
  border-radius: 18rpx;
  border: 2rpx solid $line;
  background: #fbf8f5;
}

.font-option.active {
  border-color: $brand;
  background: $brand-soft;
}

.font-preview {
  color: $text;
  font-weight: 700;
  line-height: 1;
}

.font-preview--standard {
  font-size: 30rpx;
}

.font-preview--large {
  font-size: 36rpx;
}

.font-preview--xlarge {
  font-size: 42rpx;
}

.font-option.active .font-preview {
  color: $brand;
}

.font-copy {
  display: flex;
  flex-direction: column;
  gap: 2rpx;
}

.font-label {
  font-size: 24rpx;
  font-weight: 700;
  color: $text-2;
}

.font-option.active .font-label {
  color: $brand;
}

.font-hint {
  font-size: 18rpx;
  color: $muted;
}

.font-tip {
  margin-top: 14rpx;
  font-size: 19rpx;
  color: $muted;
  line-height: 1.5;
}
</style>
