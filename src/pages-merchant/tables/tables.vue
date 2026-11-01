<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import MerchantNav from '@/components/MerchantNav.vue'
import { db } from '@/services/db'
import {
  calcSessionBill,
  closeSession,
  ensureSession,
  findSession,
  loadAdminOverview,
  sessionOrders,
  settleSession,
} from '@/services/appService'
import { requireStaff } from '@/services/auth'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import OrderStatusTag from '@/components/OrderStatusTag.vue'
import {
  PAY_STATUS_LABEL,
  PAY_TIMING_LABEL,
  SESSION_STATUS_LABEL,
} from '@/types'
import { elapsedText, formatDateTime, formatPrice } from '@/utils/format'

useLiveRefresh(15000, loadAdminOverview, { scope: 'admin' })

const sheetVisible = ref(false)
const selectedSessionId = ref('')

const activeSessions = computed(() =>
  db.sessions.filter((session) => session.status !== 'closed'),
)
const selectedSession = computed(() =>
  selectedSessionId.value ? findSession(selectedSessionId.value) : undefined,
)
const selectedOrders = computed(() =>
  selectedSession.value ? sessionOrders(selectedSession.value.id) : [],
)
const selectedBill = computed(() =>
  selectedSession.value
    ? calcSessionBill(selectedSession.value.id)
    : { total: 0, paid: 0, unpaid: 0 },
)

const freeCount = computed(
  () =>
    db.tables.filter(
      (table) =>
        !activeSessions.value.some((session) => session.tableNo === table.no),
    ).length,
)
const diningCount = computed(
  () =>
    activeSessions.value.filter(
      (session) => session.status === 'ordering' || session.status === 'dining',
    ).length,
)
const settlingCount = computed(
  () => activeSessions.value.filter((session) => session.status === 'settling').length,
)

const tableRows = computed(() =>
  db.tables.map((table) => {
    const session = db.sessions.find(
      (item) => item.tableNo === table.no && item.status !== 'closed',
    )
    return {
      no: table.no,
      seats: table.seats,
      zone: table.zone,
      active: !!session,
      settling: session?.status === 'settling',
      statusLabel: session ? SESSION_STATUS_LABEL[session.status] : '空闲',
      bill: session ? calcSessionBill(session.id) : null,
      rounds: session?.orderIds.length ?? 0,
      elapsed: session ? elapsedText(session.openedAt) : '',
    }
  }),
)

function sessionFor(tableNo: string) {
  return db.sessions.find(
    (session) => session.tableNo === tableNo && session.status !== 'closed',
  )
}

async function openTable(tableNo: string) {
  try {
    const session = await ensureSession(tableNo)
    uni.showToast({ title: `${tableNo} 已开台`, icon: 'success' })
    selectedSessionId.value = session.id
    sheetVisible.value = true
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '开台失败',
      icon: 'none',
    })
  }
}

function goSettings() {
  uni.navigateTo({ url: '/pages-merchant/settings/settings' })
}

onLoad(() => {
  requireStaff()
})

function viewTable(tableNo: string) {
  const session = sessionFor(tableNo)
  if (!session) {
    openTable(tableNo)
    return
  }
  selectedSessionId.value = session.id
  sheetVisible.value = true
}

function settle(tableNo: string) {
  const session = sessionFor(tableNo)
  if (!session) return
  const bill = calcSessionBill(session.id)
  uni.showModal({
    title: '确认结账',
    content: `收取 ${formatPrice(bill.unpaid)} 元（现金/前台），并标记本桌已结清？`,
    confirmText: '确认结账',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await settleSession(session.id, 'cash')
        uni.showToast({ title: '已结账', icon: 'success' })
      } catch (error) {
        uni.showToast({
          title: error instanceof Error ? error.message : '结账失败',
          icon: 'none',
        })
      }
    },
  })
}

function clearTable(tableNo: string) {
  const session = sessionFor(tableNo)
  if (!session) return
  uni.showModal({
    title: '清台',
    content: `确认 ${tableNo} 桌已离店并清台吗？清台后桌台将变为空闲。`,
    confirmText: '确认清台',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await closeSession(session.id)
        sheetVisible.value = false
        uni.showToast({ title: '已清台', icon: 'success' })
      } catch (error) {
        uni.showToast({
          title: error instanceof Error ? error.message : '清台失败',
          icon: 'none',
        })
      }
    },
  })
}
</script>

