<script setup lang="ts">
import { formatPrice } from '@/utils/format'

const props = defineProps<{
  count: number
  total: number
  label?: string
}>()

const emit = defineEmits<{
  (e: 'action'): void
  (e: 'open'): void
}>()

function handleAction() {
  if (props.count <= 0) return
  emit('action')
}

function handleOpen() {
  if (props.count <= 0) return
  emit('open')
}
</script>

<template>
  <view class="cart-bar">
    <view class="cart-left" @tap="handleOpen">
      <view class="cart-icon">
        🛒
        <view v-if="count > 0" class="cart-count">{{ count }}</view>
      </view>
      <view class="cart-total">
        <text class="total-label">合计</text>
        <text class="price">{{ formatPrice(total) }}</text>
        <text v-if="count > 0" class="cart-hint">查看 ›</text>
      </view>
    </view>
    <view
      class="cart-action"
      :class="{ 'cart-action--disabled': count <= 0 }"
      @tap="handleAction"
    >
      {{ label || '去结算' }}
    </view>
  </view>
</template>

<style lang="scss" scoped>
.cart-bar {
  position: fixed;
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom) + 20rpx);
  transform: translateX(-50%);
  width: calc(100% - 40rpx);
  max-width: 690rpx;
  height: 108rpx;
  background: rgba(43, 33, 28, 0.94);
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  padding: 0 14rpx 0 28rpx;
  z-index: 40;
  box-shadow: 0 16rpx 40rpx rgba(43, 33, 28, 0.25);
}

.cart-left {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  height: 100%;
}

.cart-icon {
  position: relative;
  font-size: 42rpx;
  width: 68rpx;
  text-align: center;
  flex-shrink: 0;
}

.cart-count {
  position: absolute;
  top: -14rpx;
  right: -2rpx;
  min-width: 32rpx;
  height: 32rpx;
  padding: 0 6rpx;
  border-radius: 999rpx;
  background: $brand;
  color: #fff;
  font-size: 18rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.cart-total {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 12rpx;
}

.cart-hint {
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.5);
  flex-shrink: 0;
}

.total-label {
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.6);
}

.cart-total .price {
  color: #fff;
  font-size: 38rpx;
}

.cart-action {
  height: 80rpx;
  padding: 0 38rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  font-size: 28rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.cart-action--disabled {
  opacity: 0.45;
}
</style>
