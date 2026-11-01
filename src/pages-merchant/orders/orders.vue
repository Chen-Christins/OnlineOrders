<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import MerchantNav from '@/components/MerchantNav.vue'
import OrderStatusTag from '@/components/OrderStatusTag.vue'
import { db } from '@/services/db'
import {
  acceptOrder,
  loadAdminOrders,
  rejectOrder,
  serveOrder,
} from '@/services/appService'
import { requireStaff } from '@/services/auth'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import { formatDateTime, formatPrice, timeAgo } from '@/utils/format'
import { PAY_STATUS_LABEL } from '@/types'

type TabKey = 'pending_accept' | 'cooking' | 'served' | 'cancelled' | 'all'

const activeTab = ref<TabKey>('pending_accept')

useLiveRefresh(15000, () => loadAdminOrders('all'), { scope: 'admin' })

const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'pending_accept', label: '待接单' },
  { key: 'cooking', label: '制作中' },
  { key: 'served', label: '已上菜' },
  { key: 'cancelled', label: '已取消' },
  { key: 'all', label: '全部' },
]

const counts = computed<Record<TabKey, number>>(() => ({
  pending_accept: db.orders.filter((o) => o.status === 'pending_accept').length,
  cooking: db.orders.filter((o) => o.status === 'cooking').length,
  served: db.orders.filter((o) => o.status === 'served').length,
  cancelled: db.orders.filter((o) => o.status === 'cancelled').length,
  all: db.orders.length,
}))

const orders = computed(() => {
  const list =
    activeTab.value === 'all'
      ? db.orders.slice()
      : db.orders.filter((order) => order.status === activeTab.value)
  if (activeTab.value === 'pending_accept' || activeTab.value === 'cooking') {
    return list.sort((a, b) => a.createdAt - b.createdAt)
  }
  return list.sort((a, b) => b.createdAt - a.createdAt)
})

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

async function handleServe(orderId: string) {
  try {
    await serveOrder(orderId)
    uni.showToast({ title: '已上菜', icon: 'success' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '操作失败',
      icon: 'none',
    })
  }
}

function handleReject(orderId: string) {
  uni.showModal({
    title: '拒单',
    content: '确定拒绝这笔订单吗？已支付金额将标记为退款。',
    confirmColor: '#D94A3D',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await rejectOrder(orderId, '商家拒单')
        uni.showToast({ title: '已拒单', icon: 'none' })
      } catch (error) {
        uni.showToast({
          title: error instanceof Error ? error.message : '操作失败',
          icon: 'none',
        })
      }
    },
  })
}

function goTables() {
  uni.redirectTo({ url: '/pages-merchant/tables/tables' })
}

onLoad(() => {
  requireStaff()
})
</script>

<template>
  <view class="page merchant-page orders-page">
    <view class="page-head">
      <view>
        <view class="eyebrow">接单台</view>
        <view class="title">订单队列</view>
        <view class="sub">按下单时间排序，先到先做</view>
      </view>
      <view class="head-badge">{{ counts.pending_accept }} 待接</view>
    </view>

    <scroll-view scroll-x class="tabs">
      <view
        v-for="tab in tabs"
        :key="tab.key"
        class="tab"
        :class="{ active: activeTab === tab.key }"
        @tap="activeTab = tab.key"
      >
        {{ tab.label }}
        <text v-if="counts[tab.key]" class="tab-count">{{ counts[tab.key] }}</text>
      </view>
    </scroll-view>

    <view v-if="!orders.length" class="card empty-card">
      <text class="empty-emoji">🧾</text>
      <view class="empty-title">暂无{{ tabs.find((t) => t.key === activeTab)?.label }}订单</view>
      <view class="small muted">新订单会自动出现在这里</view>
    </view>

    <view v-else class="order-list">
      <view
        v-for="order in orders"
        :key="order.id"
        class="order-card"
        :class="{ 'order-card--cancelled': order.status === 'cancelled' }"
      >
        <view class="order-head">
          <view class="row">
            <text class="table-pill">{{ order.tableNo }}</text>
            <text class="round-text">第 {{ order.round }} 轮</text>
            <text class="order-time">{{ timeAgo(order.createdAt) }}</text>
          </view>
          <OrderStatusTag :status="order.status" />
        </view>

        <view class="items">
          <view v-for="(item, index) in order.items" :key="index" class="item-row">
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
              <view class="item-name">{{ item.name }}</view>
              <view v-if="item.options.length" class="item-options">
                {{ item.options.map((o) => `${o.groupName}：${o.optionName}`).join(' · ') }}
              </view>
              <view v-if="item.note" class="item-note">备注：{{ item.note }}</view>
            </view>
            <text class="item-qty">x{{ item.qty }}</text>
          </view>
        </view>

        <view v-if="order.note" class="order-note">整单备注：{{ order.note }}</view>

        <view class="order-foot">
          <view class="meta">
            <text class="order-no">#{{ order.orderNo }}</text>
            <text class="order-time-full">{{ formatDateTime(order.createdAt) }}</text>
          </view>
          <view class="amount">
            <text class="total">¥{{ formatPrice(order.itemTotal) }}</text>
            <text
              class="pay-state"
              :class="{ unpaid: order.payStatus !== 'paid' && order.status !== 'cancelled' }"
            >
              {{ PAY_STATUS_LABEL[order.payStatus] }}
            </text>
          </view>
        </view>

        <view v-if="order.status !== 'cancelled'" class="actions">
          <template v-if="order.status === 'pending_accept'">
            <view class="a-btn ghost" @tap="handleReject(order.id)">拒单</view>
            <view class="a-btn primary" @tap="handleAccept(order.id)">接单并制作</view>
          </template>
          <template v-else-if="order.status === 'cooking'">
            <view class="a-btn primary" @tap="handleServe(order.id)">标记已上菜</view>
          </template>
          <template v-else-if="order.status === 'served'">
            <view
              v-if="order.payStatus !== 'paid'"
              class="a-btn primary"
              @tap="goTables"
            >
              去桌台结账
            </view>
            <view v-else class="served-hint">已完成 · 等待清台</view>
          </template>
          <template v-else-if="order.status === 'pending_pay'">
            <view class="served-hint">顾客尚未支付，暂不可接单</view>
          </template>
        </view>
        <view v-else class="cancelled-hint">
          取消原因：{{ order.cancelReason || '未填写' }}
        </view>
      </view>
    </view>

    <MerchantNav active="orders" />
  </view>
