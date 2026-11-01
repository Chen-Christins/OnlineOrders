<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { db } from '@/services/db'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import { loadPublicData } from '@/services/appService'

const selectedTable = ref('')
const tables = computed(() => db.tables)
const config = computed(() => db.config)

useLiveRefresh(15000, loadPublicData)

function sessionOf(tableNo: string) {
  return db.sessions.find((s) => s.tableNo === tableNo && s.status !== 'closed')
}

function statusText(tableNo: string) {
  const session = sessionOf(tableNo)
  if (session) {
    return session.status === 'settling' ? '待结账' : '使用中'
  }
  return tables.value.find((table) => table.no === tableNo)?.active
    ? '使用中'
    : ''
}

function startOrder() {
  if (!selectedTable.value) {
    uni.showToast({ title: '请先选择桌号', icon: 'none' })
    return
  }
  uni.navigateTo({
    url: `/pages/table/confirm?tableNo=${encodeURIComponent(selectedTable.value)}`,
  })
}

function parseTableFromText(text: string): string | null {
  const direct = db.tables.find((table) => table.no === text.trim().toUpperCase())
  if (direct) return direct.no

  const matched = /tableNo=([A-Za-z0-9_-]+)/.exec(text)
  if (matched) {
    const value = decodeURIComponent(matched[1]).toUpperCase()
    const table = db.tables.find((item) => item.no === value)
    return table ? table.no : value
  }

  const sceneMatch = /[?&]scene=([^&]+)/.exec(text)
  if (sceneMatch) {
    const scene = decodeURIComponent(sceneMatch[1])
    const sceneTable = /tableNo=([A-Za-z0-9_-]+)/.exec(scene)
    const value = (sceneTable ? sceneTable[1] : scene).toUpperCase()
    const table = db.tables.find((item) => item.no === value)
    return table ? table.no : value
  }
  return null
}

function scanTable() {
  // #ifdef MP-WEIXIN
  uni.scanCode({
    success: (res) => {
      const tableNo = parseTableFromText(res.result || '')
      if (!tableNo) {
        uni.showToast({ title: '未识别到桌号', icon: 'none' })
        return
      }
      selectedTable.value = tableNo
      startOrder()
    },
    fail: () => {
      uni.showToast({ title: '已取消扫码', icon: 'none' })
    },
  })
  // #endif

  // #ifdef H5
  uni.showToast({ title: 'H5 演示请直接选择桌号', icon: 'none' })
  // #endif
}

function goMerchant() {
  uni.navigateTo({ url: '/pages-merchant/dashboard/dashboard' })
}

function goMine() {
  uni.navigateTo({ url: '/pages/mine/mine' })
}

onLoad((query: any) => {
  const rawTable = query?.tableNo ? decodeURIComponent(String(query.tableNo)) : ''
  const scene = query?.scene ? decodeURIComponent(String(query.scene)) : ''
  const sceneMatch = /tableNo=([A-Za-z0-9_-]+)/.exec(scene)
  const tableNo = String(
    rawTable || (sceneMatch ? sceneMatch[1] : scene),
  )
    .trim()
    .toUpperCase()
  if (tableNo) {
    selectedTable.value = tableNo
    startOrder()
  }
})
</script>

<template>
  <view class="page customer-page index-page">
    <view class="hero">
      <view class="hero-bubble bubble-1" />
      <view class="hero-bubble bubble-2" />
      <view class="hero-top">
        <text class="hero-badge">堂食点餐</text>
        <text class="hero-time">{{ config.businessHours }}</text>
      </view>
      <view class="hero-title">{{ config.name }}</view>
      <view class="hero-slogan">{{ config.slogan }}</view>
      <view class="hero-emoji">🍜</view>
    </view>

    <view class="notice">
      <text class="notice-icon">📢</text>
      <text class="notice-text">{{ config.notice }}</text>
    </view>

    <view class="card table-card">
      <view class="row between table-head">
        <view>
          <view class="section-title">选择你的桌号</view>
          <view class="small muted">扫码会更快，也可以手动选择</view>
        </view>
        <view class="scan-btn" @tap="scanTable">
          <text class="scan-icon">▣</text>
          <text>扫码</text>
        </view>
      </view>

      <view class="table-grid">
        <view
          v-for="table in tables"
          :key="table.no"
          class="table-chip"
          :class="{ active: selectedTable === table.no }"
          @tap="selectedTable = table.no"
        >
          <view class="table-no">{{ table.no }}</view>
          <view class="table-meta">{{ table.seats }}人 · {{ table.zone }}</view>
          <view v-if="statusText(table.no)" class="table-status">
            {{ statusText(table.no) }}
          </view>
        </view>
      </view>
    </view>

    <view class="start-btn" :class="{ disabled: !selectedTable }" @tap="startOrder">
      <text v-if="selectedTable">开始点餐 · {{ selectedTable }}</text>
      <text v-else>请选择桌号</text>
    </view>

    <view class="quick-links">
      <view class="quick-link" @tap="goMine">
        <text class="quick-icon">🧾</text>
        <text>我的订单</text>
      </view>
      <view class="quick-link" @tap="goMerchant">
        <text class="quick-icon">🧑‍🍳</text>
        <text>商家入口</text>
      </view>
    </view>

    <view class="footer">
      演示版 · 数据保存在本机 · 不产生真实扣款
    </view>
  </view>
