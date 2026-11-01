<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import MerchantNav from '@/components/MerchantNav.vue'
import { db } from '@/services/db'
import {
  loadAdminMenu,
  toggleDishOnline,
  toggleDishSoldOut,
} from '@/services/appService'
import { requireStaff } from '@/services/auth'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import { formatPrice } from '@/utils/format'

const activeCategoryId = ref('all')

useLiveRefresh(30000, loadAdminMenu)

const categories = computed(() =>
  db.categories.slice().sort((a, b) => a.sort - b.sort),
)

const categoryMap = computed(() => {
  const map: Record<string, string> = {}
  db.categories.forEach((category) => {
    map[category.id] = category.name
  })
  return map
})

const dishes = computed(() => {
  const list =
    activeCategoryId.value === 'all'
      ? db.dishes.slice()
      : db.dishes.filter((dish) => dish.categoryId === activeCategoryId.value)
  return list.sort((a, b) => {
    if (a.categoryId !== b.categoryId) {
      const ca = db.categories.find((c) => c.id === a.categoryId)?.sort || 0
      const cb = db.categories.find((c) => c.id === b.categoryId)?.sort || 0
      return ca - cb
    }
    return a.sort - b.sort
  })
})

const onlineCount = computed(
  () => db.dishes.filter((dish) => dish.status === 'on').length,
)
const soldOutCount = computed(
  () => db.dishes.filter((dish) => dish.soldOut).length,
)

function goAdd() {
  const categoryId =
    activeCategoryId.value === 'all'
      ? categories.value[0]?.id || ''
      : activeCategoryId.value
  uni.navigateTo({
    url: `/pages-merchant/dish-edit/dish-edit?categoryId=${categoryId}`,
  })
}

function goEdit(id: string) {
  uni.navigateTo({ url: `/pages-merchant/dish-edit/dish-edit?id=${id}` })
}

function goCategories() {
  uni.navigateTo({ url: '/pages-merchant/categories/categories' })
}

async function handleOnline(id: string) {
  try {
    await toggleDishOnline(id)
    const dish = db.dishes.find((item) => item.id === id)
    uni.showToast({
      title: dish?.status === 'on' ? '已上架' : '已下架',
      icon: 'none',
    })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '操作失败',
      icon: 'none',
    })
  }
}

