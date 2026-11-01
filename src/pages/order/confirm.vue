<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { db } from '@/services/db'
import { useCartStore } from '@/stores/cart'
import {
  createOrder,
  loadPublicData,
  loadSessionDetail,
  resolvePayTiming,
} from '@/services/appService'
import { formatPrice } from '@/utils/format'
import type { PayTiming } from '@/types'

const cart = useCartStore()
const sessionId = ref('')
const payTiming = ref<PayTiming>('postpay')

const config = computed(() => db.config)
const session = computed(() =>
  db.sessions.find((item) => item.id === sessionId.value),
)
const canChooseTiming = computed(
  () =>
    config.value.payTiming === 'both' &&
    !!session.value &&
    session.value.orderIds.length === 0,
)
const isPrepay = computed(() => payTiming.value === 'prepay')
const roundText = computed(() => {
  if (!session.value) return ''
  return session.value.orderIds.length
    ? `本桌第 ${session.value.orderIds.length + 1} 轮点餐`
    : '首次点餐'
})

function chooseTiming(value: PayTiming) {
  if (!canChooseTiming.value) return
  payTiming.value = value
}

function editCart() {
  uni.navigateBack()
}

async function submit() {
  if (!session.value) {
    uni.showToast({ title: '桌台会话不存在', icon: 'none' })
    return
  }
  if (session.value.status === 'closed') {
    uni.showToast({ title: '本桌已清台，请重新扫码', icon: 'none' })
    return
  }
  if (cart.isEmpty) {
    uni.showToast({ title: '购物车是空的', icon: 'none' })
    return
  }

  try {
    const order = await createOrder({
      sessionId: sessionId.value,
      items: cart.items,
      note: cart.note,
      payTiming: payTiming.value,
    })
    cart.clear()
    if (order.status === 'pending_pay') {
      uni.redirectTo({ url: `/pages/order/pay?orderId=${order.id}` })
    } else {
      uni.redirectTo({ url: `/pages/order/detail?id=${order.id}` })
    }
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '下单失败',
      icon: 'none',
    })
  }
}

onLoad((query: any) => {
  sessionId.value = String(query?.sessionId || '')
  if (!sessionId.value) {
    uni.showToast({ title: '缺少桌台信息', icon: 'none' })
    setTimeout(() => uni.redirectTo({ url: '/pages/index/index' }), 600)
    return
  }
  void hydrate()
})

async function hydrate() {
  try {
    await loadPublicData()
    const view = await loadSessionDetail(sessionId.value)
    payTiming.value = view.session.orderIds.length
      ? view.session.payTiming
      : resolvePayTiming(view.session.payTiming)
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '加载订单信息失败',
      icon: 'none',
    })
  }
}
</script>

<template>
  <view class="page customer-page order-confirm">
    <view class="card table-card">
      <view class="row between">
        <view class="row">
          <view class="table-badge">桌</view>
          <view class="table-info">
            <text class="table-no">{{ session?.tableNo || '-' }}</text>
            <text class="small muted">{{ roundText }}</text>
          </view>
        </view>
        <text class="tag">堂食</text>
      </view>
    </view>

    <view class="card items-card">
      <view class="row between">
        <text class="section-title">菜品明细</text>
        <text class="edit-link" @tap="editCart">修改</text>
      </view>
      <view v-for="item in cart.items" :key="item.key" class="order-item">
        <view
          class="item-emoji"
          :style="item.image ? undefined : { background: item.color }"
        >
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
        <text class="item-price">¥{{ formatPrice(item.unitPrice * item.qty) }}</text>
      </view>

      <view v-if="cart.note" class="order-note">
        <text class="note-label">整单备注</text>
        <text>{{ cart.note }}</text>
      </view>

      <view class="divider" />
      <view class="row between total-row">
        <text class="small muted">共 {{ cart.count }} 件</text>
        <view class="row total-price">
          <text class="small muted">合计</text>
          <text class="price">{{ formatPrice(cart.total) }}</text>
        </view>
      </view>
    </view>

    <view class="card timing-card">
      <view class="row between">
        <text class="section-title">付款方式</text>
        <text v-if="!canChooseTiming" class="small muted">由门店设置</text>
      </view>

      <view
        class="pay-option"
        :class="{ active: payTiming === 'prepay', locked: !canChooseTiming }"
        @tap="chooseTiming('prepay')"
      >
        <view class="pay-icon">💚</view>
        <view class="grow">
          <view class="pay-title">下单先付</view>
          <view class="pay-desc">提交订单后立即微信支付，厨房马上制作</view>
        </view>
        <view class="radio" :class="{ on: payTiming === 'prepay' }" />
      </view>

      <view
        class="pay-option"
        :class="{ active: payTiming === 'postpay', locked: !canChooseTiming }"
        @tap="chooseTiming('postpay')"
      >
        <view class="pay-icon">🧾</view>
        <view class="grow">
          <view class="pay-title">餐后结账</view>
          <view class="pay-desc">先用餐，结束时可在线或到前台统一结账</view>
        </view>
        <view class="radio" :class="{ on: payTiming === 'postpay' }" />
      </view>

      <view v-if="isPrepay" class="pay-tip">
        当前为演示支付，不会真实扣款；支付宝将在后续版本开放
      </view>
    </view>

    <view class="confirm-bar">
      <view class="confirm-total">
        <text class="small muted">应付</text>
        <text class="price">{{ formatPrice(cart.total) }}</text>
      </view>
      <view class="confirm-btn" @tap="submit">
        {{ isPrepay ? '去支付' : '提交订单' }}
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.order-confirm {
  padding-bottom: calc(env(safe-area-inset-bottom) + 180rpx);
}

