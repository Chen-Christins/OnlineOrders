<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { db, resetDb } from '@/services/db'
import FontSizePicker from '@/components/FontSizePicker.vue'
import { useCartStore } from '@/stores/cart'
import {
  calcSessionBill,
  findSession,
  loadCustomerOrders,
  loadSessionDetail,
} from '@/services/appService'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import { USE_API } from '@/services/runtimeConfig'
import {
  customerLoginError,
  customerProvider,
  customerUser,
  ensureCustomerSession,
  updateCustomerProfile,
} from '@/services/customerAuth'
import { imageFileToDataUrl } from '@/utils/image'
import { formatPrice } from '@/utils/format'
import { SESSION_STATUS_LABEL } from '@/types'

const cart = useCartStore()

let isWeixinMp = false
// #ifdef MP-WEIXIN
isWeixinMp = true
// #endif

const profileName = computed(() => {
  if (!USE_API) return '堂食顾客'
  return (
    customerUser.value?.nickname ||
    (customerProvider.value === 'wechat' ? '微信用户' : '游客顾客')
  )
})

const profileSubtitle = computed(() => {
  if (!USE_API) return '本地演示账号 · 无需登录'
  if (customerProvider.value === 'wechat') {
    const hasProfile = !!(
      customerUser.value?.nickname || customerUser.value?.avatarUrl
    )
    return hasProfile
      ? '已通过微信登录'
      : '已通过微信登录 · 点击设置头像昵称'
  }
  if (isWeixinMp) {
    return customerLoginError.value
      ? '微信登录失败 · 当前为游客身份'
      : '游客身份 · 仅保留在当前设备'
  }
  return 'H5 游客身份 · 微信登录请使用小程序'
})

const profileTag = computed(() => {
  if (!USE_API) return 'DEMO'
  return customerProvider.value === 'wechat' ? 'WECHAT' : 'GUEST'
})

const showWechatLogin = computed(
  () =>
    USE_API &&
    isWeixinMp &&
    customerProvider.value !== 'wechat',
)

async function loginWechat() {
  const provider = await ensureCustomerSession(true)
  if (provider === 'wechat') {
    uni.showToast({ title: '微信登录成功', icon: 'success' })
    openProfileEditor()
  } else {
    uni.showToast({
      title: customerLoginError.value || '微信登录失败',
      icon: 'none',
    })
  }
}

/* ---------------- 头像昵称 ---------------- */

const profileEditorVisible = ref(false)
const savingProfile = ref(false)
const profileDraft = reactive({
  nickname: '',
  avatarUrl: '',
})
let profilePrompted = false

function openProfileEditor() {
  if (!USE_API) return
  profileDraft.nickname = customerUser.value?.nickname || ''
  profileDraft.avatarUrl = customerUser.value?.avatarUrl || ''
  profileEditorVisible.value = true
}

function closeProfileEditor() {
  if (savingProfile.value) return
  profileEditorVisible.value = false
}

async function loadAvatar(filePath: string) {
  try {
    uni.showLoading({ title: '处理头像…', mask: true })
    const data = await imageFileToDataUrl(filePath, 512, 0.72)
    if (data.length > 1500000) {
      uni.showToast({ title: '头像文件过大', icon: 'none' })
      return
    }
    profileDraft.avatarUrl = data
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '头像读取失败',
      icon: 'none',
    })
  } finally {
    uni.hideLoading()
  }
}

function onChooseAvatar(event: any) {
  const filePath = event?.detail?.avatarUrl
  if (filePath) void loadAvatar(filePath)
}

function chooseAvatarFromAlbum() {
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: (result) => {
      const filePath = result.tempFilePaths?.[0]
      if (filePath) void loadAvatar(filePath)
    },
  })
}

async function saveProfile() {
  if (savingProfile.value) return
  savingProfile.value = true
  try {
    await updateCustomerProfile(
      profileDraft.nickname.trim(),
      profileDraft.avatarUrl,
    )
    profileEditorVisible.value = false
    uni.showToast({ title: '资料已更新', icon: 'success' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '保存失败',
      icon: 'none',
    })
  } finally {
    savingProfile.value = false
  }
}

