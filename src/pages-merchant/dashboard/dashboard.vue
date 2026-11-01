<script setup lang="ts">
import { computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import MerchantNav from '@/components/MerchantNav.vue'
import { db } from '@/services/db'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import {
  acceptOrder,
  calcSessionBill,
  loadAdminData,
  markServiceCallDone,
} from '@/services/appService'
import { requireStaff } from '@/services/auth'
import { formatPrice, timeAgo, todayStart } from '@/utils/format'
import { PAY_STATUS_LABEL } from '@/types'

useLiveRefresh(15000, loadAdminData, { scope: 'admin' })

const todayOrders = computed(() =>
  db.orders.filter((order) => order.createdAt >= todayStart()),
)
const revenue = computed(() =>
  todayOrders.value
    .filter((order) => order.payStatus === 'paid')
    .reduce((sum, order) => sum + order.itemTotal, 0),
)
const pendingOrders = computed(() =>
  db.orders
    .filter((order) => order.status === 'pending_accept')
    .sort((a, b) => a.createdAt - b.createdAt),
)
const cookingCount = computed(
  () => db.orders.filter((order) => order.status === 'cooking').length,
)
const activeSessions = computed(() =>
  db.sessions.filter((session) => session.status !== 'closed'),
)
const settlingCount = computed(
  () => activeSessions.value.filter((session) => session.status === 'settling').length,
)
const pendingCalls = computed(() =>
  db.serviceCalls
    .filter((call) => call.status === 'pending')
    .sort((a, b) => b.createdAt - a.createdAt),
)
const unpaidTotal = computed(() =>
  activeSessions.value.reduce(
    (sum, session) => sum + calcSessionBill(session.id).unpaid,
    0,
  ),
)
const onlineDishes = computed(
  () => db.dishes.filter((dish) => dish.status === 'on').length,
)

const quickLinks = computed(() => [
  {
    icon: '🪑',
    label: '桌台管理',
    desc: `${activeSessions.value.length} 桌使用中`,
    url: '/pages-merchant/tables/tables',
  },
  {
    icon: '🧾',
    label: '接单台',
    desc: `${pendingOrders.value.length} 单待接`,
    url: '/pages-merchant/orders/orders',
  },
  {
    icon: '🛎️',
    label: '服务呼叫',
    desc: `${pendingCalls.value.length} 条待处理`,
    url: '/pages-merchant/service/service',
  },
  {
    icon: '🍽️',
    label: '菜品管理',
    desc: `${onlineDishes.value} 道在售`,
    url: '/pages-merchant/dishes/dishes',
  },
  {
    icon: '🗂️',
    label: '分类管理',
    desc: `${db.categories.length} 个分类`,
    url: '/pages-merchant/categories/categories',
  },
  {
    icon: '⚙️',
    label: '店铺设置',
    desc: '付款时机与桌台',
    url: '/pages-merchant/settings/settings',
  },
])

function go(url: string) {
  uni.navigateTo({ url })
}

function goCustomer() {
  uni.reLaunch({ url: '/pages/index/index' })
}

async function handleAccept(orderId: string) {
  try {
    await acceptOrder(orderId)
    uni.showToast({ title: '已接单，开始制作', icon: 'success' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '操作失败',
      icon: 'none',
    })
  }
}

async function handleCallDone(callId: string) {
  try {
    await markServiceCallDone(callId)
    uni.showToast({ title: '已处理', icon: 'none' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '操作失败',
      icon: 'none',
    })
  }
}

onLoad(() => {
  requireStaff()
})
</script>

<template>
  <view class="page merchant-page dashboard">
    <view class="page-head">
      <view>
        <view class="eyebrow">商家工作台</view>
        <view class="title">{{ db.config.name }}</view>
        <view class="sub">
          营业时间 {{ db.config.businessHours }} ·
          {{ db.config.payTiming === 'both' ? '顾客自选付款' : db.config.payTiming === 'prepay' ? '下单先付' : '餐后结账' }}
        </view>
      </view>
      <view class="customer-link" @tap="goCustomer">顾客端 ›</view>
    </view>

    <view class="stats">
      <view class="stat-card primary">
        <view class="stat-label">今日营业额</view>
        <view class="stat-value">¥{{ formatPrice(revenue) }}</view>
        <view class="stat-sub">{{ todayOrders.length }} 单</view>
      </view>
      <view class="stat-card">
        <view class="stat-label">待接单</view>
        <view class="stat-value" :class="{ alert: pendingOrders.length > 0 }">
          {{ pendingOrders.length }}
        </view>
        <view class="stat-sub">制作中 {{ cookingCount }}</view>
      </view>
      <view class="stat-card">
        <view class="stat-label">使用中桌台</view>
        <view class="stat-value">{{ activeSessions.length }}</view>
        <view class="stat-sub">待结账 {{ settlingCount }}</view>
      </view>
      <view class="stat-card">
        <view class="stat-label">待收金额</view>
        <view class="stat-value small-value">¥{{ formatPrice(unpaidTotal) }}</view>
        <view class="stat-sub">呼叫 {{ pendingCalls.length }}</view>
      </view>
    </view>

    <view class="quick-grid">
      <view
        v-for="item in quickLinks"
        :key="item.url"
        class="quick-card"
        @tap="go(item.url)"
      >
        <view class="quick-icon">{{ item.icon }}</view>
        <view class="quick-main">
          <view class="quick-label">{{ item.label }}</view>
          <view class="quick-desc">{{ item.desc }}</view>
        </view>
        <text class="quick-arrow">›</text>
      </view>
    </view>

    <view v-if="pendingOrders.length" class="card pending-card">
      <view class="row between card-head">
        <text class="section-title">待接单</text>
        <text class="more-link" @tap="go('/pages-merchant/orders/orders')">
          全部 ›
        </text>
      </view>
      <view
        v-for="order in pendingOrders.slice(0, 4)"
        :key="order.id"
        class="pending-row"
      >
        <view class="pending-main">
          <view class="row">
            <text class="table-pill">{{ order.tableNo }}</text>
            <text class="pending-round">第 {{ order.round }} 轮</text>
            <text class="pending-time">{{ timeAgo(order.createdAt) }}</text>
          </view>
          <view class="pending-items ellipsis">
            {{ order.items.map((item) => `${item.name} x${item.qty}`).join('、') }}
          </view>
        </view>
        <view class="pending-side">
          <text class="pending-total">¥{{ formatPrice(order.itemTotal) }}</text>
          <view class="accept-btn" @tap="handleAccept(order.id)">接单</view>
        </view>
      </view>
    </view>

    <view v-if="pendingCalls.length" class="card calls-card">
      <view class="row between card-head">
        <text class="section-title">服务呼叫</text>
        <text class="more-link" @tap="go('/pages-merchant/service/service')">
          全部 ›
        </text>
      </view>
      <view v-for="call in pendingCalls.slice(0, 3)" :key="call.id" class="call-row">
        <text class="call-icon">{{ call.type === 'checkout' ? '🧾' : '🛎️' }}</text>
        <view class="grow">
          <view class="call-title">
            {{ call.tableNo }} 桌 ·
            {{ call.type === 'checkout' ? '请求结账' : '呼叫服务员' }}
          </view>
          <view class="call-note">{{ call.note || '无备注' }} · {{ timeAgo(call.createdAt) }}</view>
        </view>
        <view class="done-btn" @tap="handleCallDone(call.id)">处理</view>
      </view>
    </view>

    <view class="demo-note">
      演示模式：与顾客端同浏览器打开可实时联动；数据保存在本机。
    </view>

    <MerchantNav active="dashboard" />
  </view>
</template>

<style lang="scss" scoped>
.dashboard {
  padding-bottom: calc(env(safe-area-inset-bottom) + 170rpx);
}

.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20rpx;
  padding: 12rpx 4rpx 24rpx;
}

