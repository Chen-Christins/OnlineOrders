<script setup lang="ts">
import type { Dish } from '@/types'
import { formatPrice } from '@/utils/format'

const props = defineProps<{
  dish: Dish
  qty?: number
}>()

const emit = defineEmits<{
  (e: 'add', dish: Dish): void
}>()

function handleAdd() {
  if (props.dish.soldOut || props.dish.status === 'off') return
  emit('add', props.dish)
}
</script>

<template>
  <view
    class="dish"
    :class="{ disabled: dish.soldOut || dish.status === 'off' }"
    @tap="handleAdd"
  >
    <view
      class="dish-emoji"
      :style="dish.image ? undefined : { background: dish.color }"
    >
      <image
        v-if="dish.image"
        :src="dish.image"
        mode="aspectFill"
        class="dish-image"
      />
      <template v-else>{{ dish.emoji }}</template>
      <view v-if="dish.soldOut" class="sold-out">已售罄</view>
    </view>

    <view class="dish-main">
      <view class="dish-name-row">
        <text class="dish-name ellipsis">{{ dish.name }}</text>
        <view v-if="qty" class="qty-badge">{{ qty }}</view>
      </view>
      <view class="dish-desc ellipsis">{{ dish.description }}</view>
      <view class="dish-tags">
        <text v-for="tag in dish.tags" :key="tag" class="tag">{{ tag }}</text>
      </view>
      <view class="dish-bottom">
        <text class="price">{{ formatPrice(dish.price) }}</text>
        <view
          class="add-btn"
          :class="{ 'add-btn--spec': dish.specGroups.length > 0 }"
        >
          {{ dish.specGroups.length > 0 ? '选规格' : '＋' }}
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.dish {
  display: flex;
  gap: 22rpx;
  padding: 24rpx;
  background: $card;
  border-radius: $radius-lg;
  box-shadow: $shadow-soft;
  transition: opacity 0.15s ease;
}

.dish:active {
  opacity: 0.86;
}

.dish.disabled {
  opacity: 0.55;
}

.dish-emoji {
  position: relative;
  width: 156rpx;
  height: 156rpx;
  border-radius: 24rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 76rpx;
  flex-shrink: 0;
  overflow: hidden;
}

.dish-image {
  width: 100%;
  height: 100%;
}

.sold-out {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(43, 33, 28, 0.5);
  color: #fff;
  font-size: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
}

.dish-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.dish-name-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.dish-name {
  font-size: 30rpx;
  font-weight: 700;
  color: $text;
  flex: 1;
  min-width: 0;
}

.qty-badge {
  min-width: 34rpx;
  height: 34rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: $brand;
  color: #fff;
  font-size: 20rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dish-desc {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $muted;
}

.dish-tags {
  display: flex;
  gap: 8rpx;
  margin-top: 10rpx;
  flex-wrap: wrap;
}

.dish-bottom {
  margin-top: auto;
  padding-top: 10rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dish-bottom .price {
  font-size: 34rpx;
}

.add-btn {
  width: 58rpx;
  height: 58rpx;
  border-radius: 50%;
  background: $brand;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34rpx;
  font-weight: 600;
  box-shadow: 0 6rpx 16rpx rgba(232, 85, 45, 0.28);
}

.add-btn--spec {
  width: auto;
  height: 56rpx;
  padding: 0 20rpx;
  border-radius: 999rpx;
  font-size: 22rpx;
}
</style>