watch(
  [customerProvider, customerUser],
  () => {
    if (!USE_API || profilePrompted || profileEditorVisible.value) return
    if (
      customerProvider.value === 'wechat' &&
      customerUser.value &&
      !customerUser.value.nickname &&
      !customerUser.value.avatarUrl
    ) {
      profilePrompted = true
      openProfileEditor()
    }
  },
  { immediate: true },
)

useLiveRefresh(30000, async () => {
  if (USE_API) await loadCustomerOrders()
  if (cart.sessionId) await loadSessionDetail(cart.sessionId)
})

const currentSession = computed(() =>
  cart.sessionId ? findSession(cart.sessionId) : undefined,
)
const currentActive = computed(
  () => !!currentSession.value && currentSession.value.status !== 'closed',
)
const bill = computed(() =>
  currentSession.value
    ? calcSessionBill(currentSession.value.id)
    : { total: 0, paid: 0, unpaid: 0 },
)
const orderCount = computed(() => {
  if (USE_API) return db.customerOrders?.length || 0
  return db.orders.filter((order) => !order.id.startsWith('o_demo_')).length
})

function goOrderList() {
  uni.navigateTo({ url: '/pages/order/list' })
}

function goMenu() {
  if (!currentSession.value || !currentActive.value) {
    uni.navigateTo({ url: '/pages/index/index' })
    return
  }
  uni.navigateTo({
    url: `/pages/menu/menu?tableNo=${currentSession.value.tableNo}&sessionId=${currentSession.value.id}`,
  })
}

function goCurrentBill() {
  if (!currentSession.value) return
  uni.navigateTo({
    url: `/pages/session/session?sessionId=${currentSession.value.id}`,
  })
}

function goMerchant() {
  uni.navigateTo({ url: '/pages-merchant/dashboard/dashboard' })
}

function resetDemo() {
  uni.showModal({
    title: '重置演示数据',
    content:
      '将恢复初始菜品、桌台和示例订单，当前购物车和所有本地订单都会被清空。确定继续吗？',
    confirmColor: '#D94A3D',
    success: (res) => {
      if (!res.confirm) return
      resetDb()
      cart.clear()
      uni.showToast({ title: '已重置演示数据', icon: 'success' })
      setTimeout(() => {
        uni.reLaunch({ url: '/pages/index/index' })
      }, 700)
    },
  })
}

function showAbout() {
  uni.showModal({
    title: '关于本演示',
    content:
      'uni-app + Vue 3 堂食扫码点餐演示版。数据保存在本机，同一浏览器可同时打开顾客端和商家端体验联动；真实收款需接入后端与微信支付商户号。',
    showCancel: false,
    confirmText: '知道了',
  })
}
</script>

