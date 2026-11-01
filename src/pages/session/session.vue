<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import {
  addServiceCall,
  calcSessionBill,
  findSession,
  loadSessionDetail,
  requestCheckout,
  sessionOrders,
} from '@/services/appService'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import OrderStatusTag from '@/components/OrderStatusTag.vue'
import { PAY_STATUS_LABEL, SESSION_STATUS_LABEL as STATUS_LABEL } from '@/types'
import { elapsedText, formatDateTime, formatPrice } from '@/utils/format'

const sessionId = ref('')

useLiveRefresh(
  15000,
  () => {
    if (!sessionId.value) return Promise.resolve()
    return loadSessionDetail(sessionId.value)
  },
  { scope: 'session', getSessionId: () => sessionId.value },
)

const session = computed(() => (sessionId.value ? findSession(sessionId.value) : undefined))
const orders = computed(() =>
  session.value ? sessionOrders(session.value.id) : [],
)
const bill = computed(() =>
  session.value ? calcSessionBill(session.value.id) : { total: 0, paid: 0, unpaid: 0 },
)
const isActive = computed(
  () => !!session.value && session.value.status !== 'closed',
)
const activeOrders = computed(() =>
  orders.value.filter((order) => order.status !== 'cancelled'),
)
const awaitingClear = computed(
  () => !!session.value && session.value.status !== 'closed' && bill.value.unpaid <= 0,
)

function goDetail(id: string) {
  uni.navigateTo({ url: `/pages/order/detail?id=${id}` })
}

function addMore() {
  if (!session.value || !isActive.value) {
    uni.showToast({ title: '本桌已清台，请重新扫码', icon: 'none' })
    return
  }
  uni.navigateTo({
    url: `/pages/menu/menu?tableNo=${session.value.tableNo}&sessionId=${session.value.id}`,
  })
}

function goPay() {
  if (!session.value) return
  uni.navigateTo({ url: `/pages/order/pay?sessionId=${session.value.id}` })
}

async function callWaiter() {
  if (!session.value) return
  try {
    await addServiceCall(session.value.id, 'service', '顾客呼叫服务员')
    uni.showToast({ title: '已呼叫服务员', icon: 'none' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '呼叫失败',
      icon: 'none',
    })
  }
}

async function askCheckout() {
  if (!session.value) return
  try {
    await requestCheckout(session.value.id, '顾客请求服务员到桌结账')
    uni.showToast({ title: '已通知服务员', icon: 'none' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '操作失败',
      icon: 'none',
    })
  }
}

function goHome() {
  uni.reLaunch({ url: '/pages/index/index' })
}

onLoad((query: any) => {
  sessionId.value = String(query?.sessionId || '')
  if (!sessionId.value) {
    uni.showToast({ title: '缺少账单信息', icon: 'none' })
    setTimeout(() => uni.redirectTo({ url: '/pages/index/index' }), 600)
  }
})
</script>

<template>
  <view v-if="session" class="page customer-page session-page">
    <view class="session-hero">
      <view class="hero-top">
        <view>
          <text class="hero-label">本桌桌号</text>
          <view class="hero-table">{{ session.tableNo }}</view>
        </view>
        <view class="hero-status" :class="`hero-status--${session.status}`">
          {{ STATUS_LABEL[session.status] }}
        </view>
      </view>

      <view class="bill-block">
        <text class="bill-label">本桌累计消费</text>
        <view class="bill-amount">
          <text class="bill-symbol">¥</text>
          <text class="bill-number">{{ formatPrice(bill.total) }}</text>
        </view>
        <view class="bill-split">
          <text>已付 ¥{{ formatPrice(bill.paid) }}</text>
          <text class="dot">·</text>
          <text :class="{ unpaid: bill.unpaid > 0 }">
            待付 ¥{{ formatPrice(bill.unpaid) }}
          </text>
        </view>
      </view>

      <view class="hero-foot">
        <text>开台 {{ formatDateTime(session.openedAt) }}</text>
        <text class="dot">·</text>
        <text>已用餐 {{ elapsedText(session.openedAt) }}</text>
      </view>
    </view>

    <view
      v-if="session.status === 'settling' && bill.unpaid > 0"
      class="callout warning"
    >
      已请求结账，服务员正在处理；也可以直接在线支付。
    </view>
    <view v-else-if="awaitingClear" class="callout success">
      本桌已结清，请慢用；离店前服务员会为您清台。
    </view>

    <view class="card rounds-card">
      <view class="row between">
        <text class="section-title">点餐记录</text>
        <text class="small muted">{{ activeOrders.length }} 轮</text>
      </view>

      <view v-if="!orders.length" class="empty">
        <text class="empty-emoji">🍽️</text>
        还没有点餐，去菜单看看吧
      </view>

      <view
        v-for="order in orders"
        :key="order.id"
        class="round"
        :class="{ cancelled: order.status === 'cancelled' }"
        @tap="goDetail(order.id)"
      >
        <view class="round-head">
          <view class="row">
            <text class="round-no">第 {{ order.round }} 轮</text>
            <text class="round-time">{{ formatDateTime(order.createdAt) }}</text>
          </view>
          <OrderStatusTag :status="order.status" />
        </view>
        <view class="round-items">
          {{ order.items.map((item) => `${item.name} x${item.qty}`).join('、') }}
        </view>
        <view class="round-foot">
          <text class="round-pay" :class="{ unpaid: order.payStatus !== 'paid' && order.status !== 'cancelled' }">
            {{ PAY_STATUS_LABEL[order.payStatus] }}
          </text>
          <text class="round-total">¥{{ formatPrice(order.itemTotal) }}</text>
        </view>
      </view>
    </view>

    <view v-if="isActive" class="service-links">
      <view class="service-link" @tap="callWaiter">🛎️ 呼叫服务员</view>
      <view v-if="bill.unpaid > 0" class="service-link" @tap="askCheckout">
        🧾 请服务员到桌结账
      </view>
    </view>

    <view class="action-bar">
      <template v-if="isActive">
        <view class="btn btn-ghost action-ghost" @tap="addMore">加菜</view>
        <view v-if="bill.unpaid > 0" class="btn btn-primary action-primary" @tap="goPay">
          去结账 ¥{{ formatPrice(bill.unpaid) }}
        </view>
        <view v-else class="btn btn-soft action-primary disabled">已结清 · 待清台</view>
      </template>
      <template v-else>
        <view class="btn btn-ghost action-ghost" @tap="goHome">返回首页</view>
        <view class="btn btn-primary action-primary" @tap="goHome">重新点餐</view>
      </template>
    </view>
  </view>

  <view v-else class="page customer-page">
    <view class="card empty-card">
      <text class="empty-emoji">🧾</text>
      <view class="empty-title">账单不存在</view>
      <view class="btn btn-primary empty-btn" @tap="goHome">返回首页</view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.session-page {
  padding-top: 20rpx;
  padding-bottom: calc(env(safe-area-inset-bottom) + 180rpx);
}

