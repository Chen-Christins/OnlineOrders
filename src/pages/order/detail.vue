<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { db } from '@/services/db'
import {
  addServiceCall,
  cancelOrderByCustomer,
  findOrder,
  findSession,
  loadOrderDetail,
} from '@/services/appService'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import {
  ORDER_STATUS_LABEL,
  PAY_METHOD_LABEL,
  PAY_STATUS_LABEL,
  PAY_TIMING_LABEL,
  type OrderStatus,
} from '@/types'
import { formatDateTime, formatPrice } from '@/utils/format'

const orderId = ref('')

const order = computed(() => (orderId.value ? findOrder(orderId.value) : undefined))
const session = computed(() =>
  order.value ? findSession(order.value.sessionId) : undefined,
)

useLiveRefresh(
  15000,
  () => {
    if (!orderId.value) return Promise.resolve()
    return loadOrderDetail(orderId.value)
  },
  { scope: 'session', getSessionId: () => order.value?.sessionId || '' },
)
const sessionActive = computed(
  () => !!session.value && session.value.status !== 'closed',
)

const statusTitle = computed(() => {
  if (!order.value) return ''
  if (
    order.value.status === 'served' &&
    order.value.payTiming === 'postpay' &&
    order.value.payStatus === 'unpaid'
  ) {
    return '菜品已上齐'
  }
  return ORDER_STATUS_LABEL[order.value.status as OrderStatus]
})

const statusDesc = computed(() => {
  if (!order.value) return ''
  switch (order.value.status) {
    case 'pending_pay':
      return '完成支付后，厨房会立即开始制作'
    case 'pending_accept':
      return '订单已送达商家，请稍候'
    case 'cooking':
      return '大厨正在制作，请耐心等待'
    case 'served':
      return order.value.payStatus === 'unpaid'
        ? '菜品已上齐，用餐结束后请结账'
        : '菜品已上齐，祝您用餐愉快'
    case 'cancelled':
      return order.value.cancelReason || '订单已取消'
    default:
      return ''
  }
})

const timeline = computed(() => {
  if (!order.value) return []
  const list: Array<{
    label: string
    time?: number
    done: boolean
    danger?: boolean
  }> = [
    {
      label: '提交订单',
      time: order.value.createdAt,
      done: true,
    },
  ]

  if (order.value.payTiming === 'prepay' || order.value.paidAt) {
    list.push({
      label: '支付成功',
      time: order.value.paidAt,
      done: order.value.payStatus === 'paid',
    })
  }

  list.push({
    label: '商家接单 · 制作中',
    time: order.value.cookingAt,
    done: !!order.value.cookingAt,
  })
  list.push({
    label: '菜品上齐',
    time: order.value.servedAt,
    done: !!order.value.servedAt,
  })

  if (order.value.status === 'cancelled') {
    list.push({
      label: '订单已取消',
      time: order.value.cancelledAt,
      done: true,
      danger: true,
    })
  }
  return list
})

function goPay() {
  if (!order.value) return
  uni.navigateTo({ url: `/pages/order/pay?orderId=${order.value.id}` })
}

function goSession() {
  if (!session.value) return
  uni.navigateTo({
    url: `/pages/session/session?sessionId=${session.value.id}`,
  })
}

function addMore() {
  if (!session.value || !sessionActive.value) {
    uni.showToast({ title: '本桌已清台，请重新扫码', icon: 'none' })
    return
  }
  uni.navigateTo({
    url: `/pages/menu/menu?tableNo=${session.value.tableNo}&sessionId=${session.value.id}`,
  })
}

async function callService() {
  if (!session.value) return
  try {
    await addServiceCall(session.value.id, 'service', '顾客在订单详情呼叫服务员')
    uni.showToast({ title: '已呼叫服务员', icon: 'none' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '呼叫失败',
      icon: 'none',
    })
  }
}

function cancelOrder() {
  if (!order.value) return
  uni.showModal({
    title: '取消订单',
    content: '确定取消这笔订单吗？已支付金额将模拟退回。',
    confirmColor: '#D94A3D',
    success: async (res) => {
      if (!res.confirm || !order.value) return
      try {
        await cancelOrderByCustomer(order.value.id)
        uni.showToast({ title: '订单已取消', icon: 'none' })
      } catch (error) {
        uni.showToast({
          title: error instanceof Error ? error.message : '取消失败',
          icon: 'none',
        })
      }
    },
  })
}

function goHome() {
  uni.reLaunch({ url: '/pages/index/index' })
}

onLoad((query: any) => {
  orderId.value = String(query?.id || '')
  if (!orderId.value) {
    uni.redirectTo({ url: '/pages/order/list' })
  }
})
</script>

