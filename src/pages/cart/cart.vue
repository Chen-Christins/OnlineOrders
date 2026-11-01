<script setup lang="ts">
import { computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { useCartStore } from '@/stores/cart'
import { db } from '@/services/db'
import { formatPrice } from '@/utils/format'
import { SESSION_STATUS_LABEL } from '@/types'
import { loadSessionDetail } from '@/services/appService'

const cart = useCartStore()
const session = computed(() =>
  db.sessions.find((item) => item.id === cart.sessionId),
)

function removeItem(key: string) {
  uni.showModal({
    title: '移除菜品',
    content: '确定从购物车移除这道菜吗？',
    success: (res) => {
      if (res.confirm) cart.remove(key)
    },
  })
}

function goMenu() {
  if (!cart.tableNo) {
    uni.redirectTo({ url: '/pages/index/index' })
    return
  }
  uni.redirectTo({
    url: `/pages/menu/menu?tableNo=${encodeURIComponent(
      cart.tableNo,
    )}&sessionId=${cart.sessionId}`,
  })
}

async function checkout() {
  if (cart.isEmpty) {
    uni.showToast({ title: '购物车是空的', icon: 'none' })
    return
  }
  if (cart.sessionId) {
    try {
      await loadSessionDetail(cart.sessionId)
    } catch (error) {
      console.warn('[cart] 刷新会话失败', error)
    }
  }
  if (!session.value || session.value.status === 'closed') {
    uni.showToast({ title: '本桌已清台，请重新扫码', icon: 'none' })
    return
  }
  uni.navigateTo({
    url: `/pages/order/confirm?sessionId=${cart.sessionId}`,
  })
}

function onNoteInput(event: any) {
  cart.setNote(event.detail.value)
}

onLoad((query: any) => {
  const no = String(query?.tableNo || '')
    .trim()
    .toUpperCase()
  const sid = String(query?.sessionId || '')
  if (no && sid) {
    cart.bind(no, sid)
  }
  if (cart.sessionId) {
    loadSessionDetail(cart.sessionId).catch((error) => {
      console.warn('[cart] 加载会话失败', error)
    })
  }
})
</script>

<template>
  <view class="page customer-page cart-page">
    <view v-if="cart.isEmpty" class="card empty-card">
      <text class="empty-emoji">🛒</text>
      <view class="empty-title">购物车还是空的</view>
      <view class="small muted">去菜单挑几道喜欢的菜吧</view>
      <view class="btn btn-primary empty-btn" @tap="goMenu">去点餐</view>
    </view>

    <template v-else>
      <view class="table-line">
        <view class="row">
          <text class="table-pill">{{ cart.tableNo }} 桌</text>
          <text v-if="session" class="session-state">
            {{ SESSION_STATUS_LABEL[session.status] }}
          </text>
        </view>
        <text class="small muted">{{ cart.count }} 件菜品</text>
      </view>

      <view class="cart-list">
        <view v-for="item in cart.items" :key="item.key" class="cart-item">
          <view
            class="item-emoji"
            :style="item.image ? undefined : { background: item.color }"
          >
            <image
              v-if="item.image"
              :src="item.image"
              mode="aspectFill"
              class="item-image"
            />
            <template v-else>{{ item.emoji }}</template>
          </view>
          <view class="item-main">
            <view class="row between">
              <text class="item-name ellipsis">{{ item.name }}</text>
              <text class="item-remove" @tap="removeItem(item.key)">移除</text>
            </view>
            <view v-if="item.options.length" class="item-options">
              {{
                item.options
                  .map((o) => `${o.groupName}：${o.optionName}`)
                  .join(' · ')
              }}
            </view>
            <view v-if="item.note" class="item-note">备注：{{ item.note }}</view>
            <view class="item-foot">
              <text class="item-unit">¥{{ formatPrice(item.unitPrice) }}</text>
              <view class="qty">
                <view class="qty-btn" @tap="cart.changeQty(item.key, -1)">−</view>
                <text class="qty-value">{{ item.qty }}</text>
                <view class="qty-btn plus" @tap="cart.changeQty(item.key, 1)">＋</view>
              </view>
            </view>
          </view>
        </view>
      </view>

      <view class="card note-card">
        <view class="section-title">整单备注</view>
        <textarea
          class="textarea"
          :value="cart.note"
          placeholder="口味偏好、忌口、上菜顺序等"
          maxlength="120"
          @input="onNoteInput"
        />
      </view>

      <view class="add-more" @tap="goMenu">
        <text class="add-plus">＋</text>
        继续加菜
      </view>

      <view class="checkout-bar">
        <view class="checkout-total">
          <text class="total-label small muted">合计</text>
          <text class="price">{{ formatPrice(cart.total) }}</text>
        </view>
        <view class="checkout-btn" @tap="checkout">去下单</view>
      </view>
    </template>
  </view>
</template>

<style lang="scss" scoped>
.cart-page {
  padding-bottom: calc(env(safe-area-inset-bottom) + 180rpx);
}

.empty-card {
  margin-top: 80rpx;
  padding: 60rpx 32rpx;
  text-align: center;
}

.empty-title {
  font-size: 30rpx;
  font-weight: 700;
  margin-bottom: 6rpx;
}

.empty-btn {
  width: 320rpx;
  margin: 36rpx auto 0;
}

.table-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4rpx 18rpx;
}