.session-hero {
  padding: 34rpx 32rpx;
  border-radius: 40rpx;
  background: linear-gradient(150deg, #2f241e 0%, #453229 60%, #5a4033 100%);
  color: #fff;
  box-shadow: 0 20rpx 44rpx rgba(43, 33, 28, 0.22);
}

.hero-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.hero-label {
  font-size: 21rpx;
  color: rgba(255, 255, 255, 0.5);
  letter-spacing: 2rpx;
}

.hero-table {
  font-size: 54rpx;
  font-weight: 800;
  letter-spacing: 4rpx;
  line-height: 1.1;
}

.hero-status {
  padding: 8rpx 20rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.14);
  font-size: 22rpx;
  font-weight: 600;
}

.hero-status--settling {
  background: rgba(245, 166, 35, 0.22);
  color: #ffd477;
}

.bill-block {
  margin-top: 30rpx;
}

.bill-label {
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.55);
}

.bill-amount {
  display: flex;
  align-items: baseline;
  margin-top: 2rpx;
}

.bill-symbol {
  font-size: 34rpx;
  font-weight: 700;
  margin-right: 4rpx;
}

.bill-number {
  font-size: 76rpx;
  font-weight: 800;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
}

.bill-split {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-top: 6rpx;
  font-size: 21rpx;
  color: rgba(255, 255, 255, 0.6);
}

.bill-split .unpaid {
  color: #ffcf8a;
  font-weight: 600;
}

.dot {
  opacity: 0.45;
}

.hero-foot {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-top: 24rpx;
  padding-top: 18rpx;
  border-top: 2rpx solid rgba(255, 255, 255, 0.1);
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.45);
}

.callout {
  margin-top: 20rpx;
  padding: 18rpx 22rpx;
  border-radius: 18rpx;
  font-size: 22rpx;
  line-height: 1.5;
}

.callout.warning {
  background: #fff4dc;
  color: #8a6412;
}

.callout.success {
  background: #e6f5ed;
  color: #216e4c;
}

.rounds-card {
  margin-top: 20rpx;
}

.rounds-card .section-title {
  margin-bottom: 6rpx;
}

.round {
  padding: 20rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.round:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.round.cancelled {
  opacity: 0.55;
}

.round-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.round-no {
  font-size: 26rpx;
  font-weight: 700;
}

.round-time {
  margin-left: 12rpx;
  font-size: 20rpx;
  color: $muted;
}

.round-items {
  margin-top: 10rpx;
  font-size: 22rpx;
  color: $text-2;
  line-height: 1.6;
}

.round-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10rpx;
}

.round-pay {
  font-size: 20rpx;
  color: $success;
  font-weight: 600;
}

.round-pay.unpaid {
  color: $warning;
}

.round-total {
  font-size: 27rpx;
  font-weight: 700;
}

.service-links {
  display: flex;
  gap: 16rpx;
  margin-top: 20rpx;
}

.service-link {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 80rpx;
  border-radius: 18rpx;
  background: #fff;
  border: 2rpx solid $line;
  font-size: 23rpx;
  color: $text-2;
  font-weight: 600;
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
  flex: 1.5;
}

.empty-card {
  margin-top: 80rpx;
  padding: 60rpx 32rpx;
  text-align: center;
}

.empty-title {
  font-size: 30rpx;
  font-weight: 700;
  margin-bottom: 24rpx;
}

.empty-btn {
  width: 320rpx;
  margin: 0 auto;
}
</style>