.eyebrow {
  font-size: 21rpx;
  color: $brand;
  font-weight: 700;
  letter-spacing: 3rpx;
}

.title {
  margin-top: 4rpx;
  font-size: 44rpx;
  font-weight: 800;
  letter-spacing: 1rpx;
}

.sub {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $muted;
}

.customer-link {
  flex-shrink: 0;
  margin-top: 8rpx;
  height: 60rpx;
  padding: 0 22rpx;
  border-radius: 999rpx;
  background: $card;
  border: 2rpx solid $line;
  display: flex;
  align-items: center;
  font-size: 22rpx;
  color: $text-2;
  font-weight: 600;
}

.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx;
}

.stat-card {
  flex: 0 0 48.5%;
  padding: 24rpx 24rpx 22rpx;
  border-radius: 26rpx;
  background: $card;
  box-shadow: $shadow-soft;
}

.stat-card.primary {
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  box-shadow: 0 14rpx 30rpx rgba(232, 85, 45, 0.24);
}

.stat-label {
  font-size: 21rpx;
  color: $muted;
}

.stat-card.primary .stat-label {
  color: rgba(255, 255, 255, 0.72);
}

.stat-value {
  margin-top: 6rpx;
  font-size: 48rpx;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.stat-value.small-value {
  font-size: 38rpx;
}

.stat-value.alert {
  color: $danger;
}

.stat-sub {
  margin-top: 4rpx;
  font-size: 20rpx;
  color: $muted;
}

.stat-card.primary .stat-sub {
  color: rgba(255, 255, 255, 0.65);
}

.quick-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin-top: 20rpx;
}