<template>
  <view class="page customer-page mine-page">
    <view class="profile" @tap="openProfileEditor">
      <view class="avatar">
        <image
          v-if="customerUser?.avatarUrl"
          :src="customerUser.avatarUrl"
          mode="aspectFill"
          class="avatar-img"
        />
        <text v-else>🧑‍🍳</text>
      </view>
      <view class="profile-main">
        <view class="profile-name">{{ profileName }}</view>
        <view class="profile-sub">{{ profileSubtitle }}</view>
      </view>
      <view
        v-if="showWechatLogin"
        class="profile-tag login"
        @tap.stop="loginWechat"
      >
        微信登录
      </view>
      <view v-else class="profile-tag">{{ profileTag }}</view>
    </view>

    <view v-if="currentActive && currentSession" class="current-card">
      <view class="row between">
        <view>
          <view class="current-label">当前用餐</view>
          <view class="current-table">
            {{ currentSession.tableNo }} 桌
            <text class="current-status">
              {{ SESSION_STATUS_LABEL[currentSession.status] }}
            </text>
          </view>
        </view>
        <view class="current-amount">
          <text class="current-amount-label">累计</text>
          <text class="current-amount-value">¥{{ formatPrice(bill.total) }}</text>
        </view>
      </view>
      <view class="current-actions">
        <view class="mini-btn" @tap="goMenu">继续点餐</view>
        <view class="mini-btn primary" @tap="goCurrentBill">查看账单</view>
      </view>
    </view>

    <!-- #ifdef H5 -->
    <view class="card font-card">
      <view class="section-title">字体大小</view>
      <FontSizePicker />
    </view>
    <!-- #endif -->

    <view class="card menu-card">
      <view class="menu-row" @tap="goOrderList">
        <text class="menu-icon">🧾</text>
        <view class="grow">
          <view class="menu-title">我的订单</view>
          <view class="menu-desc">查看历史订单与进度</view>
        </view>
        <text class="menu-count">{{ orderCount }}</text>
        <text class="menu-arrow">›</text>
      </view>

      <view v-if="currentSession" class="menu-row" @tap="goCurrentBill">
        <text class="menu-icon">🍽️</text>
        <view class="grow">
          <view class="menu-title">本桌账单</view>
          <view class="menu-desc">已点菜品、轮次与待付金额</view>
        </view>
        <text class="menu-arrow">›</text>
      </view>

      <view v-if="USE_API" class="menu-row" @tap="openProfileEditor">
        <text class="menu-icon">👤</text>
        <view class="grow">
          <view class="menu-title">头像与昵称</view>
          <view class="menu-desc">
            {{ customerProvider === 'wechat' ? '设置微信头像和昵称' : '设置当前设备的头像和昵称' }}
          </view>
        </view>
        <text class="menu-arrow">›</text>
      </view>

      <view class="menu-row" @tap="goMerchant">
        <text class="menu-icon">🧑‍🍳</text>
        <view class="grow">
          <view class="menu-title">商家工作台</view>
          <view class="menu-desc">接单、桌台、菜品管理</view>
        </view>
        <text class="menu-arrow">›</text>
      </view>
    </view>

    <view class="card menu-card">
      <view v-if="!USE_API" class="menu-row" @tap="resetDemo">
        <text class="menu-icon">♻️</text>
        <view class="grow">
          <view class="menu-title">重置演示数据</view>
          <view class="menu-desc">恢复初始菜品和示例订单</view>
        </view>
        <text class="menu-arrow">›</text>
      </view>

      <view class="menu-row" @tap="showAbout">
        <text class="menu-icon">ℹ️</text>
        <view class="grow">
          <view class="menu-title">关于本演示</view>
          <view class="menu-desc">技术栈与数据说明</view>
        </view>
        <text class="menu-arrow">›</text>
      </view>
    </view>

    <view class="version">
      小满食堂 · v0.1.0 · {{ USE_API ? 'API 模式' : '本地演示' }}
    </view>

    <view v-if="profileEditorVisible" class="editor-root">
      <view class="editor-mask" @tap="closeProfileEditor" />
      <view class="editor-sheet">
        <view class="editor-head">
          <view class="editor-title">头像与昵称</view>
          <view class="editor-close" @tap="closeProfileEditor">✕</view>
        </view>
        <view class="editor-tip">
          微信已不再允许静默获取头像昵称，请在这里设置。
        </view>

        <!-- #ifdef MP-WEIXIN -->
        <button
          class="avatar-picker"
          open-type="chooseAvatar"
          @chooseavatar="onChooseAvatar"
        >
          <image
            v-if="profileDraft.avatarUrl"
            :src="profileDraft.avatarUrl"
            mode="aspectFill"
            class="avatar-img"
          />
          <text v-else class="avatar-placeholder">🧑‍🍳</text>
          <view class="avatar-edit">更换</view>
        </button>
        <!-- #endif -->

        <!-- #ifndef MP-WEIXIN -->
        <view class="avatar-picker" @tap="chooseAvatarFromAlbum">
          <image
            v-if="profileDraft.avatarUrl"
            :src="profileDraft.avatarUrl"
            mode="aspectFill"
            class="avatar-img"
          />
          <text v-else class="avatar-placeholder">🧑‍🍳</text>
          <view class="avatar-edit">更换</view>
        </view>
        <!-- #endif -->

        <view class="field">
          <text class="field-label">昵称</text>
          <input
            v-model="profileDraft.nickname"
            class="input"
            type="nickname"
            placeholder="请输入昵称"
            maxlength="30"
          />
        </view>

        <view class="editor-actions">
          <view class="btn btn-ghost editor-btn" @tap="closeProfileEditor">
            取消
          </view>
          <view class="btn btn-primary editor-btn" @tap="saveProfile">
            {{ savingProfile ? '保存中…' : '保存' }}
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.mine-page {
  padding-top: 20rpx;
}