<template>
  <view class="page merchant-page tables-page">
    <view class="page-head">
      <view>
        <view class="eyebrow">桌台管理</view>
        <view class="title">桌台看板</view>
        <view class="sub">
          空闲 {{ freeCount }} · 就餐中 {{ diningCount }} · 待结账 {{ settlingCount }}
        </view>
      </view>
      <view class="head-actions">
        <view class="head-badge">{{ db.tables.length }} 桌</view>
        <view class="manage-btn" @tap="goSettings">管理桌台</view>
      </view>
    </view>

    <view class="table-grid">
      <view
        v-for="row in tableRows"
        :key="row.no"
        class="table-card"
        :class="{ active: row.active, settling: row.settling }"
        @tap="viewTable(row.no)"
      >
        <view class="card-top">
          <view>
            <view class="table-no">{{ row.no }}</view>
            <view class="table-meta">{{ row.seats }} 人 · {{ row.zone }}</view>
          </view>
          <view
            class="status-chip"
            :class="{ busy: row.active, settling: row.settling }"
          >
            {{ row.statusLabel }}
          </view>
        </view>

        <template v-if="row.active">
          <view class="table-bill">
            <view class="bill-main">
              <text class="bill-label">消费</text>
              <text class="bill-value">
                ¥{{ formatPrice(row.bill?.total || 0) }}
              </text>
            </view>
            <view class="bill-sub">
              待收 ¥{{ formatPrice(row.bill?.unpaid || 0) }}
            </view>
          </view>
          <view class="table-info-line">
            第 {{ row.rounds }} 轮 · {{ row.elapsed }}
          </view>
          <view class="table-actions">
            <view class="t-btn" @tap.stop="viewTable(row.no)">账单</view>
            <view
              v-if="(row.bill?.unpaid || 0) > 0"
              class="t-btn primary"
              @tap.stop="settle(row.no)"
            >
              结账
            </view>
            <view v-else class="t-btn success" @tap.stop="clearTable(row.no)">
              清台
            </view>
          </view>
        </template>

        <template v-else>
          <view class="free-hint">扫码即可开台，也可手动开台</view>
          <view class="table-actions">
            <view class="t-btn primary block" @tap.stop="openTable(row.no)">
              开台
            </view>
          </view>
        </template>
      </view>
    </view>

    <MerchantNav active="tables" />

    <view v-if="sheetVisible && selectedSession" class="sheet-root">
      <view class="sheet-mask" @tap="sheetVisible = false" />
      <view class="sheet">
        <view class="sheet-head">
          <view>
            <view class="sheet-title">
              {{ selectedSession.tableNo }} 桌
              <text class="sheet-status">
                {{ SESSION_STATUS_LABEL[selectedSession.status] }}
              </text>
            </view>
            <view class="sheet-sub">
              开台 {{ formatDateTime(selectedSession.openedAt) }} ·
              {{ PAY_TIMING_LABEL[selectedSession.payTiming] }}
            </view>
          </view>
          <view class="sheet-close" @tap="sheetVisible = false">✕</view>
        </view>

        <view class="sheet-bill">
          <view class="sheet-bill-item">
            <text class="sheet-bill-label">消费</text>
            <text class="sheet-bill-value">¥{{ formatPrice(selectedBill.total) }}</text>
          </view>
          <view class="sheet-bill-item">
            <text class="sheet-bill-label">已付</text>
            <text class="sheet-bill-value">¥{{ formatPrice(selectedBill.paid) }}</text>
          </view>
          <view class="sheet-bill-item">
            <text class="sheet-bill-label">待收</text>
            <text class="sheet-bill-value unpaid">¥{{ formatPrice(selectedBill.unpaid) }}</text>
          </view>
        </view>

        <scroll-view scroll-y class="sheet-body">
          <view v-if="!selectedOrders.length" class="empty">
            <text class="empty-emoji">🍽️</text>
            本桌尚未点餐
          </view>
          <view v-for="order in selectedOrders" :key="order.id" class="sheet-order">
            <view class="row between">
              <view class="row">
                <text class="round-no">第 {{ order.round }} 轮</text>
                <text class="round-time">{{ formatDateTime(order.createdAt) }}</text>
              </view>
              <OrderStatusTag :status="order.status" />
            </view>
            <view class="sheet-items">
              {{ order.items.map((item) => `${item.name} x${item.qty}`).join('、') }}
            </view>
            <view class="row between sheet-order-foot">
              <text class="sheet-pay">{{ PAY_STATUS_LABEL[order.payStatus] }}</text>
              <text class="sheet-total">¥{{ formatPrice(order.itemTotal) }}</text>
            </view>
          </view>
        </scroll-view>

        <view v-if="selectedSession.status !== 'closed'" class="sheet-actions">
          <view
            v-if="selectedBill.unpaid > 0"
            class="btn btn-primary sheet-btn"
            @tap="settle(selectedSession.tableNo)"
          >
            结账 ¥{{ formatPrice(selectedBill.unpaid) }}
          </view>
          <view
            v-else
            class="btn btn-primary sheet-btn"
            @tap="clearTable(selectedSession.tableNo)"
          >
            清台
          </view>
          <view class="btn btn-ghost sheet-btn" @tap="sheetVisible = false">
            关闭
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.tables-page {
  padding-bottom: calc(env(safe-area-inset-bottom) + 170rpx);
}

.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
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
  font-size: 42rpx;
  font-weight: 800;
}

.sub {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $muted;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-shrink: 0;
  margin-top: 10rpx;
}

.head-badge {
  flex-shrink: 0;
  padding: 6rpx 18rpx;
  border-radius: 999rpx;
  background: $card;
  border: 2rpx solid $line;
  font-size: 21rpx;
  color: $text-2;
  font-weight: 600;
}

