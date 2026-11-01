<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { db } from '@/services/db'
import {
  calcSessionBill,
  findOrder,
  findSession,
  loadOrderDetail,
  loadSessionDetail,
  payOrder,
  paySession,
} from '@/services/appService'
import {
  payMethodOptions,
  type PayMethodId,
  type PayOutcome,
} from '@/services/payment'
import { formatPrice } from '@/utils/format'

const orderId = ref('')
const sessionId = ref('')
const method = ref<PayMethodId>('wechat')
const paying = ref(false)
const paidLocal = ref(false)

const order = computed(() =>
  orderId.value ? findOrder(orderId.value) : undefined,
)
const session = computed(() =>
  sessionId.value ? findSession(sessionId.value) : undefined,
)
const bill = computed(() =>
  session.value ? calcSessionBill(session.value.id) : null,
)
const amount = computed(() => {
  if (order.value) return order.value.itemTotal
  if (bill.value) return bill.value.unpaid
  return 0
})
const targetLabel = computed(() => {
  if (order.value) return `${order.value.tableNo} 桌 · 第 ${order.value.round} 轮`
  if (session.value) return `${session.value.tableNo} 桌 · 本桌账单`
  return ''
})
const isCancelled = computed(() => order.value?.status === 'cancelled')
const alreadyPaid = computed(() => {
  if (paidLocal.value) return true
  if (isCancelled.value) return false
  if (order.value) return order.value.payStatus === 'paid'
  if (bill.value) return bill.value.unpaid <= 0
  return false
})

function chooseMethod(id: PayMethodId) {
  const option = payMethodOptions.find((item) => item.id === id)
  if (!option?.available) {
    uni.showToast({ title: '支付宝即将开放', icon: 'none' })
    return
  }
  method.value = id
}

async function pay(outcome: PayOutcome) {
  if (paying.value) return
  if (!order.value && !session.value) {
    uni.showToast({ title: '支付目标不存在', icon: 'none' })
    return
  }
  if (isCancelled.value) {
    uni.showToast({ title: '订单已取消，无法支付', icon: 'none' })
    return
  }
  if (alreadyPaid.value) {
    uni.showToast({ title: '当前账单已结清', icon: 'none' })
    return
  }

  paying.value = true
  try {
    const result = order.value
      ? await payOrder(order.value.id, method.value, outcome)
      : await paySession(session.value!.id, method.value, outcome)

    if (!result.success) {
      uni.showToast({ title: result.message || '支付未完成', icon: 'none' })
      return
    }

    paidLocal.value = true
    if (order.value) {
      uni.showToast({ title: '支付成功', icon: 'success' })
      setTimeout(() => {
        uni.redirectTo({
          url: `/pages/order/detail?id=${orderId.value}`,
        })
      }, 500)
      return
    }

    uni.showToast({ title: '结账成功', icon: 'success' })
    setTimeout(() => {
      uni.redirectTo({
        url: `/pages/session/session?sessionId=${sessionId.value}`,
      })
    }, 500)
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '支付失败',
      icon: 'none',
    })
  } finally {
    paying.value = false
  }
}

function back() {
  if (orderId.value) {
    uni.redirectTo({ url: `/pages/order/detail?id=${orderId.value}` })
    return
  }
  if (sessionId.value) {
    uni.redirectTo({ url: `/pages/session/session?sessionId=${sessionId.value}` })
    return
  }
  uni.reLaunch({ url: '/pages/index/index' })
}

onLoad((query: any) => {
  orderId.value = String(query?.orderId || '')
  sessionId.value = String(query?.sessionId || '')
  if (!orderId.value && !sessionId.value) {
    uni.showToast({ title: '缺少支付参数', icon: 'none' })
    setTimeout(() => uni.redirectTo({ url: '/pages/index/index' }), 600)
    return
  }
  void hydrate()
})

async function hydrate() {
  try {
    if (orderId.value) await loadOrderDetail(orderId.value)
    if (sessionId.value) await loadSessionDetail(sessionId.value)
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '加载支付信息失败',
      icon: 'none',
    })
  }
}
</script>

