<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import MerchantNav from '@/components/MerchantNav.vue'
import { db } from '@/services/db'
import { loadAdminCalls, markServiceCallDone } from '@/services/appService'
import { requireStaff } from '@/services/auth'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import { formatDateTime, timeAgo } from '@/utils/format'

type TabKey = 'pending' | 'done' | 'all'

const activeTab = ref<TabKey>('pending')

useLiveRefresh(15000, () => loadAdminCalls('all'), { scope: 'admin' })

const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'pending', label: '待处理' },
  { key: 'done', label: '已处理' },
  { key: 'all', label: '全部' },
]

const counts = computed<Record<TabKey, number>>(() => ({
  pending: db.serviceCalls.filter((call) => call.status === 'pending').length,
  done: db.serviceCalls.filter((call) => call.status === 'done').length,
  all: db.serviceCalls.length,
}))

const calls = computed(() => {
  const list =
    activeTab.value === 'all'
      ? db.serviceCalls.slice()
      : db.serviceCalls.filter((call) => call.status === activeTab.value)
  return list.sort((a, b) => b.createdAt - a.createdAt)
})

async function handleDone(callId: string) {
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
  <view class="page merchant-page service-page">
    <view class="page-head">
      <view>
        <view class="eyebrow">服务呼叫</view>
        <view class="title">呼叫队列</view>
        <view class="sub">顾客呼叫服务员或请求结账会出现在这里</view>
      </view>
      <view class="head-badge" :class="{ alert: counts.pending > 0 }">
        {{ counts.pending }} 待处理
      </view>
    </view>

    <view class="tabs">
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
    </view>

    <view v-if="!calls.length" class="card empty-card">
      <text class="empty-emoji">🛎️</text>
      <view class="empty-title">暂无{{ tabs.find((t) => t.key === activeTab)?.label }}呼叫</view>
      <view class="small muted">顾客需要帮助时会实时出现在这里</view>
    </view>

    <view v-else class="call-list">
      <view
        v-for="call in calls"
        :key="call.id"
        class="call-card"
        :class="{ done: call.status === 'done' }"
      >
        <view class="call-icon">
          {{ call.type === 'checkout' ? '🧾' : '🛎️' }}
        </view>
        <view class="call-main">
          <view class="call-head">
            <view class="row">
              <text class="table-pill">{{ call.tableNo }}</text>
              <text class="call-type">
                {{ call.type === 'checkout' ? '请求结账' : '呼叫服务员' }}
              </text>
            </view>
            <text class="call-time">{{ timeAgo(call.createdAt) }}</text>
          </view>
          <view class="call-note">{{ call.note || '顾客未填写备注' }}</view>
          <view class="call-foot">
            <text class="call-created">{{ formatDateTime(call.createdAt) }}</text>
            <view v-if="call.status === 'pending'" class="done-btn" @tap="handleDone(call.id)">
              标记已处理
            </view>
            <text v-else class="done-label">
              已处理 {{ call.doneAt ? formatDateTime(call.doneAt) : '' }}
            </text>
          </view>
        </view>
      </view>
    </view>

    <MerchantNav active="service" />
  </view>
</template>

<style lang="scss" scoped>
.service-page {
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
  background: $card;
  border: 2rpx solid $line;
  font-size: 21rpx;
  color: $text-2;
  font-weight: 700;
}

.head-badge.alert {
  background: $danger;
  border-color: $danger;
  color: #fff;
}

.tabs {
  display: flex;
  gap: 12rpx;
  margin-bottom: 20rpx;
}

.tab {
  display: flex;
  align-items: center;
  gap: 8rpx;
  height: 66rpx;
  padding: 0 26rpx;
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

.call-list {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.call-card {
  display: flex;
  gap: 16rpx;
  padding: 24rpx;
  border-radius: $radius-lg;
  background: $card;
  box-shadow: $shadow-soft;
  border-left: 8rpx solid $accent;
}

.call-card.done {
  border-left-color: #d9cdc4;
  opacity: 0.7;
}

.call-icon {
  width: 70rpx;
  height: 70rpx;
  border-radius: 20rpx;
  background: $brand-soft;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34rpx;
  flex-shrink: 0;
}

.call-main {
  flex: 1;
  min-width: 0;
}

.call-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.table-pill {
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
  background: $brand;
  color: #fff;
  font-size: 19rpx;
  font-weight: 700;
}

.call-type {
  margin-left: 10rpx;
  font-size: 24rpx;
  font-weight: 700;
}

.call-time {
  font-size: 19rpx;
  color: $muted;
}

.call-note {
  margin-top: 8rpx;
  font-size: 22rpx;
  color: $text-2;
  line-height: 1.5;
}

.call-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12rpx;
}

.call-created {
  font-size: 19rpx;
  color: $muted;
}

.done-btn {
  height: 56rpx;
  padding: 0 22rpx;
  border-radius: 999rpx;
  background: $brand;
  color: #fff;
  font-size: 21rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
}

.done-label {
  font-size: 19rpx;
  color: $success;
}

/* #ifdef H5 */
@media (min-width: 900px) {
  .call-list {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
  }

  .call-card {
    flex: 0 0 48.5%;
  }
}
/* #endif */
</style>
