<script setup lang="ts">
import { computed } from 'vue'
import { db } from '@/services/db'

const props = defineProps<{
  active: 'dashboard' | 'tables' | 'orders' | 'service' | 'dishes'
}>()

const pendingOrders = computed(
  () => db.orders.filter((order) => order.status === 'pending_accept').length,
)
const pendingCalls = computed(
  () => db.serviceCalls.filter((call) => call.status === 'pending').length,
)

const items = [
  {
    key: 'dashboard' as const,
    label: '工作台',
    icon: '📊',
    url: '/pages-merchant/dashboard/dashboard',
    badge: 0,
  },
  {
    key: 'tables' as const,
    label: '桌台',
    icon: '🪑',
    url: '/pages-merchant/tables/tables',
    badge: 0,
  },
  {
    key: 'orders' as const,
    label: '接单',
    icon: '🧾',
    url: '/pages-merchant/orders/orders',
    badge: pendingOrders.value,
  },
  {
    key: 'service' as const,
    label: '服务',
    icon: '🛎️',
    url: '/pages-merchant/service/service',
    badge: pendingCalls.value,
  },
  {
    key: 'dishes' as const,
    label: '菜品',
    icon: '🍽️',
    url: '/pages-merchant/dishes/dishes',
    badge: 0,
  },
]

function go(item: (typeof items)[number]) {
  if (item.key === props.active) return
  uni.redirectTo({ url: item.url })
}
</script>

<template>
  <view class="merchant-nav">
    <view class="merchant-nav-inner">
      <view
        v-for="item in items"
        :key="item.key"
        class="nav-item"
        :class="{ active: item.key === active }"
        @tap="go(item)"
      >
        <view class="nav-icon">
          {{ item.icon }}
          <view v-if="item.badge" class="nav-badge">{{ item.badge }}</view>
        </view>
        <text class="nav-label">{{ item.label }}</text>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.merchant-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  display: flex;
  justify-content: center;
  background: rgba(255, 255, 255, 0.97);
  border-top: 2rpx solid $line;
  padding: 12rpx 0 calc(env(safe-area-inset-bottom) + 8rpx);
  backdrop-filter: blur(16rpx);
}

.merchant-nav-inner {
  display: flex;
  width: 100%;
  max-width: 1180px;
}

.nav-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
  color: $muted;
  padding: 6rpx 0;
}

.nav-item.active {
  color: $brand;
}

.nav-icon {
  position: relative;
  font-size: 38rpx;
  line-height: 1.1;
  filter: grayscale(0.2);
}

.nav-item.active .nav-icon {
  filter: none;
}

.nav-badge {
  position: absolute;
  top: -10rpx;
  right: -18rpx;
  min-width: 30rpx;
  height: 30rpx;
  padding: 0 6rpx;
  border-radius: 999rpx;
  background: $danger;
  color: #fff;
  font-size: 18rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.nav-label {
  font-size: 20rpx;
  font-weight: 600;
}
</style>