.manage-btn {
  flex-shrink: 0;
  height: 60rpx;
  padding: 0 22rpx;
  border-radius: 999rpx;
  background: $brand;
  color: #fff;
  font-size: 22rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
}

.table-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx;
}

.table-card {
  flex: 0 0 48.5%;
  padding: 22rpx;
  border-radius: 28rpx;
  background: $card;
  box-shadow: $shadow-soft;
  border: 2rpx solid transparent;
}

.table-card.active {
  border-color: #f3d9cb;
}

.table-card.settling {
  background: #fffaf0;
  border-color: #f0d9ab;
}

.card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10rpx;
}

.table-no {
  font-size: 40rpx;
  font-weight: 800;
  letter-spacing: 2rpx;
  line-height: 1.1;
}

.table-meta {
  margin-top: 2rpx;
  font-size: 19rpx;
  color: $muted;
}

.status-chip {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  background: #f3efec;
  color: $muted;
  font-size: 18rpx;
  font-weight: 700;
  flex-shrink: 0;
}

.status-chip.busy {
  background: $brand-soft;
  color: $brand;
}

.status-chip.settling {
  background: #fff1d6;
  color: #a87500;
}

.table-bill {
  margin-top: 18rpx;
}

.bill-main {
  display: flex;
  align-items: baseline;
  gap: 6rpx;
}

.bill-label {
  font-size: 19rpx;
  color: $muted;
}

.bill-value {
  font-size: 34rpx;
  font-weight: 800;
}

.bill-sub {
  margin-top: 2rpx;
  font-size: 19rpx;
  color: $warning;
}

.table-info-line {
  margin-top: 6rpx;
  font-size: 19rpx;
  color: $muted;
}

.table-actions {
  display: flex;
  gap: 10rpx;
  margin-top: 16rpx;
}

.t-btn {
  flex: 1;
  height: 56rpx;
  border-radius: 999rpx;
  background: #f6f1ed;
  color: $text-2;
  font-size: 21rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}

.t-btn.primary {
  background: $brand;
  color: #fff;
}

.t-btn.success {
  background: #e6f5ed;
  color: $success;
}

.t-btn.block {
  flex: 1;
}

.free-hint {
  margin-top: 18rpx;
  min-height: 64rpx;
  font-size: 19rpx;
  color: $muted;
  line-height: 1.4;
}

.sheet-root {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 60;
}

.sheet-mask {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(30, 18, 12, 0.45);
}

.sheet {
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 100%;
  max-width: 750rpx;
  max-height: 84vh;
  display: flex;
  flex-direction: column;
  background: $card;
  border-radius: 40rpx 40rpx 0 0;
  padding: 30rpx 28rpx calc(env(safe-area-inset-bottom) + 24rpx);
}

.sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.sheet-title {
  font-size: 36rpx;
  font-weight: 800;
}

.sheet-status {
  margin-left: 10rpx;
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: $brand-soft;
  color: $brand;
  font-size: 19rpx;
  font-weight: 600;
  vertical-align: middle;
}

.sheet-sub {
  margin-top: 4rpx;
  font-size: 20rpx;
  color: $muted;
}

.sheet-close {
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: $muted;
  font-size: 30rpx;
}

.sheet-bill {
  display: flex;
  gap: 12rpx;
  margin-top: 20rpx;
  padding: 18rpx 20rpx;
  border-radius: 20rpx;
  background: #faf6f2;
}

.sheet-bill-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2rpx;
}

.sheet-bill-label {
  font-size: 19rpx;
  color: $muted;
}

.sheet-bill-value {
  font-size: 28rpx;
  font-weight: 800;
}

.sheet-bill-value.unpaid {
  color: $warning;
}

.sheet-body {
  flex: 1;
  min-height: 0;
  max-height: 46vh;
  margin-top: 8rpx;
}

.sheet-order {
  padding: 18rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.round-no {
  font-size: 24rpx;
  font-weight: 700;
}

.round-time {
  margin-left: 10rpx;
  font-size: 19rpx;
  color: $muted;
}

.sheet-items {
  margin-top: 6rpx;
  font-size: 21rpx;
  color: $text-2;
  line-height: 1.5;
}

.sheet-order-foot {
  margin-top: 8rpx;
}

.sheet-pay {
  font-size: 19rpx;
  color: $warning;
}

.sheet-total {
  font-size: 24rpx;
  font-weight: 700;
}

.sheet-actions {
  display: flex;
  gap: 14rpx;
  margin-top: 20rpx;
}

/* H5 宽屏下改为居中弹窗，避免账单详情贴在屏幕底部 */
/* #ifdef H5 */
.sheet {
  top: 50%;
  bottom: auto;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 680px;
  max-width: calc(100vw - 48px);
  max-height: 84vh;
  border-radius: 32rpx;
  padding: 32rpx 32rpx 28rpx;
}

.sheet-body {
  max-height: 48vh;
}
/* #endif */

.sheet-btn {
  flex: 1;
  height: 80rpx;
  font-size: 27rpx;
}

/* #ifdef H5 */
@media (min-width: 900px) {
  .table-card {
    flex-basis: 23%;
  }
}
/* #endif */
</style>