.profile {
  display: flex;
  align-items: center;
  gap: 22rpx;
  padding: 34rpx 30rpx;
  border-radius: 36rpx;
  background: linear-gradient(140deg, #fff 0%, #fff4ee 100%);
  box-shadow: $shadow-soft;
}

.avatar {
  width: 108rpx;
  height: 108rpx;
  border-radius: 50%;
  background: $brand-soft;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 54rpx;
  flex-shrink: 0;
  overflow: hidden;
}

.avatar-img {
  width: 100%;
  height: 100%;
}

.profile-main {
  flex: 1;
  min-width: 0;
}

.profile-name {
  font-size: 34rpx;
  font-weight: 800;
}

.profile-sub {
  margin-top: 2rpx;
  font-size: 21rpx;
  color: $muted;
}

.profile-tag {
  padding: 5rpx 14rpx;
  border-radius: 8rpx;
  background: $brand;
  color: #fff;
  font-size: 18rpx;
  font-weight: 800;
  letter-spacing: 2rpx;
  flex-shrink: 0;
}

.profile-tag.login {
  background: #e6f5ed;
  color: $success;
  letter-spacing: 0;
  font-size: 20rpx;
  padding: 8rpx 16rpx;
}

.current-card {
  margin-top: 20rpx;
  padding: 26rpx 28rpx;
  border-radius: 28rpx;
  background: linear-gradient(140deg, #2f241e 0%, #4a372d 100%);
  color: #fff;
  box-shadow: 0 14rpx 34rpx rgba(43, 33, 28, 0.18);
}

.current-label {
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.5);
}

.current-table {
  font-size: 34rpx;
  font-weight: 800;
  letter-spacing: 1rpx;
}

.current-status {
  margin-left: 10rpx;
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.14);
  font-size: 19rpx;
  font-weight: 500;
  vertical-align: middle;
}

.current-amount {
  text-align: right;
}

.current-amount-label {
  display: block;
  font-size: 19rpx;
  color: rgba(255, 255, 255, 0.5);
}

.current-amount-value {
  font-size: 36rpx;
  font-weight: 800;
}

.current-actions {
  display: flex;
  gap: 14rpx;
  margin-top: 20rpx;
}

.mini-btn {
  flex: 1;
  height: 68rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 24rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}

.mini-btn.primary {
  background: #fff;
  color: $brand-dark;
}

.font-card {
  margin-top: 20rpx;
}

.menu-card {
  margin-top: 20rpx;
  padding: 0 28rpx;
}

.menu-row {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 26rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.menu-row:last-child {
  border-bottom: none;
}

.menu-icon {
  font-size: 38rpx;
  width: 52rpx;
  text-align: center;
  flex-shrink: 0;
}

.menu-title {
  font-size: 27rpx;
  font-weight: 600;
}

.menu-desc {
  margin-top: 2rpx;
  font-size: 20rpx;
  color: $muted;
}

.menu-count {
  min-width: 36rpx;
  height: 36rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: $brand-soft;
  color: $brand;
  font-size: 19rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.menu-arrow {
  font-size: 32rpx;
  color: #c8b8ad;
  flex-shrink: 0;
}

.version {
  margin-top: 40rpx;
  text-align: center;
  font-size: 20rpx;
  color: #b7a79c;
}

.editor-root {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 80;
}

.editor-mask {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(30, 18, 12, 0.45);
}

.editor-sheet {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: calc(100% - 48rpx);
  max-width: 620px;
  background: $card;
  border-radius: 32rpx;
  padding: 30rpx 30rpx 28rpx;
  box-shadow: 0 30rpx 80rpx rgba(43, 33, 28, 0.2);
}

.editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.editor-title {
  font-size: 32rpx;
  font-weight: 800;
}

.editor-close {
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: $muted;
  font-size: 30rpx;
}

.editor-tip {
  margin-top: 6rpx;
  font-size: 20rpx;
  color: $muted;
  line-height: 1.5;
}

.avatar-picker {
  position: relative;
  width: 160rpx;
  height: 160rpx;
  margin: 26rpx auto 20rpx;
  border-radius: 50%;
  background: $brand-soft;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 0;
  line-height: 1;
}

.avatar-placeholder {
  font-size: 70rpx;
}

.avatar-edit {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 40rpx;
  background: rgba(43, 33, 28, 0.55);
  color: #fff;
  font-size: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.editor-actions {
  display: flex;
  gap: 16rpx;
  margin-top: 10rpx;
}

.editor-btn {
  flex: 1;
  height: 80rpx;
  font-size: 26rpx;
}
</style>
