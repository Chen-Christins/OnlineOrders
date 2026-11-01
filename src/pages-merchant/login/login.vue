<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { hasStaffToken, staffLogin } from '@/services/auth'
import { errorMessage } from '@/services/api'

const username = ref('')
const password = ref('')
const loading = ref(false)

async function submit() {
  if (!username.value.trim() || !password.value) {
    uni.showToast({ title: '请输入账号和密码', icon: 'none' })
    return
  }
  loading.value = true
  try {
    await staffLogin(username.value.trim(), password.value)
    uni.showToast({ title: '登录成功', icon: 'success' })
    setTimeout(() => {
      uni.redirectTo({ url: '/pages-merchant/dashboard/dashboard' })
    }, 400)
  } catch (error) {
    uni.showToast({ title: errorMessage(error), icon: 'none' })
  } finally {
    loading.value = false
  }
}

function goCustomer() {
  uni.reLaunch({ url: '/pages/index/index' })
}

onLoad(() => {
  if (hasStaffToken()) {
    uni.redirectTo({ url: '/pages-merchant/dashboard/dashboard' })
  }
})
</script>

<template>
  <view class="page merchant-page login-page">
    <view class="login-hero">
      <view class="login-logo">🧑‍🍳</view>
      <view class="login-title">商家工作台</view>
      <view class="login-sub">小满食堂 · 门店管理</view>
    </view>

    <view class="card login-card">
      <view class="field">
        <text class="field-label">账号</text>
        <input
          v-model="username"
          class="input"
          placeholder="请输入商家账号"
          maxlength="30"
          confirm-type="next"
        />
      </view>
      <view class="field">
        <text class="field-label">密码</text>
        <input
          v-model="password"
          class="input"
          password
          placeholder="请输入密码"
          maxlength="60"
          confirm-type="done"
          @confirm="submit"
        />
      </view>

      <view class="login-btn" :class="{ disabled: loading }" @tap="submit">
        {{ loading ? '登录中…' : '登录' }}
      </view>

      <view class="login-hint">
        开发环境默认账号：<text class="code">admin</text> / <text class="code">admin123</text>
      </view>
    </view>

    <view class="customer-link" @tap="goCustomer">返回顾客端 ›</view>
  </view>
</template>

<style lang="scss" scoped>
.login-page {
  padding-top: 30rpx;
}

.login-hero {
  text-align: center;
  padding: 40rpx 0 30rpx;
}

.login-logo {
  font-size: 90rpx;
  line-height: 1.1;
}

.login-title {
  margin-top: 12rpx;
  font-size: 42rpx;
  font-weight: 800;
  letter-spacing: 2rpx;
}

.login-sub {
  margin-top: 4rpx;
  font-size: 22rpx;
  color: $muted;
}

.login-card {
  margin-top: 20rpx;
  padding: 34rpx 30rpx;
}

.login-btn {
  height: 92rpx;
  margin-top: 10rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  font-size: 30rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 12rpx 28rpx rgba(232, 85, 45, 0.24);
}

.login-btn.disabled {
  opacity: 0.6;
}

.login-hint {
  margin-top: 22rpx;
  text-align: center;
  font-size: 20rpx;
  color: $muted;
  line-height: 1.6;
}

.code {
  padding: 2rpx 8rpx;
  border-radius: 6rpx;
  background: #f2ece7;
  color: $text-2;
  font-family: monospace;
}

.customer-link {
  margin-top: 28rpx;
  text-align: center;
  font-size: 23rpx;
  color: $muted;
}
</style>
