<script setup lang="ts">
import { computed } from 'vue'
import { db } from '@/services/db'
import OrderStatusTag from '@/components/OrderStatusTag.vue'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import { PAY_STATUS_LABEL } from '@/types'
import { formatDateTime, formatPrice, todayStart } from '@/utils/format'
import { useCartStore } from '@/stores/cart'
import { USE_API } from '@/services/runtimeConfig'
import { loadCustomerOrders, loadSessionDetail } from '@/services/appService'

const cart = useCartStore()

useLiveRefresh(30000, async () => {
  if (USE_API) {
    await loadCustomerOrders()
  } else if (cart.sessionId) {
    await loadSessionDetail(cart.sessionId)
  }
})

const customerOrders = computed(() => {
  if (USE_API) {
    return db.customerOrders || []
  }
  return db.orders.filter((order) => !order.id.startsWith('o_demo_'))
})

const orders = computed(() =>
  customerOrders.value
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt),
)

const todayStats = computed(() => {
  const start = todayStart()
  const list = customerOrders.value.filter(
    (order) =>
      order.status !== 'cancelled' && (USE_API || order.createdAt >= start),
  )
  return {
    count: list.length,
    amount: list.reduce((sum, order) => sum + order.itemTotal, 0),
  }
})

function goDetail(id: string) {
  uni.navigateTo({ url: `/pages/order/detail?id=${id}` })
}

function goHome() {
  uni.reLaunch({ url: '/pages/index/index' })
}
</script>

<template>
  <view class="page customer-page list-page">
    <view class="list-hero">
      <view class="hero-left">
        <text class="hero-label">{{ USE_API ? '我的订单' : '今日订单' }}</text>
        <text class="hero-value">{{ todayStats.count }} 单</text>
      </view>
      <view class="hero-right">
        <text class="hero-label">{{ USE_API ? '历史消费' : '今日消费' }}</text>
        <text class="hero-value">¥{{ formatPrice(todayStats.amount) }}</text>
      </view>
      <view class="hero-deco">🧾</view>
    </view>

    <view v-if="!orders.length" class="card empty-card">
      <text class="empty-emoji">🍽️</text>
      <view class="empty-title">还没有订单</view>
      <view class="small muted">扫码点餐后，订单会出现在这里</view>
      <view class="btn btn-primary empty-btn" @tap="goHome">去点餐</view>
    </view>

    <view v-else class="order-list">
      <view
        v-for="order in orders"
        :key="order.id"
        class="order-card"
        @tap="goDetail(order.id)"
      >
        <view class="order-head">
          <view class="row">
            <text class="table-pill">{{ order.tableNo }}</text>
            <text class="round-text">第 {{ order.round }} 轮</text>
            <text class="order-time">{{ formatDateTime(order.createdAt) }}</text>
          </view>
          <OrderStatusTag :status="order.status" />
        </view>

        <view class="order-body">
          <view class="order-dishes">
            <view
              v-for="(item, index) in order.items.slice(0, 3)"
              :key="index"
              class="dish-line"
            >
              <view class="dish-emoji">
                <image
                  v-if="item.image"
                  :src="item.image"
                  mode="aspectFill"
                  class="dish-image"
                />
                <template v-else>{{ item.emoji }}</template>
              </view>
              <text class="dish-name ellipsis">{{ item.name }}</text>
              <text class="dish-qty">x{{ item.qty }}</text>
            </view>
            <view v-if="order.items.length > 3" class="more-line">
              还有 {{ order.items.length - 3 }} 道菜…
            </view>
          </view>
          <view class="order-amount">
            <text class="amount-value">¥{{ formatPrice(order.itemTotal) }}</text>
            <text
              class="pay-state"
              :class="{ unpaid: order.payStatus !== 'paid' }"
            >
              {{ PAY_STATUS_LABEL[order.payStatus] }}
            </text>
          </view>
        </view>

        <view class="order-foot">
          <text class="order-no">#{{ order.orderNo }}</text>
          <text class="detail-link">查看详情 ›</text>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.list-page {
  padding-top: 20rpx;
}

.list-hero {
  position: relative;
  display: flex;
  gap: 24rpx;
  padding: 34rpx 32rpx;
  border-radius: 32rpx;
  background: linear-gradient(135deg, #2f241e 0%, #4a372d 100%);
  color: #fff;
  overflow: hidden;
}

.hero-left,
.hero-right {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.hero-right {
  border-left: 2rpx solid rgba(255, 255, 255, 0.15);
  padding-left: 24rpx;
}

.hero-label {
  font-size: 21rpx;
  color: rgba(255, 255, 255, 0.55);
}

.hero-value {
  font-size: 38rpx;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.hero-deco {
  position: absolute;
  right: 24rpx;
  bottom: 10rpx;
  font-size: 76rpx;
  opacity: 0.16;
}

.order-list {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
  margin-top: 22rpx;
}

.order-card {
  background: $card;
  border-radius: $radius-lg;
  box-shadow: $shadow-soft;
  padding: 24rpx;
}

.order-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}

.table-pill {
  padding: 4rpx 14rpx;
  border-radius: 8rpx;
  background: $brand;
  color: #fff;
  font-size: 21rpx;
  font-weight: 700;
}

.round-text {
  margin-left: 10rpx;
  font-size: 22rpx;
  color: $text-2;
  font-weight: 600;
}

.order-time {
  margin-left: 10rpx;
  font-size: 20rpx;
  color: $muted;
}

.order-body {
  display: flex;
  gap: 16rpx;
  margin-top: 18rpx;
  padding: 18rpx 0;
  border-top: 2rpx solid #f8f2ed;
  border-bottom: 2rpx solid #f8f2ed;
}

.order-dishes {
  flex: 1;
  min-width: 0;
}

.dish-line {
  display: flex;
  align-items: center;
  gap: 8rpx;
  font-size: 23rpx;
  line-height: 1.8;
}

.dish-emoji {
  font-size: 24rpx;
  width: 32rpx;
  height: 32rpx;
  border-radius: 6rpx;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dish-image {
  width: 100%;
  height: 100%;
}

.dish-name {
  flex: 1;
  min-width: 0;
  color: $text-2;
}

.dish-qty {
  color: $muted;
  font-size: 21rpx;
}

.more-line {
  font-size: 21rpx;
  color: $muted;
  margin-top: 4rpx;
}

.order-amount {
  text-align: right;
  display: flex;
  flex-direction: column;
  justify-content: center;
  flex-shrink: 0;
}

.amount-value {
  font-size: 32rpx;
  font-weight: 800;
}

.pay-state {
  margin-top: 4rpx;
  font-size: 20rpx;
  color: $success;
}

.pay-state.unpaid {
  color: $warning;
}

.order-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 16rpx;
}

.order-no {
  font-size: 19rpx;
  color: #b7a79c;
  letter-spacing: 1rpx;
}

.detail-link {
  font-size: 21rpx;
  color: $brand;
  font-weight: 600;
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
</style>
