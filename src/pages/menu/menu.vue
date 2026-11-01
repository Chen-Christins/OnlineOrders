<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import DishCard from '@/components/DishCard.vue'
import SpecSheet from '@/components/SpecSheet.vue'
import CartBar from '@/components/CartBar.vue'
import CartSheet from '@/components/CartSheet.vue'
import { db } from '@/services/db'
import { useCartStore } from '@/stores/cart'
import { useLiveRefresh } from '@/composables/useLiveRefresh'
import {
  addServiceCall,
  calcSessionBill,
  ensureSession,
  loadPublicData,
  loadSessionDetail,
} from '@/services/appService'
import { SESSION_STATUS_LABEL, type Dish, type SelectedOption } from '@/types'
import { formatPrice } from '@/utils/format'

const cart = useCartStore()
const tableNo = ref('')
const sessionId = ref('')
const activeCategoryId = ref('')
const specVisible = ref(false)
const activeDish = ref<Dish | null>(null)
const cartSheetVisible = ref(false)

useLiveRefresh(
  15000,
  async () => {
    if (!sessionId.value) return
    await loadPublicData()
    await loadSessionDetail(sessionId.value)
  },
  { scope: 'session', getSessionId: () => sessionId.value },
)

const config = computed(() => db.config)
const session = computed(() =>
  db.sessions.find((item) => item.id === sessionId.value),
)
const bill = computed(() =>
  session.value ? calcSessionBill(session.value.id) : { total: 0, paid: 0, unpaid: 0 },
)
const categories = computed(() =>
  db.categories
    .slice()
    .sort((a, b) => a.sort - b.sort)
    .filter((category) =>
      db.dishes.some(
        (dish) => dish.categoryId === category.id && dish.status === 'on',
      ),
    ),
)
const currentCategoryId = computed(() => {
  const exists = categories.value.some(
    (category) => category.id === activeCategoryId.value,
  )
  return exists ? activeCategoryId.value : categories.value[0]?.id || ''
})
const currentCategory = computed(() =>
  categories.value.find((item) => item.id === currentCategoryId.value),
)
const dishes = computed(() =>
  db.dishes
    .filter(
      (dish) =>
        dish.categoryId === currentCategoryId.value && dish.status === 'on',
    )
    .slice()
    .sort((a, b) => a.sort - b.sort),
)
const canOrder = computed(
  () =>
    !!session.value &&
    session.value.status !== 'closed' &&
    session.value.status !== 'settling',
)
const statusText = computed(() =>
  session.value ? SESSION_STATUS_LABEL[session.value.status] : '未开台',
)

function qtyOfDish(dishId: string): number {
  return cart.items
    .filter((item) => item.dishId === dishId)
    .reduce((sum, item) => sum + item.qty, 0)
}

function chooseAdd(dish: Dish) {
  if (!canOrder.value) {
    uni.showToast({ title: '当前桌台暂不可点餐', icon: 'none' })
    return
  }
  if (dish.soldOut) {
    uni.showToast({ title: '该菜品已售罄', icon: 'none' })
    return
  }
  if (dish.specGroups.length > 0) {
    activeDish.value = dish
    specVisible.value = true
    return
  }
  cart.add(dish)
  uni.showToast({ title: '已加入购物车', icon: 'none' })
}

function confirmSpec(payload: {
  options: SelectedOption[]
  qty: number
  note: string
}) {
  if (!activeDish.value) return
  cart.add(activeDish.value, payload.options, payload.qty, payload.note)
  specVisible.value = false
  activeDish.value = null
  uni.showToast({ title: '已加入购物车', icon: 'none' })
}

function goCart() {
  cartSheetVisible.value = false
  uni.navigateTo({
    url: `/pages/cart/cart?tableNo=${encodeURIComponent(
      tableNo.value,
    )}&sessionId=${sessionId.value}`,
  })
}

function goSession() {
  if (!sessionId.value) return
  uni.navigateTo({ url: `/pages/session/session?sessionId=${sessionId.value}` })
}

function goMine() {
  uni.navigateTo({ url: '/pages/mine/mine' })
}

async function callService() {
  if (!session.value) return
  try {
    await addServiceCall(session.value.id, 'service', '顾客在点餐页呼叫服务员')
    uni.showToast({ title: '已呼叫服务员', icon: 'none' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '呼叫失败',
      icon: 'none',
    })
  }
}

onLoad((query: any) => {
  const no = String(query?.tableNo || '')
    .trim()
    .toUpperCase()
  if (!no) {
    uni.redirectTo({ url: '/pages/index/index' })
    return
  }
  tableNo.value = no
  void bootstrap(no, String(query?.sessionId || ''))
})

async function bootstrap(no: string, requestedSession: string) {
  try {
    const target = await ensureSession(no)
    sessionId.value = target.id
    cart.bind(no, target.id)
    await loadPublicData()
    if (requestedSession && requestedSession !== target.id) {
      uni.showToast({ title: '已切换到当前用餐会话', icon: 'none' })
    }
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '开台失败',
      icon: 'none',
    })
    uni.redirectTo({ url: '/pages/index/index' })
  }
}
</script>