async function handleSoldOut(id: string) {
  try {
    await toggleDishSoldOut(id)
    const dish = db.dishes.find((item) => item.id === id)
    uni.showToast({
      title: dish?.soldOut ? '已标记售罄' : '已恢复供应',
      icon: 'none',
    })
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
  <view class="page merchant-page dishes-page">
    <view class="page-head">
      <view>
        <view class="eyebrow">菜品管理</view>
        <view class="title">菜单与规格</view>
        <view class="sub">
          {{ onlineCount }} 道在售 · {{ soldOutCount }} 道售罄
        </view>
      </view>
      <view class="head-actions">
        <view class="head-mini" @tap="goCategories">分类</view>
        <view class="head-add" @tap="goAdd">＋ 新增</view>
      </view>
    </view>

    <scroll-view scroll-x class="cat-tabs">
      <view
        class="cat-tab"
        :class="{ active: activeCategoryId === 'all' }"
        @tap="activeCategoryId = 'all'"
      >
        全部 {{ db.dishes.length }}
      </view>
      <view
        v-for="category in categories"
        :key="category.id"
        class="cat-tab"
        :class="{ active: activeCategoryId === category.id }"
        @tap="activeCategoryId = category.id"
      >
        {{ category.icon }} {{ category.name }}
      </view>
    </scroll-view>

    <view v-if="!dishes.length" class="card empty-card">
      <text class="empty-emoji">🍽️</text>
      <view class="empty-title">该分类还没有菜品</view>
      <view class="btn btn-primary empty-btn" @tap="goAdd">新增菜品</view>
    </view>

    <view v-else class="dish-list">
      <view
        v-for="dish in dishes"
        :key="dish.id"
        class="dish-card"
        :class="{ off: dish.status === 'off' }"
      >
        <view class="dish-top">
          <view
            class="dish-emoji"
            :style="dish.image ? undefined : { background: dish.color }"
          >
            <image
              v-if="dish.image"
              :src="dish.image"
              mode="aspectFill"
              class="dish-thumb"
            />
            <template v-else>{{ dish.emoji }}</template>
          </view>
          <view class="dish-main">
            <view class="row between">
              <text class="dish-name ellipsis">{{ dish.name }}</text>
              <text class="dish-price">¥{{ formatPrice(dish.price) }}</text>
            </view>
            <view class="dish-meta">
              {{ categoryMap[dish.categoryId] || '未分类' }}
              <text v-if="dish.specGroups.length" class="meta-dot">·</text>
              <text v-if="dish.specGroups.length">
                {{ dish.specGroups.length }} 组规格
              </text>
            </view>
            <view class="dish-tags">
              <text v-if="dish.status === 'on'" class="tag tag--success">在售</text>
              <text v-else class="tag tag--muted">已下架</text>
              <text v-if="dish.soldOut" class="tag tag--warning">售罄</text>
              <text v-for="tag in dish.tags" :key="tag" class="tag tag--muted">
                {{ tag }}
              </text>
            </view>
          </view>
        </view>

        <view class="dish-actions">
          <view class="a-btn" @tap="goEdit(dish.id)">编辑</view>
          <view class="a-btn" @tap="handleSoldOut(dish.id)">
            {{ dish.soldOut ? '恢复供应' : '标记售罄' }}
          </view>
          <view
            class="a-btn"
            :class="dish.status === 'on' ? 'warn' : 'success'"
            @tap="handleOnline(dish.id)"
          >
            {{ dish.status === 'on' ? '下架' : '上架' }}
          </view>
        </view>
      </view>
    </view>

    <MerchantNav active="dishes" />
  </view>
</template>

<style lang="scss" scoped>
.dishes-page {
  padding-bottom: calc(env(safe-area-inset-bottom) + 170rpx);
}

.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14rpx;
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

.head-actions {
  display: flex;
  gap: 10rpx;
  margin-top: 8rpx;
  flex-shrink: 0;
}

.head-mini,
.head-add {
  height: 60rpx;
  padding: 0 22rpx;
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  font-size: 22rpx;
  font-weight: 700;
}

.head-mini {
  background: $card;
  border: 2rpx solid $line;
  color: $text-2;
}

.head-add {
  background: $brand;
  color: #fff;
}

.cat-tabs {
  white-space: nowrap;
  margin: 0 -4rpx 20rpx;
}

.cat-tab {
  display: inline-flex;
  align-items: center;
  height: 64rpx;
  padding: 0 24rpx;
  margin-right: 12rpx;
  border-radius: 999rpx;
  background: $card;
  border: 2rpx solid $line;
  font-size: 23rpx;
  color: $text-2;
  font-weight: 600;
}

.cat-tab.active {
  background: $brand;
  border-color: $brand;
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
  margin-bottom: 24rpx;
}

.empty-btn {
  width: 300rpx;
  margin: 0 auto;
}

.dish-list {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.dish-card {
  padding: 22rpx;
  border-radius: $radius-lg;
  background: $card;
  box-shadow: $shadow-soft;
}

.dish-card.off {
  background: #fbf9f7;
}

.dish-top {
  display: flex;
  gap: 18rpx;
}

.dish-emoji {
  width: 108rpx;
  height: 108rpx;
  border-radius: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 54rpx;
  flex-shrink: 0;
}

.dish-thumb {
  width: 100%;
  height: 100%;
}

.dish-main {
  flex: 1;
  min-width: 0;
}

.dish-name {
  font-size: 29rpx;
  font-weight: 700;
  flex: 1;
  min-width: 0;
}

.dish-price {
  font-size: 28rpx;
  font-weight: 800;
  color: $brand;
  flex-shrink: 0;
  margin-left: 12rpx;
}

.dish-meta {
  margin-top: 4rpx;
  font-size: 20rpx;
  color: $muted;
}

.meta-dot {
  margin: 0 6rpx;
}

.dish-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 10rpx;
}

.dish-actions {
  display: flex;
  gap: 10rpx;
  margin-top: 18rpx;
  padding-top: 16rpx;
  border-top: 2rpx solid #f8f2ed;
}

.a-btn {
  flex: 1;
  height: 58rpx;
  border-radius: 999rpx;
  background: #f6f1ed;
  color: $text-2;
  font-size: 21rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}

.a-btn.warn {
  background: #fff4dc;
  color: #a87500;
}

.a-btn.success {
  background: #e6f5ed;
  color: $success;
}

/* #ifdef H5 */
@media (min-width: 900px) {
  .dish-list {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
  }

  .dish-card {
    flex: 0 0 48.5%;
  }
}
/* #endif */
</style>
