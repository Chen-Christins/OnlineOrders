<script setup lang="ts">
import { computed, reactive } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import MerchantNav from '@/components/MerchantNav.vue'
import { db } from '@/services/db'
import {
  addCategory,
  loadAdminMenu,
  moveCategory,
  removeCategory,
  saveCategory,
} from '@/services/appService'
import { requireStaff } from '@/services/auth'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import type { Category } from '@/types'

useLiveRefresh(30000, loadAdminMenu)

const newCategory = reactive({ name: '', icon: '🍽️' })

const categories = computed(() =>
  db.categories.slice().sort((a, b) => a.sort - b.sort),
)

function dishCount(categoryId: string) {
  return db.dishes.filter((dish) => dish.categoryId === categoryId).length
}

async function handleAdd() {
  try {
    await addCategory(newCategory.name, newCategory.icon)
    newCategory.name = ''
    newCategory.icon = '🍽️'
    uni.showToast({ title: '分类已添加', icon: 'success' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '添加失败',
      icon: 'none',
    })
  }
}

async function persistCategory(category: Category) {
  if (!category.name.trim()) {
    category.name = '未命名分类'
  }
  try {
    await saveCategory({
      ...category,
      name: category.name.trim(),
      icon: category.icon || '🍽️',
    })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '保存失败',
      icon: 'none',
    })
  }
}

async function move(category: Category, direction: -1 | 1) {
  try {
    await moveCategory(category.id, direction)
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '排序失败',
      icon: 'none',
    })
  }
}

onLoad(() => {
  requireStaff()
})

function handleDelete(category: Category) {
  if (dishCount(category.id) > 0) {
    uni.showToast({ title: '请先移动或删除该分类下的菜品', icon: 'none' })
    return
  }
  uni.showModal({
    title: '删除分类',
    content: `确定删除「${category.name}」吗？`,
    confirmColor: '#D94A3D',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await removeCategory(category.id)
        uni.showToast({ title: '已删除', icon: 'none' })
      } catch (error) {
        uni.showToast({
          title: error instanceof Error ? error.message : '删除失败',
          icon: 'none',
        })
      }
    },
  })
}
</script>

<template>
  <view class="page merchant-page categories-page">
    <view class="page-head">
      <view>
        <view class="eyebrow">菜单结构</view>
        <view class="title">分类管理</view>
        <view class="sub">顾客端左侧导航按这里的顺序展示</view>
      </view>
      <view class="head-badge">{{ categories.length }} 类</view>
    </view>

    <view class="card add-card">
      <view class="section-title">新增分类</view>
      <view class="add-row">
        <input
          v-model="newCategory.icon"
          class="input icon-input"
          maxlength="4"
          placeholder="图标"
        />
        <input
          v-model="newCategory.name"
          class="input name-input"
          maxlength="10"
          placeholder="分类名称，如：甜品"
        />
        <view class="add-btn" @tap="handleAdd">添加</view>
      </view>
    </view>

    <view v-if="!categories.length" class="card empty-card">
      <text class="empty-emoji">🗂️</text>
      <view class="empty-title">还没有分类</view>
      <view class="small muted">先添加分类，才能创建菜品</view>
    </view>

    <view v-else class="card list-card">
      <view
        v-for="(category, index) in categories"
        :key="category.id"
        class="category-row"
      >
        <input
          v-model="category.icon"
          class="input row-icon"
          maxlength="4"
          @blur="persistCategory(category)"
        />
        <view class="row-main">
          <input
            v-model="category.name"
            class="input row-name"
            maxlength="10"
            @blur="persistCategory(category)"
          />
          <view class="row-meta">
            排序 {{ category.sort }} · {{ dishCount(category.id) }} 道菜
          </view>
        </view>
        <view class="row-actions">
          <view
            class="order-btn"
            :class="{ disabled: index === 0 }"
            @tap="move(category, -1)"
          >
            ↑
          </view>
          <view
            class="order-btn"
            :class="{ disabled: index === categories.length - 1 }"
            @tap="move(category, 1)"
          >
            ↓
          </view>
          <view class="row-delete" @tap="handleDelete(category)">删除</view>
        </view>
      </view>
    </view>

    <view class="tip">
      修改名称或图标后，点击其他位置（失焦）会自动保存。分类下仍有菜品时不能删除。
    </view>

    <MerchantNav active="dishes" />
  </view>
</template>

<style lang="scss" scoped>
.categories-page {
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
  font-weight: 700;
  color: $text-2;
}

.add-card .section-title {
  margin-bottom: 16rpx;
}

.add-row {
  display: flex;
  gap: 12rpx;
  align-items: center;
}

.icon-input {
  width: 110rpx;
  flex-shrink: 0;
  text-align: center;
  font-size: 30rpx;
}

.name-input {
  flex: 1;
}

.add-btn {
  flex-shrink: 0;
  height: 88rpx;
  padding: 0 30rpx;
  border-radius: 16rpx;
  background: $brand;
  color: #fff;
  font-size: 25rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
}

.list-card {
  margin-top: 20rpx;
  padding: 8rpx 24rpx;
}

.category-row {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 18rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.category-row:last-child {
  border-bottom: none;
}

.row-icon {
  width: 88rpx;
  height: 72rpx;
  flex-shrink: 0;
  text-align: center;
  font-size: 28rpx;
  background: #faf7f4;
}

.row-main {
  flex: 1;
  min-width: 0;
}

.row-name {
  height: 64rpx;
  background: transparent;
  padding: 0 4rpx;
  font-size: 27rpx;
  font-weight: 600;
}

.row-meta {
  margin-top: 2rpx;
  font-size: 19rpx;
  color: $muted;
  padding-left: 4rpx;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 4rpx;
  flex-shrink: 0;
}

.order-btn {
  width: 44rpx;
  height: 44rpx;
  border-radius: 10rpx;
  background: #f6f1ed;
  color: $text-2;
  font-size: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.order-btn.disabled {
  opacity: 0.3;
  pointer-events: none;
}

.row-delete {
  flex-shrink: 0;
  font-size: 21rpx;
  color: $danger;
  padding: 10rpx 6rpx;
}

.empty-card {
  margin-top: 20rpx;
  padding: 50rpx 32rpx;
  text-align: center;
}

.empty-title {
  font-size: 28rpx;
  font-weight: 700;
  margin-bottom: 6rpx;
}

.tip {
  margin-top: 20rpx;
  font-size: 20rpx;
  color: $muted;
  line-height: 1.6;
  padding: 0 6rpx;
}
</style>