.table-card {
  padding: 24rpx 28rpx;
}

.table-badge {
  width: 72rpx;
  height: 72rpx;
  border-radius: 20rpx;
  background: $brand;
  color: #fff;
  font-size: 26rpx;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 18rpx;
}

.table-info {
  display: flex;
  flex-direction: column;
}

.table-no {
  font-size: 34rpx;
  font-weight: 800;
  letter-spacing: 2rpx;
}

.items-card {
  margin-top: 20rpx;
}

.items-card .section-title {
  margin-bottom: 6rpx;
}

.edit-link {
  font-size: 23rpx;
  color: $brand;
  font-weight: 600;
}

.order-item {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 18rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.order-item:last-of-type {
  border-bottom: none;
}

.item-emoji {
  width: 84rpx;
  height: 84rpx;
  border-radius: 16rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 42rpx;
  flex-shrink: 0;
}

.item-image {
  width: 100%;
  height: 100%;
}

.item-name {
  font-size: 27rpx;
  font-weight: 600;
  flex: 1;
  min-width: 0;
}

.item-qty {
  font-size: 23rpx;
  color: $muted;
  flex-shrink: 0;
  margin-left: 12rpx;
}

.item-sub {
  margin-top: 4rpx;
  font-size: 21rpx;
  color: $muted;
}

.item-note {
  margin-top: 4rpx;
  font-size: 21rpx;
  color: $brand;
}

.item-price {
  font-size: 26rpx;
  font-weight: 700;
  flex-shrink: 0;
  min-width: 100rpx;
  text-align: right;
}

.order-note {
  margin-top: 16rpx;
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

.total-row {
  align-items: baseline;
}

.total-price {
  gap: 10rpx;
}

.total-price .price {
  font-size: 40rpx;
}

.timing-card {
  margin-top: 20rpx;
}

.timing-card .section-title {
  margin-bottom: 18rpx;
}

.pay-option {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 22rpx 20rpx;
  border-radius: 20rpx;
  border: 2rpx solid $line;
  margin-bottom: 16rpx;
}

.pay-option.active {
  border-color: $brand;
  background: $brand-soft;
}

.pay-option.locked {
  opacity: 0.75;
}

.pay-icon {
  width: 60rpx;
  height: 60rpx;
  border-radius: 16rpx;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  flex-shrink: 0;
}

.pay-title {
  font-size: 27rpx;
  font-weight: 700;
}

.pay-desc {
  margin-top: 2rpx;
  font-size: 21rpx;
  color: $muted;
  line-height: 1.4;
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

.pay-tip {
  font-size: 21rpx;
  color: $muted;
  line-height: 1.5;
  padding: 4rpx 2rpx 0;
}

.confirm-bar {
  position: fixed;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 100%;
  max-width: 640px;
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 18rpx 24rpx calc(env(safe-area-inset-bottom) + 18rpx);
  background: rgba(255, 255, 255, 0.97);
  border-top: 2rpx solid $line;
  backdrop-filter: blur(16rpx);
  z-index: 30;
}

.confirm-total {
  flex: 1;
  display: flex;
  align-items: baseline;
  gap: 10rpx;
}

.confirm-total .price {
  font-size: 42rpx;
}

.confirm-btn {
  height: 88rpx;
  padding: 0 56rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  font-size: 29rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 12rpx 28rpx rgba(232, 85, 45, 0.24);
}
</style>