</template>

<style lang="scss" scoped>
.index-page {
  padding-top: 20rpx;
}

.hero {
  position: relative;
  overflow: hidden;
  padding: 40rpx 36rpx 44rpx;
  border-radius: 40rpx;
  background: linear-gradient(135deg, #f47a45 0%, $brand 55%, #d8431f 100%);
  color: #fff;
  box-shadow: 0 20rpx 50rpx rgba(216, 67, 31, 0.28);
}

.hero-bubble {
  position: absolute;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
}

.bubble-1 {
  width: 320rpx;
  height: 320rpx;
  right: -110rpx;
  top: -120rpx;
}

.bubble-2 {
  width: 180rpx;
  height: 180rpx;
  right: 90rpx;
  bottom: -100rpx;
}

.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: relative;
  z-index: 1;
}

.hero-badge {
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.2);
  font-size: 22rpx;
  font-weight: 600;
  letter-spacing: 2rpx;
}

.hero-time {
  font-size: 22rpx;
  opacity: 0.8;
}

.hero-title {
  position: relative;
  z-index: 1;
  margin-top: 30rpx;
  font-size: 58rpx;
  font-weight: 800;
  letter-spacing: 4rpx;
}

.hero-slogan {
  position: relative;
  z-index: 1;
  margin-top: 10rpx;
  font-size: 26rpx;
  opacity: 0.86;
}

.hero-emoji {
  position: absolute;
  right: 40rpx;
  bottom: 20rpx;
  font-size: 110rpx;
  transform: rotate(-8deg);
  opacity: 0.95;
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  margin: 24rpx 4rpx;
  padding: 20rpx 24rpx;
  background: #fff8e8;
  border-radius: 20rpx;
  color: #8a6412;
  font-size: 23rpx;
  line-height: 1.5;
}

.notice-icon {
  font-size: 26rpx;
  flex-shrink: 0;
}

.table-card {
  padding: 30rpx 28rpx;
}

.table-head {
  align-items: flex-start;
  margin-bottom: 24rpx;
}

.scan-btn {
  display: flex;
  align-items: center;
  gap: 8rpx;
  height: 60rpx;
  padding: 0 24rpx;
  border-radius: 999rpx;
  background: $brand-soft;
  color: $brand;
  font-size: 24rpx;
  font-weight: 700;
  flex-shrink: 0;
}

.scan-icon {
  font-size: 26rpx;
}

.table-grid {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  justify-content: space-between;
}

.table-chip {
  position: relative;
  flex: 0 0 32%;
  width: 32%;
  margin-bottom: 16rpx;
  padding: 18rpx 10rpx;
  border-radius: 20rpx;
  background: #f8f4f0;
  border: 2rpx solid transparent;
  text-align: center;
  transition: all 0.15s ease;
}

.table-chip.active {
  background: $brand-soft;
  border-color: $brand;
  box-shadow: 0 8rpx 20rpx rgba(232, 85, 45, 0.15);
}

.table-no {
  font-size: 32rpx;
  font-weight: 800;
  letter-spacing: 2rpx;
}

.table-chip.active .table-no {
  color: $brand;
}

.table-meta {
  margin-top: 2rpx;
  font-size: 19rpx;
  color: $muted;
}

.table-status {
  position: absolute;
  top: -8rpx;
  right: -4rpx;
  padding: 0 8rpx;
  height: 30rpx;
  border-radius: 999rpx;
  background: $accent;
  color: #fff;
  font-size: 17rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
}

.start-btn {
  margin-top: 28rpx;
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

.start-btn.disabled {
  background: #d9cdc4;
  box-shadow: none;
}

.quick-links {
  display: flex;
  gap: 20rpx;
  margin-top: 24rpx;
}

.quick-link {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 84rpx;
  border-radius: 20rpx;
  background: $card;
  font-size: 25rpx;
  font-weight: 600;
  color: $text-2;
  box-shadow: $shadow-soft;
}

.quick-icon {
  font-size: 30rpx;
}

.footer {
  margin-top: 32rpx;
  text-align: center;
  font-size: 21rpx;
  color: #b7a79c;
}
</style>
