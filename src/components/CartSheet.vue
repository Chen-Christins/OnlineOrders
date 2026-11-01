<script setup lang="ts">
import { useCartStore } from '@/stores/cart'
import { formatPrice } from '@/utils/format'

defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'checkout'): void
}>()

const cart = useCartStore()

function removeItem(key: string) {
  cart.remove(key)
}

function clearCart() {
  uni.showModal({
    title: '清空购物车',
    content: '确定清空当前已选的全部菜品吗？',
    confirmColor: '#D94A3D',
    success: (res) => {
      if (res.confirm) cart.clear()
    },
  })
}

function checkout() {
  if (cart.isEmpty) return
  emit('checkout')
}
</script>

<template>
  <view v-if="visible" class="cart-sheet-root">
    <view class="cart-mask" @tap="emit('close')" />
    <view class="cart-sheet">
      <view class="cart-sheet-head">
        <view>
          <view class="cart-sheet-title">购物车</view>
          <view class="cart-sheet-sub">
            {{ cart.tableNo }} 桌 · {{ cart.count }} 件
          </view>
        </view>
        <view class="cart-head-actions">
          <view v-if="!cart.isEmpty" class="clear-btn" @tap="clearCart">
            清空
          </view>
          <view class="close-btn" @tap="emit('close')">✕</view>
        </view>
      </view>

      <view v-if="cart.isEmpty" class="cart-empty">
        <text class="empty-emoji">🛒</text>
        购物车还是空的，去挑几道菜吧
      </view>

      <scroll-view v-else scroll-y class="cart-sheet-body">
        <view v-for="item in cart.items" :key="item.key" class="cart-row">
          <view
            class="row-media"
            :style="item.image ? undefined : { background: item.color }"
          >
            <image
              v-if="item.image"
              :src="item.image"
              mode="aspectFill"
              class="row-image"
            />
            <template v-else>{{ item.emoji }}</template>
          </view>
          <view class="row-main">
            <view class="row-top">
              <text class="row-name ellipsis">{{ item.name }}</text>
              <text class="row-remove" @tap="removeItem(item.key)">删除</text>
            </view>
            <view v-if="item.options.length" class="row-options">
              {{
                item.options
                  .map((option) => `${option.groupName}：${option.optionName}`)
                  .join(' · ')
              }}
            </view>
            <view v-if="item.note" class="row-note">备注：{{ item.note }}</view>
            <view class="row-foot">
              <text class="row-price">
                ¥{{ formatPrice(item.unitPrice * item.qty) }}
              </text>
              <view class="qty">
                <view class="qty-btn" @tap="cart.changeQty(item.key, -1)">−</view>
                <text class="qty-value">{{ item.qty }}</text>
                <view class="qty-btn plus" @tap="cart.changeQty(item.key, 1)">
                  ＋
                </view>
              </view>
            </view>
          </view>
        </view>
      </scroll-view>

      <view v-if="!cart.isEmpty" class="cart-sheet-foot">
        <view class="foot-total">
          <text class="foot-label">合计</text>
          <text class="price">{{ formatPrice(cart.total) }}</text>
        </view>
        <view class="checkout-btn" @tap="checkout">去结算</view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.cart-sheet-root {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 70;
}

.cart-mask {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(30, 18, 12, 0.45);
}

.cart-sheet {
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 100%;
  max-width: 750rpx;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  background: $card;
  border-radius: 40rpx 40rpx 0 0;
  padding: 30rpx 28rpx calc(env(safe-area-inset-bottom) + 24rpx);
}

.cart-sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-shrink: 0;
}

.cart-sheet-title {
  font-size: 34rpx;
  font-weight: 800;
}

.cart-sheet-sub {
  margin-top: 2rpx;
  font-size: 21rpx;
  color: $muted;
}

.cart-head-actions {
  display: flex;
  align-items: center;
  gap: 14rpx;
}

.clear-btn {
  height: 52rpx;
  padding: 0 18rpx;
  border-radius: 999rpx;
  background: #f6f1ed;
  color: $muted;
  font-size: 21rpx;
  display: flex;
  align-items: center;
}

.close-btn {
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: $muted;
  font-size: 30rpx;
}

.cart-sheet-body {
  flex: 1;
  min-height: 0;
  max-height: 52vh;
  margin-top: 18rpx;
}

.cart-row {
  display: flex;
  gap: 18rpx;
  padding: 18rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.cart-row:last-child {
  border-bottom: none;
}

.row-media {
  width: 104rpx;
  height: 104rpx;
  border-radius: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 50rpx;
  flex-shrink: 0;
  overflow: hidden;
}

.row-image {
  width: 100%;
  height: 100%;
}

.row-main {
  flex: 1;
  min-width: 0;
}

.row-top {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.row-name {
  flex: 1;
  min-width: 0;
  font-size: 27rpx;
  font-weight: 700;
}

.row-remove {
  flex-shrink: 0;
  font-size: 20rpx;
  color: $muted;
}

.row-options {
  margin-top: 4rpx;
  font-size: 21rpx;
  color: $muted;
  line-height: 1.4;
}

.row-note {
  margin-top: 3rpx;
  font-size: 20rpx;
  color: $brand;
}

.row-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10rpx;
}

.row-price {
  font-size: 26rpx;
  font-weight: 700;
}

.qty {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.qty-btn {
  width: 50rpx;
  height: 50rpx;
  border-radius: 50%;
  background: #f4efeb;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
}

.qty-btn.plus {
  background: $brand;
  color: #fff;
}

.qty-value {
  min-width: 30rpx;
  text-align: center;
  font-size: 25rpx;
  font-weight: 700;
}

.cart-sheet-foot {
  display: flex;
  align-items: center;
  gap: 20rpx;
  flex-shrink: 0;
  padding-top: 20rpx;
  margin-top: 8rpx;
  border-top: 2rpx solid $line;
}

.foot-total {
  flex: 1;
  display: flex;
  align-items: baseline;
  gap: 10rpx;
}

.foot-label {
  font-size: 22rpx;
  color: $muted;
}

.foot-total .price {
  font-size: 38rpx;
}

.checkout-btn {
  height: 84rpx;
  padding: 0 46rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  font-size: 27rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 10rpx 24rpx rgba(232, 85, 45, 0.24);
}

.cart-empty {
  padding: 70rpx 20rpx;
  text-align: center;
  font-size: 24rpx;
  color: $muted;
}

/* H5 下使用居中弹窗 */
/* #ifdef H5 */
.cart-sheet {
  top: 50%;
  bottom: auto;
  transform: translate(-50%, -50%);
  width: 680px;
  max-width: calc(100vw - 48px);
  max-height: 84vh;
  border-radius: 32rpx;
  padding: 30rpx 32rpx 24rpx;
}

.cart-sheet-body {
  max-height: 50vh;
}
/* #endif */
</style>