<template>
  <view v-if="order" class="page customer-page detail-page">
    <view class="status-hero" :class="{ cancelled: order.status === 'cancelled' }">
      <view class="status-icon">
        {{ order.status === 'cancelled' ? '🚫' : order.status === 'served' ? '🍽️' : order.status === 'cooking' ? '👨‍🍳' : order.status === 'pending_pay' ? '💳' : '⏳' }}
      </view>
      <view class="status-title">{{ statusTitle }}</view>
      <view class="status-desc">{{ statusDesc }}</view>
      <view class="status-meta">
        {{ order.tableNo }} 桌 · 第 {{ order.round }} 轮 · {{ formatDateTime(order.createdAt) }}
      </view>
      <view
        v-if="order.status === 'pending_accept'"
        class="cancel-link"
        @tap="cancelOrder"
      >
        取消订单
      </view>
    </view>

    <view class="card timeline-card">
      <view class="section-title">订单进度</view>
      <view class="timeline">
        <view
          v-for="(node, index) in timeline"
          :key="index"
          class="node"
          :class="{ done: node.done, danger: node.danger }"
        >
          <view class="node-dot" />
          <view class="node-line" v-if="index < timeline.length - 1" />
          <view class="node-content">
            <view class="row between">
              <text class="node-label">{{ node.label }}</text>
              <text v-if="node.time" class="node-time">
                {{ formatDateTime(node.time) }}
              </text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <view class="card items-card">
      <view class="row between">
        <text class="section-title">订单明细</text>
        <text class="order-no">#{{ order.orderNo }}</text>
      </view>

      <view v-for="(item, index) in order.items" :key="index" class="order-item">
        <view class="item-emoji">
          <image
            v-if="item.image"
            :src="item.image"
            mode="aspectFill"
            class="item-image"
          />
          <template v-else>{{ item.emoji }}</template>
        </view>
        <view class="grow">
          <view class="row between">
            <text class="item-name ellipsis">{{ item.name }}</text>
            <text class="item-qty">x{{ item.qty }}</text>
          </view>
          <view v-if="item.options.length" class="item-sub">
            {{ item.options.map((o) => `${o.groupName}：${o.optionName}`).join(' · ') }}
          </view>
          <view v-if="item.note" class="item-note">备注：{{ item.note }}</view>
        </view>
        <text class="item-price">¥{{ formatPrice(item.amount) }}</text>
      </view>

      <view v-if="order.note" class="order-note">
        <text class="note-label">整单备注</text>
        <text>{{ order.note }}</text>
      </view>

      <view class="divider" />
      <view class="row between">
        <text class="muted small">合计</text>
        <text class="price total-price">{{ formatPrice(order.itemTotal) }}</text>
      </view>
    </view>

    <view class="card pay-card">
      <view class="info-row">
        <text class="info-label">付款时机</text>
        <text class="info-value">{{ PAY_TIMING_LABEL[order.payTiming] }}</text>
      </view>
      <view class="info-row">
        <text class="info-label">支付状态</text>
        <text class="info-value" :class="{ danger: order.payStatus === 'unpaid' && order.status === 'served' }">
          {{ PAY_STATUS_LABEL[order.payStatus] }}
        </text>
      </view>
      <view v-if="order.payStatus === 'paid'" class="info-row">
        <text class="info-label">支付方式</text>
        <text class="info-value">{{ PAY_METHOD_LABEL[order.payMethod] }}</text>
      </view>
      <view v-if="order.paidAt" class="info-row">
        <text class="info-label">支付时间</text>
        <text class="info-value">{{ formatDateTime(order.paidAt) }}</text>
      </view>
      <view v-if="session" class="info-row link-row" @tap="goSession">
        <text class="info-label">本桌账单</text>
        <text class="info-value link">查看本桌全部菜品 ›</text>
      </view>
    </view>

    <view class="action-bar">
      <template v-if="order.status === 'pending_pay'">
        <view class="btn btn-ghost action-ghost" @tap="cancelOrder">取消订单</view>
        <view class="btn btn-primary action-primary" @tap="goPay">去支付</view>
      </template>
      <template v-else-if="order.status === 'pending_accept'">
        <view class="btn btn-ghost action-ghost" @tap="callService">呼叫服务员</view>
        <view class="btn btn-primary action-primary" @tap="addMore">继续加菜</view>
      </template>
      <template v-else-if="sessionActive">
        <view class="btn btn-ghost action-ghost" @tap="callService">呼叫服务员</view>
        <view class="btn btn-primary action-primary" @tap="addMore">加菜</view>
      </template>
      <template v-else>
        <view class="btn btn-ghost action-ghost" @tap="goSession">查看账单</view>
        <view class="btn btn-primary action-primary" @tap="goHome">重新点餐</view>
      </template>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.detail-page {
  padding-bottom: calc(env(safe-area-inset-bottom) + 170rpx);
}