</template>

<style lang="scss" scoped>
.orders-page {
  padding-bottom: calc(env(safe-area-inset-bottom) + 170rpx);
}

.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 12rpx 4rpx 20rpx;
}

.eyebrow {
  font-size: 21rpx;
  color: $brand;
  font-weight: 700;
  letter-spacing: 3rpx;
}

.title {
  margin-top: 4rpx;
  font-size: 42rpx;
  font-weight: 800;
}

.sub {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $muted;
}

.head-badge {
  flex-shrink: 0;
  margin-top: 10rpx;
  padding: 6rpx 18rpx;
  border-radius: 999rpx;
  background: $brand;
  color: #fff;
  font-size: 21rpx;
  font-weight: 700;
}

.tabs {
  white-space: nowrap;
  margin: 0 -4rpx 20rpx;
}

.tab {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  height: 66rpx;
  padding: 0 26rpx;
  margin-right: 12rpx;
  border-radius: 999rpx;
  background: $card;
  border: 2rpx solid $line;
  font-size: 24rpx;
  color: $text-2;
  font-weight: 600;
}

.tab.active {
  background: $brand;
  border-color: $brand;
  color: #fff;
}

.tab-count {
  min-width: 30rpx;
  height: 30rpx;
  padding: 0 7rpx;
  border-radius: 999rpx;
  background: $brand-soft;
  color: $brand;
  font-size: 17rpx;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.tab.active .tab-count {
  background: rgba(255, 255, 255, 0.22);
  color: #fff;
}

.empty-card {
  margin-top: 50rpx;
  padding: 60rpx 32rpx;
  text-align: center;
}

.empty-title {
  font-size: 28rpx;
  font-weight: 700;
  margin-bottom: 6rpx;
}

.order-list {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.order-card {
  padding: 24rpx;
  border-radius: $radius-lg;
  background: $card;
  box-shadow: $shadow-soft;
  border-left: 8rpx solid $brand;
}

.order-card--cancelled {
  border-left-color: #d9cdc4;
  opacity: 0.72;
}

.order-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.table-pill {
  padding: 4rpx 14rpx;
  border-radius: 8rpx;
  background: $brand;
  color: #fff;
  font-size: 20rpx;
  font-weight: 700;
}

.round-text {
  margin-left: 10rpx;
  font-size: 22rpx;
  font-weight: 700;
}

.order-time {
  margin-left: 10rpx;
  font-size: 19rpx;
  color: $muted;
}

.items {
  margin-top: 16rpx;
  padding: 14rpx 0;
  border-top: 2rpx solid #f8f2ed;
  border-bottom: 2rpx solid #f8f2ed;
}

.item-row {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  padding: 8rpx 0;
}

.item-emoji {
  font-size: 28rpx;
  width: 38rpx;
  height: 38rpx;
  text-align: center;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8rpx;
  overflow: hidden;
}

.item-image {
  width: 100%;
  height: 100%;
}

.item-name {
  font-size: 25rpx;
  font-weight: 600;
}

.item-options {
  margin-top: 1rpx;
  font-size: 20rpx;
  color: $muted;
}

.item-note {
  margin-top: 2rpx;
  font-size: 20rpx;
  color: $brand;
}

.item-qty {
  font-size: 24rpx;
  font-weight: 700;
  flex-shrink: 0;
}

.order-note {
  margin-top: 12rpx;
  padding: 12rpx 16rpx;
  border-radius: 12rpx;
  background: #fff8e8;
  color: #8a6412;
  font-size: 21rpx;
}

.order-foot {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-top: 14rpx;
}

.meta {
  display: flex;
  flex-direction: column;
  gap: 2rpx;
}

.order-no {
  font-size: 19rpx;
  color: #b7a79c;
  letter-spacing: 1rpx;
}

.order-time-full {
  font-size: 19rpx;
  color: $muted;
}

.amount {
  text-align: right;
}

.total {
  display: block;
  font-size: 32rpx;
  font-weight: 800;
}

.pay-state {
  font-size: 19rpx;
  color: $success;
}

.pay-state.unpaid {
  color: $warning;
}

.actions {
  display: flex;
  gap: 12rpx;
  margin-top: 18rpx;
}

.a-btn {
  flex: 1;
  height: 70rpx;
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  font-weight: 700;
}

.a-btn.ghost {
  background: #f6f1ed;
  color: $text-2;
}

.a-btn.primary {
  flex: 1.6;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  box-shadow: 0 8rpx 20rpx rgba(232, 85, 45, 0.22);
}

.served-hint {
  flex: 1;
  text-align: center;
  font-size: 22rpx;
  color: $muted;
  padding: 10rpx 0;
}

.cancelled-hint {
  margin-top: 14rpx;
  font-size: 20rpx;
  color: $muted;
}

/* #ifdef H5 */
@media (min-width: 900px) {
  .order-list {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
  }

  .order-card {
    flex: 0 0 48.5%;
  }
}
/* #endif */
</style>