.quick-card {
  flex: 0 0 48.5%;
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 22rpx 20rpx;
  border-radius: 24rpx;
  background: $card;
  box-shadow: $shadow-soft;
}

.quick-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 18rpx;
  background: $brand-soft;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32rpx;
  flex-shrink: 0;
}

.quick-main {
  flex: 1;
  min-width: 0;
}

.quick-label {
  font-size: 25rpx;
  font-weight: 700;
}

.quick-desc {
  margin-top: 2rpx;
  font-size: 19rpx;
  color: $muted;
}

.quick-arrow {
  color: #c8b8ad;
  font-size: 28rpx;
}

.pending-card,
.calls-card {
  margin-top: 20rpx;
}

.card-head {
  margin-bottom: 6rpx;
}

.more-link {
  font-size: 22rpx;
  color: $brand;
  font-weight: 600;
}

.pending-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 20rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.pending-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.pending-main {
  flex: 1;
  min-width: 0;
}

.table-pill {
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
  background: $brand;
  color: #fff;
  font-size: 19rpx;
  font-weight: 700;
}

.pending-round {
  margin-left: 10rpx;
  font-size: 21rpx;
  font-weight: 600;
  color: $text-2;
}

.pending-time {
  margin-left: 10rpx;
  font-size: 19rpx;
  color: $muted;
}

.pending-items {
  margin-top: 8rpx;
  font-size: 21rpx;
  color: $muted;
}

.pending-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8rpx;
  flex-shrink: 0;
}

.pending-total {
  font-size: 24rpx;
  font-weight: 700;
}

.accept-btn {
  height: 56rpx;
  padding: 0 24rpx;
  border-radius: 999rpx;
  background: $brand;
  color: #fff;
  font-size: 22rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.call-row {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 18rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.call-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.call-icon {
  font-size: 34rpx;
  width: 48rpx;
  text-align: center;
  flex-shrink: 0;
}

.call-title {
  font-size: 24rpx;
  font-weight: 600;
}

.call-note {
  margin-top: 2rpx;
  font-size: 20rpx;
  color: $muted;
}

.done-btn {
  flex-shrink: 0;
  height: 52rpx;
  padding: 0 20rpx;
  border-radius: 999rpx;
  background: #e6f5ed;
  color: $success;
  font-size: 21rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
}

.demo-note {
  margin-top: 26rpx;
  text-align: center;
  font-size: 20rpx;
  color: #b7a79c;
  line-height: 1.6;
}

/* #ifdef H5 */
@media (min-width: 900px) {
  .stat-card {
    flex-basis: 23%;
  }

  .quick-card {
    flex-basis: 31.5%;
  }
}
/* #endif */
</style>