.status-hero {
  padding: 40rpx 32rpx 36rpx;
  border-radius: 40rpx;
  background: linear-gradient(150deg, #fff 0%, #fff5ef 55%, #ffe6d8 100%);
  text-align: center;
  box-shadow: $shadow;
}

.status-hero.cancelled {
  background: linear-gradient(150deg, #fff 0%, #f7f3f0 100%);
}

.status-icon {
  font-size: 70rpx;
  line-height: 1.1;
}

.status-title {
  margin-top: 10rpx;
  font-size: 40rpx;
  font-weight: 800;
  letter-spacing: 2rpx;
}

.status-desc {
  margin-top: 6rpx;
  font-size: 24rpx;
  color: $text-2;
}

.status-meta {
  margin-top: 16rpx;
  font-size: 21rpx;
  color: $muted;
}

.cancel-link {
  display: inline-flex;
  margin-top: 14rpx;
  padding: 6rpx 20rpx;
  border-radius: 999rpx;
  background: #f7f3f0;
  color: $muted;
  font-size: 21rpx;
}

.timeline-card {
  margin-top: 22rpx;
}

.timeline-card .section-title {
  margin-bottom: 22rpx;
}

.timeline {
  padding-left: 8rpx;
}

.node {
  position: relative;
  display: flex;
  padding-left: 36rpx;
  padding-bottom: 28rpx;
}

.node:last-child {
  padding-bottom: 0;
}

.node-dot {
  position: absolute;
  left: 0;
  top: 8rpx;
  width: 18rpx;
  height: 18rpx;
  border-radius: 50%;
  background: #e0d4ca;
  z-index: 1;
}

.node.done .node-dot {
  background: $brand;
  box-shadow: 0 0 0 6rpx rgba(232, 85, 45, 0.12);
}

.node.danger .node-dot {
  background: $danger;
  box-shadow: 0 0 0 6rpx rgba(217, 74, 61, 0.12);
}

.node-line {
  position: absolute;
  left: 8rpx;
  top: 26rpx;
  bottom: 0;
  width: 2rpx;
  background: #eee4dc;
}

.node-content {
  flex: 1;
  min-width: 0;
}

.node-label {
  font-size: 26rpx;
  font-weight: 600;
  color: $muted;
}

.node.done .node-label {
  color: $text;
}

.node.danger .node-label {
  color: $danger;
}

.node-time {
  font-size: 20rpx;
  color: $muted;
}

.items-card {
  margin-top: 22rpx;
}

.items-card .section-title {
  margin-bottom: 8rpx;
}

.order-no {
  font-size: 21rpx;
  color: $muted;
  letter-spacing: 1rpx;
}

.order-item {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 18rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.order-item:last-of-type {
  border-bottom: none;
}

.item-emoji {
  width: 76rpx;
  height: 76rpx;
  border-radius: 16rpx;
  background: #faf5f0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 38rpx;
  flex-shrink: 0;
}

.item-image {
  width: 100%;
  height: 100%;
}

.item-name {
  font-size: 26rpx;
  font-weight: 600;
  flex: 1;
  min-width: 0;
}

.item-qty {
  font-size: 22rpx;
  color: $muted;
  flex-shrink: 0;
  margin-left: 12rpx;
}

.item-sub {
  margin-top: 3rpx;
  font-size: 20rpx;
  color: $muted;
}

.item-note {
  margin-top: 3rpx;
  font-size: 20rpx;
  color: $brand;
}

.item-price {
  font-size: 25rpx;
  font-weight: 700;
  flex-shrink: 0;
  min-width: 92rpx;
  text-align: right;
}

.order-note {
  margin-top: 14rpx;
  padding: 16rpx 20rpx;
  border-radius: 16rpx;
  background: #faf6f2;
  font-size: 22rpx;
  color: $text-2;
}

.note-label {
  color: $muted;
  margin-right: 12rpx;
}

.total-price {
  font-size: 38rpx;
}

.pay-card {
  margin-top: 22rpx;
}

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12rpx 0;
  font-size: 24rpx;
}

.info-label {
  color: $muted;
}

.info-value {
  color: $text-2;
  font-weight: 600;
}

.info-value.danger {
  color: $danger;
}

.link-row {
  border-top: 2rpx solid #f8f2ed;
  margin-top: 6rpx;
  padding-top: 16rpx;
}

.link {
  color: $brand;
}

.action-bar {
  position: fixed;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 100%;
  max-width: 640px;
  display: flex;
  gap: 18rpx;
  padding: 18rpx 24rpx calc(env(safe-area-inset-bottom) + 18rpx);
  background: rgba(255, 255, 255, 0.97);
  border-top: 2rpx solid $line;
  backdrop-filter: blur(16rpx);
  z-index: 30;
}

.action-ghost {
  flex: 1;
}

.action-primary {
  flex: 1.4;
}
</style>