.table-pill {
  padding: 6rpx 18rpx;
  border-radius: 8rpx;
  background: $brand;
  color: #fff;
  font-size: 23rpx;
  font-weight: 700;
}

.session-state {
  margin-left: 12rpx;
  font-size: 22rpx;
  color: $muted;
}

.cart-list {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.cart-item {
  display: flex;
  gap: 20rpx;
  padding: 24rpx;
  background: $card;
  border-radius: $radius-lg;
  box-shadow: $shadow-soft;
}

.item-emoji {
  width: 120rpx;
  height: 120rpx;
  border-radius: 20rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 60rpx;
  flex-shrink: 0;
}

.item-image {
  width: 100%;
  height: 100%;
}

.item-main {
  flex: 1;
  min-width: 0;
}

.item-name {
  font-size: 29rpx;
  font-weight: 700;
  flex: 1;
  min-width: 0;
}

.item-remove {
  font-size: 21rpx;
  color: $muted;
  flex-shrink: 0;
  padding-left: 16rpx;
}

.item-options {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $muted;
}

.item-note {
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $brand;
}

.item-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 14rpx;
}

.item-unit {
  font-size: 26rpx;
  font-weight: 700;
  color: $text;
}

.qty {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.qty-btn {
  width: 52rpx;
  height: 52rpx;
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
  font-size: 26rpx;
  font-weight: 700;
}

.note-card {
  margin-top: 22rpx;
}

.note-card .section-title {
  margin-bottom: 14rpx;
}

.add-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  margin-top: 22rpx;
  height: 84rpx;
  border-radius: 20rpx;
  background: #fff;
  border: 2rpx dashed #e6d6c9;
  font-size: 25rpx;
  color: $brand;
  font-weight: 600;
}

.add-plus {
  font-size: 30rpx;
  font-weight: 700;
}

.checkout-bar {
  position: fixed;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 100%;
  max-width: 640px;
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 18rpx 24rpx calc(env(safe-area-inset-bottom) + 18rpx);
  background: rgba(255, 255, 255, 0.97);
  border-top: 2rpx solid $line;
  backdrop-filter: blur(16rpx);
  z-index: 30;
}

.checkout-total {
  flex: 1;
  display: flex;
  align-items: baseline;
  gap: 10rpx;
}

.checkout-total .price {
  font-size: 42rpx;
}

.checkout-btn {
  height: 88rpx;
  padding: 0 54rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  font-size: 29rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 12rpx 28rpx rgba(232, 85, 45, 0.24);
}
</style>
