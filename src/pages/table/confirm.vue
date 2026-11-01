<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { db } from '@/services/db'
import {
  calcSessionBill,
  ensureSession,
  findActiveSession,
  loadActiveSession,
  loadTables,
} from '@/services/appService'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import { formatPrice, elapsedText } from '@/utils/format'
import { SESSION_STATUS_LABEL } from '@/types'

const tableNo = ref('')
const table = computed(() => db.tables.find((item) => item.no === tableNo.value))
const session = computed(() => findActiveSession(tableNo.value))
const bill = computed(() =>
  session.value ? calcSessionBill(session.value.id) : null,
)

useLiveRefresh(10000, async () => {
  if (!tableNo.value) return
  await loadTables()
  await loadActiveSession(tableNo.value)
})

async function start() {
  if (!tableNo.value) {
    uni.showToast({ title: '缺少桌号', icon: 'none' })
    return
  }
  try {
    const target = await ensureSession(tableNo.value)
    uni.navigateTo({
      url: `/pages/menu/menu?tableNo=${encodeURIComponent(
        tableNo.value,
      )}&sessionId=${target.id}`,
    })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '开台失败',
      icon: 'none',
    })
  }
}

function changeTable() {
  uni.navigateBack()
}

onLoad((query: any) => {
  tableNo.value = String(query?.tableNo || '').toUpperCase()
  if (!tableNo.value) {
    uni.redirectTo({ url: '/pages/index/index' })
  }
})
</script>

<template>
  <view class="page customer-page confirm-page">
    <view class="table-hero">
      <view class="table-label">您的桌号</view>
      <view class="table-number">{{ tableNo }}</view>
      <view class="table-sub">
        {{ table ? `${table.seats} 人桌 · ${table.zone}` : '扫码桌台' }}
      </view>
      <view v-if="session" class="status-pill">
        {{ SESSION_STATUS_LABEL[session.status] }} ·
        {{ elapsedText(session.openedAt) }}
      </view>
      <view v-else class="status-pill">空闲 · 即将开台</view>
    </view>

    <view v-if="session && bill" class="card session-card">
      <view class="row between">
        <text class="section-title">本桌正在进行中</text>
        <text class="tag tag--warning">{{ SESSION_STATUS_LABEL[session.status] }}</text>
      </view>
      <view class="bill-row">
        <view class="bill-item">
          <text class="bill-value">¥{{ formatPrice(bill.total) }}</text>
          <text class="bill-label">当前消费</text>
        </view>
        <view class="bill-item">
          <text class="bill-value">{{ session.orderIds.length }}</text>
          <text class="bill-label">已点轮次</text>
        </view>
        <view class="bill-item">
          <text class="bill-value">{{ elapsedText(session.openedAt) }}</text>
          <text class="bill-label">用餐时长</text>
        </view>
      </view>
      <view class="join-tip">
        同桌多人可分别扫码，各自点餐会合并到本桌账单
      </view>
    </view>

    <view class="card tips-card">
      <view class="tip-row">
        <text class="tip-icon">1</text>
        <text>浏览菜单，选择规格和加料后加入购物车</text>
      </view>
      <view class="tip-row">
        <text class="tip-icon">2</text>
        <text>下单后厨房开始制作，用餐中可随时加菜</text>
      </view>
      <view class="tip-row">
        <text class="tip-icon">3</text>
        <text>支持先付或餐后结账，以门店设置为准</text>
      </view>
      <view class="tip-row">
        <text class="tip-icon">4</text>
        <text>需要帮助可呼叫服务员，餐后请到前台或在线结账</text>
      </view>
    </view>

    <view class="start-btn" @tap="start">
      {{ session && session.orderIds.length ? '继续点餐' : '开始点餐' }}
    </view>
    <view class="change-link" @tap="changeTable">不是这桌？重新选择</view>
  </view>
</template>

<style lang="scss" scoped>
.confirm-page {
  padding-top: 32rpx;
}

.table-hero {
  padding: 46rpx 32rpx 38rpx;
  border-radius: 40rpx;
  background: linear-gradient(150deg, #fff 0%, #fff4ee 55%, #ffe4d6 100%);
  text-align: center;
  box-shadow: $shadow;
  position: relative;
  overflow: hidden;
}

.table-label {
  font-size: 24rpx;
  color: $muted;
  letter-spacing: 4rpx;
}

.table-number {
  margin-top: 6rpx;
  font-size: 100rpx;
  font-weight: 800;
  letter-spacing: 8rpx;
  color: $brand;
  line-height: 1.1;
}

.table-sub {
  margin-top: 4rpx;
  font-size: 25rpx;
  color: $text-2;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  margin-top: 18rpx;
  padding: 8rpx 22rpx;
  border-radius: 999rpx;
  background: #fff;
  color: $text-2;
  font-size: 22rpx;
  font-weight: 600;
  box-shadow: 0 6rpx 16rpx rgba(64, 40, 24, 0.06);
}

.session-card {
  margin-top: 24rpx;
}

.bill-row {
  display: flex;
  margin-top: 24rpx;
}

.bill-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.bill-item + .bill-item {
  border-left: 2rpx solid $line;
  padding-left: 24rpx;
}

.bill-value {
  font-size: 32rpx;
  font-weight: 800;
  color: $text;
}

.bill-label {
  font-size: 21rpx;
  color: $muted;
}

.join-tip {
  margin-top: 22rpx;
  padding: 16rpx 20rpx;
  border-radius: 16rpx;
  background: $brand-soft;
  color: $brand-dark;
  font-size: 22rpx;
  line-height: 1.5;
}

.tips-card {
  margin-top: 24rpx;
}

.tip-row {
  display: flex;
  align-items: flex-start;
  gap: 16rpx;
  font-size: 24rpx;
  color: $text-2;
  line-height: 1.6;
}

.tip-row + .tip-row {
  margin-top: 16rpx;
}

.tip-icon {
  flex-shrink: 0;
  width: 34rpx;
  height: 34rpx;
  margin-top: 2rpx;
  border-radius: 50%;
  background: $brand-soft;
  color: $brand;
  font-size: 20rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.start-btn {
  margin-top: 32rpx;
  height: 100rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  font-size: 32rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 16rpx 36rpx rgba(232, 85, 45, 0.26);
}

.change-link {
  margin-top: 24rpx;
  text-align: center;
  font-size: 24rpx;
  color: $muted;
}
</style>