<template>
  <view class="menu-page">
    <view class="menu-head">
      <view class="head-top">
        <view class="head-store">
          <text class="store-name">{{ config.name }}</text>
          <text class="table-pill">{{ tableNo }} 桌</text>
        </view>
        <view class="head-actions">
          <view class="head-action" @tap="callService">
            <text class="head-icon">🛎️</text>
          </view>
          <view class="head-action bill-action" @tap="goSession">
            <text>账单</text>
            <text v-if="bill.total > 0" class="bill-amount">
              ¥{{ formatPrice(bill.total) }}
            </text>
          </view>
          <view class="head-action" @tap="goMine">
            <text class="head-icon">👤</text>
          </view>
        </view>
      </view>
      <view class="head-sub">
        <text
          class="status-dot"
          :class="{
            warning: session?.status === 'settling',
            danger: session?.status === 'closed',
          }"
        />
        <text class="head-status">{{ statusText }}</text>
        <text class="head-divider">·</text>
        <text class="head-notice ellipsis">{{ config.notice }}</text>
      </view>
    </view>

    <view v-if="session && session.status === 'settling'" class="state-banner">
      已请求结账，请等待服务员处理；如需加菜请联系服务员
    </view>
    <view v-if="session && session.status === 'closed'" class="state-banner danger">
      本桌已清台，请重新扫码开台
    </view>

    <view class="menu-body">
      <scroll-view scroll-y class="cat-nav">
        <view
          v-for="category in categories"
          :key="category.id"
          class="cat-item"
          :class="{ active: category.id === currentCategoryId }"
          @tap="activeCategoryId = category.id"
        >
          <text class="cat-icon">{{ category.icon }}</text>
          <text class="cat-name">{{ category.name }}</text>
        </view>
      </scroll-view>

      <scroll-view scroll-y class="dish-scroll">
        <view class="dish-head">
          <text class="dish-cat-name">{{ currentCategory?.name }}</text>
          <text class="dish-count">{{ dishes.length }} 道</text>
        </view>

        <view class="dish-list">
          <DishCard
            v-for="dish in dishes"
            :key="dish.id"
            :dish="dish"
            :qty="qtyOfDish(dish.id)"
            @add="chooseAdd"
          />
          <view v-if="!dishes.length" class="empty">
            <text class="empty-emoji">🍽️</text>
            该分类暂无在售菜品
          </view>
        </view>
        <view class="dish-bottom-space" />
      </scroll-view>
    </view>

    <CartBar
      :count="cart.count"
      :total="cart.total"
      label="去结算"
      @open="cartSheetVisible = true"
      @action="goCart"
    />

    <CartSheet
      :visible="cartSheetVisible"
      @close="cartSheetVisible = false"
      @checkout="goCart"
    />

    <SpecSheet
      :visible="specVisible"
      :dish="activeDish"
      @close="specVisible = false"
      @confirm="confirmSpec"
    />
  </view>
</template>

<style lang="scss" scoped>
.menu-page {
  position: fixed;
  top: var(--window-top, 0px);
  left: 0;
  right: 0;
  bottom: 0;
  margin: 0 auto;
  max-width: 640px;
  display: flex;
  flex-direction: column;
  background: $bg;
  overflow: hidden;
}

.menu-head {
  flex-shrink: 0;
  padding: 22rpx 24rpx 18rpx;
  background: linear-gradient(180deg, #fff8f2 0%, #fffdfb 100%);
  border-bottom: 2rpx solid $line;
}

.head-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.head-store {
  display: flex;
  align-items: center;
  gap: 12rpx;
  min-width: 0;
}

.store-name {
  font-size: 34rpx;
  font-weight: 800;
  letter-spacing: 1rpx;
}

.table-pill {
  padding: 4rpx 14rpx;
  border-radius: 8rpx;
  background: $brand;
  color: #fff;
  font-size: 21rpx;
  font-weight: 700;
  flex-shrink: 0;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-shrink: 0;
}

.head-action {
  height: 58rpx;
  min-width: 58rpx;
  padding: 0 14rpx;
  border-radius: 999rpx;
  background: #fff;
  box-shadow: $shadow-soft;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  font-size: 22rpx;
  font-weight: 600;
  color: $text-2;
}

.head-icon {
  font-size: 28rpx;
}

.bill-action {
  padding: 0 18rpx;
}

.bill-amount {
  color: $brand;
  font-weight: 700;
}

.head-sub {
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-top: 12rpx;
  font-size: 21rpx;
  color: $muted;
}

.status-dot {
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: $success;
  flex-shrink: 0;
}

.status-dot.warning {
  background: $warning;
}

.status-dot.danger {
  background: $danger;
}

.head-status {
  font-weight: 600;
  color: $text-2;
  flex-shrink: 0;
}

.head-divider {
  flex-shrink: 0;
}

.head-notice {
  flex: 1;
  min-width: 0;
}

.state-banner {
  flex-shrink: 0;
  padding: 14rpx 24rpx;
  background: #fff4dc;
  color: #8a6412;
  font-size: 22rpx;
  line-height: 1.4;
}

.state-banner.danger {
  background: #fdeceb;
  color: $danger;
}

.menu-body {
  flex: 1;
  min-height: 0;
  display: flex;
}

.cat-nav {
  width: 168rpx;
  height: 100%;
  flex-shrink: 0;
  background: #f2ece6;
}

.cat-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  padding: 26rpx 8rpx;
  color: $text-2;
}

.cat-item.active {
  background: $bg;
  color: $brand;
  font-weight: 700;
}

.cat-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 6rpx;
  height: 40rpx;
  border-radius: 0 6rpx 6rpx 0;
  background: $brand;
}

.cat-icon {
  font-size: 30rpx;
}

.cat-name {
  font-size: 22rpx;
  text-align: center;
  line-height: 1.2;
}

.dish-scroll {
  flex: 1;
  height: 100%;
  min-width: 0;
  padding: 0 20rpx;
}

.dish-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 24rpx 4rpx 16rpx;
}

.dish-cat-name {
  font-size: 30rpx;
  font-weight: 800;
}

.dish-count {
  font-size: 21rpx;
  color: $muted;
}

.dish-list {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.dish-bottom-space {
  height: 190rpx;
}
</style>