<template>
  <view class="page customer-page pay-page">
    <view class="pay-hero">
      <view class="pay-label">
        {{ isCancelled ? '订单已取消' : alreadyPaid ? '已支付' : '应付金额' }}
      </view>
      <view class="pay-amount">
        <text class="pay-symbol">¥</text>
        <text class="pay-number">{{ formatPrice(amount) }}</text>
      </view>
      <view class="pay-target">{{ targetLabel }}</view>
      <view v-if="order" class="pay-order-no">订单号 {{ order.orderNo }}</view>
    </view>

    <view v-if="!alreadyPaid && !isCancelled" class="card method-card">
      <view class="section-title">选择支付方式</view>
      <view
        v-for="option in payMethodOptions"
        :key="option.id"
        class="method-row"
        :class="{
          active: method === option.id,
          disabled: !option.available,
        }"
        @tap="chooseMethod(option.id)"
      >
        <view class="method-icon">{{ option.icon }}</view>
        <view class="grow">
          <view class="method-title">
            {{ option.label }}
            <text v-if="!option.available" class="tag tag--muted method-tag">
              即将开放
            </text>
          </view>
          <view class="method-desc">{{ option.description }}</view>
        </view>
        <view class="radio" :class="{ on: method === option.id }" />
      </view>
    </view>

    <view v-if="alreadyPaid" class="card paid-card">
      <view class="paid-emoji">✅</view>
      <view class="paid-title">当前账单已结清</view>
      <view class="small muted">感谢用餐，祝您生活愉快</view>
    </view>

    <view v-else-if="isCancelled" class="card paid-card">
      <view class="paid-emoji">🚫</view>
      <view class="paid-title">订单已取消</view>
      <view class="small muted">{{ order?.cancelReason || '该订单已取消，无需支付' }}</view>
    </view>

    <view v-else class="card demo-card">
      <view class="demo-title">演示收银台</view>
      <view class="demo-desc">
        这是本地模拟支付，不会真实扣款。接入真实微信支付需要后端签名服务和商户号；
        支付宝将在后续版本开放。
      </view>
    </view>

    <view class="pay-actions">
      <template v-if="!alreadyPaid && !isCancelled">
        <view
          class="pay-btn"
          :class="{ disabled: paying }"
          @tap="pay('success')"
        >
          {{ paying ? '支付处理中…' : `模拟支付 ¥${formatPrice(amount)}` }}
        </view>
        <view class="sub-actions">
          <text @tap="pay('fail')">模拟支付失败</text>
          <text class="sub-divider">|</text>
          <text @tap="pay('cancel')">取消支付</text>
        </view>
      </template>
      <view v-else class="pay-btn" @tap="back">返回订单</view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.pay-page {
  padding-top: 32rpx;
}

.pay-hero {
  padding: 40rpx 32rpx 36rpx;
  border-radius: 40rpx;
  background: linear-gradient(150deg, #2f241e 0%, #4a372d 100%);
  color: #fff;
  text-align: center;
  box-shadow: 0 20rpx 44rpx rgba(43, 33, 28, 0.22);
}

.pay-label {
  font-size: 23rpx;
  color: rgba(255, 255, 255, 0.62);
  letter-spacing: 3rpx;
}

.pay-amount {
  display: flex;
  align-items: baseline;
  justify-content: center;
  margin-top: 8rpx;
}

.pay-symbol {
  font-size: 36rpx;
  font-weight: 700;
  margin-right: 4rpx;
}

.pay-number {
  font-size: 84rpx;
  font-weight: 800;
  letter-spacing: 2rpx;
  font-variant-numeric: tabular-nums;
}

.pay-target {
  margin-top: 6rpx;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.78);
}

.pay-order-no {
  margin-top: 10rpx;
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.45);
  letter-spacing: 1rpx;
}

.method-card {
  margin-top: 24rpx;
}

.method-card .section-title {
  margin-bottom: 18rpx;
}

.method-row {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 22rpx 20rpx;
  border-radius: 20rpx;
  border: 2rpx solid $line;
  margin-bottom: 16rpx;
}

.method-row.active {
  border-color: $brand;
  background: $brand-soft;
}

.method-row.disabled {
  opacity: 0.55;
}

.method-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 16rpx;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32rpx;
  flex-shrink: 0;
}

.method-title {
  display: flex;
  align-items: center;
  gap: 10rpx;
  font-size: 28rpx;
  font-weight: 700;
}

.method-tag {
  font-weight: 500;
}

.method-desc {
  margin-top: 2rpx;
  font-size: 21rpx;
  color: $muted;
}

.radio {
  width: 34rpx;
  height: 34rpx;
  border-radius: 50%;
  border: 3rpx solid #d8c9be;
  flex-shrink: 0;
}

.radio.on {
  border-color: $brand;
  background: radial-gradient(circle, $brand 0 45%, transparent 48%);
}

.paid-card {
  margin-top: 24rpx;
  text-align: center;
  padding: 50rpx 32rpx;
}

.paid-emoji {
  font-size: 64rpx;
}

.paid-title {
  margin: 12rpx 0 6rpx;
  font-size: 32rpx;
  font-weight: 800;
}

.demo-card {
  margin-top: 24rpx;
  background: #fff8e8;
  border: 2rpx solid #f3e2bc;
}

.demo-title {
  font-size: 26rpx;
  font-weight: 700;
  color: #8a6412;
}

.demo-desc {
  margin-top: 8rpx;
  font-size: 22rpx;
  color: #9a7a35;
  line-height: 1.6;
}

.pay-actions {
  margin-top: 32rpx;
}

.pay-btn {
  height: 96rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  font-size: 31rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 16rpx 36rpx rgba(232, 85, 45, 0.26);
}

.pay-btn.disabled {
  opacity: 0.6;
}

.sub-actions {
  margin-top: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20rpx;
  font-size: 23rpx;
  color: $muted;
}

.sub-divider {
  color: #d9cdc4;
}
</style>
