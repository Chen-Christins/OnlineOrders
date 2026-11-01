<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Dish, SelectedOption } from '@/types'
import { formatPrice } from '@/utils/format'

const props = defineProps<{
  visible: boolean
  dish: Dish | null
  initialQty?: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (
    e: 'confirm',
    payload: { options: SelectedOption[]; qty: number; note: string },
  ): void
}>()

const selections = ref<Record<string, string[]>>({})
const qty = ref(1)
const note = ref('')

watch(
  () => [props.visible, props.dish?.id] as const,
  () => {
    if (!props.visible || !props.dish) return
    const next: Record<string, string[]> = {}
    props.dish.specGroups.forEach((group) => {
      if (group.type === 'single' && group.required && group.options.length) {
        next[group.id] = [group.options[0].id]
      } else {
        next[group.id] = []
      }
    })
    selections.value = next
    qty.value = props.initialQty && props.initialQty > 0 ? props.initialQty : 1
    note.value = ''
  },
  { immediate: true },
)

const selectedOptions = computed<SelectedOption[]>(() => {
  if (!props.dish) return []
  const result: SelectedOption[] = []
  props.dish.specGroups.forEach((group) => {
    const ids = selections.value[group.id] ?? []
    group.options.forEach((option) => {
      if (ids.includes(option.id)) {
        result.push({
          groupId: group.id,
          groupName: group.name,
          optionId: option.id,
          optionName: option.name,
          priceDelta: option.priceDelta,
        })
      }
    })
  })
  return result
})

const unitPrice = computed(() => {
  if (!props.dish) return 0
  return (
    props.dish.price +
    selectedOptions.value.reduce((sum, option) => sum + option.priceDelta, 0)
  )
})

const totalPrice = computed(() => unitPrice.value * qty.value)

const selectedSummary = computed(() =>
  selectedOptions.value
    .map((option) => `${option.groupName}：${option.optionName}`)
    .join(' · '),
)

function toggleOption(groupId: string, optionId: string) {
  if (!props.dish) return
  const group = props.dish.specGroups.find((item) => item.id === groupId)
  if (!group) return
  const current = selections.value[groupId] ?? []

  if (group.type === 'single') {
    selections.value[groupId] = [optionId]
    return
  }

  if (current.includes(optionId)) {
    selections.value[groupId] = current.filter((id) => id !== optionId)
    return
  }

  if (group.max > 0 && current.length >= group.max) {
    uni.showToast({ title: `最多选 ${group.max} 项`, icon: 'none' })
    return
  }

  selections.value[groupId] = [...current, optionId]
}

function changeQty(delta: number) {
  qty.value = Math.max(1, qty.value + delta)
}

function confirm() {
  if (!props.dish) return
  const missing = props.dish.specGroups.find(
    (group) => group.required && !(selections.value[group.id]?.length ?? 0),
  )
  if (missing) {
    uni.showToast({ title: `请选择${missing.name}`, icon: 'none' })
    return
  }
  emit('confirm', {
    options: selectedOptions.value,
    qty: qty.value,
    note: note.value,
  })
}
</script>

<template>
  <view v-if="visible && dish" class="spec-root">
    <view class="spec-mask" @tap="emit('close')" />
    <view class="spec-sheet">
      <view class="spec-head">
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
        </view>
        <view class="grow">
          <view class="dish-name">{{ dish.name }}</view>
          <view class="dish-desc">{{ dish.description }}</view>
        </view>
        <view class="spec-close" @tap="emit('close')">✕</view>
      </view>

      <scroll-view scroll-y class="spec-body">
        <view v-for="group in dish.specGroups" :key="group.id" class="group">
          <view class="group-head">
            <text class="group-name">{{ group.name }}</text>
            <text class="group-tip">
              {{ group.type === 'single' ? '单选' : `多选${group.max ? ` · 最多${group.max}项` : ''}` }}
              <text v-if="group.required" class="required">必选</text>
            </text>
          </view>
          <view class="options">
            <view
              v-for="option in group.options"
              :key="option.id"
              class="option"
              :class="{ active: (selections[group.id] ?? []).includes(option.id) }"
              @tap="toggleOption(group.id, option.id)"
            >
              <text>{{ option.name }}</text>
              <text v-if="option.priceDelta" class="option-delta">
                +¥{{ formatPrice(option.priceDelta) }}
              </text>
            </view>
          </view>
        </view>

        <view class="group">
          <view class="group-head">
            <text class="group-name">备注</text>
            <text class="group-tip">选填</text>
          </view>
          <input
            v-model="note"
            class="note-input"
            placeholder="如：少辣、不要香菜"
            maxlength="40"
          />
        </view>
      </scroll-view>

      <view v-if="selectedOptions.length" class="spec-selected">
        <text class="spec-selected-label">已选</text>
        <text class="spec-selected-value ellipsis">{{ selectedSummary }}</text>
      </view>

      <view class="spec-foot">
        <view class="qty">
          <view class="qty-btn" @tap="changeQty(-1)">−</view>
          <text class="qty-value">{{ qty }}</text>
          <view class="qty-btn" @tap="changeQty(1)">＋</view>
        </view>
        <view class="add-btn" @tap="confirm">
          加入购物车 · ¥{{ formatPrice(totalPrice) }}
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.spec-root {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 60;
}

.spec-mask {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(30, 18, 12, 0.45);
}

.spec-sheet {
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 100%;
  max-width: 750rpx;
  transform: translateX(-50%);
  background: $card;
  border-radius: 40rpx 40rpx 0 0;
  padding-bottom: calc(env(safe-area-inset-bottom) + 28rpx);
  display: flex;
  flex-direction: column;
  max-height: 82vh;
}

.spec-head {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 32rpx 32rpx 20rpx;
}

.dish-emoji {
  width: 108rpx;
  height: 108rpx;
  border-radius: 24rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 56rpx;
  flex-shrink: 0;
}

.dish-image {
  width: 100%;
  height: 100%;
}

.dish-name {
  font-size: 34rpx;
  font-weight: 700;
}

.dish-desc {
  font-size: 23rpx;
  color: $muted;
  margin-top: 6rpx;
  line-height: 1.4;
}

.spec-close {
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: $muted;
  font-size: 32rpx;
  flex-shrink: 0;
}

.spec-body {
  padding: 0 32rpx;
  flex: 1;
  min-height: 0;
}

.group {
  padding: 22rpx 0;
  border-top: 2rpx solid $line;
}

.group-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 18rpx;
}

.group-name {
  font-size: 28rpx;
  font-weight: 700;
}

.group-tip {
  font-size: 21rpx;
  color: $muted;
}

.required {
  color: $brand;
  margin-left: 8rpx;
}

.options {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.option {
  display: flex;
  align-items: center;
  gap: 8rpx;
  padding: 14rpx 24rpx;
  border-radius: 999rpx;
  background: #f7f2ee;
  border: 2rpx solid transparent;
  font-size: 26rpx;
  color: $text-2;
}

.option.active {
  background: $brand-soft;
  border-color: $brand;
  color: $brand;
  font-weight: 600;
}

.option-delta {
  font-size: 21rpx;
  opacity: 0.8;
}

.note-input {
  height: 80rpx;
  padding: 0 24rpx;
  background: #f7f2ee;
  border-radius: 16rpx;
  font-size: 26rpx;
}

.spec-selected {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 0 32rpx 16rpx;
  font-size: 22rpx;
}

.spec-selected-label {
  flex-shrink: 0;
  color: $muted;
}

.spec-selected-value {
  flex: 1;
  min-width: 0;
  color: $text-2;
  font-weight: 600;
}

.spec-foot {
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 20rpx 32rpx 4rpx;
  border-top: 2rpx solid $line;
}

.qty {
  display: flex;
  align-items: center;
  gap: 20rpx;
  flex-shrink: 0;
}

.qty-btn {
  width: 60rpx;
  height: 60rpx;
  border-radius: 50%;
  background: #f4efeb;
  color: $text;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32rpx;
}

.qty-value {
  min-width: 32rpx;
  text-align: center;
  font-weight: 700;
  font-size: 30rpx;
}

.add-btn {
  flex: 1;
  height: 88rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f26a3e, $brand);
  color: #fff;
  font-size: 28rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 12rpx 28rpx rgba(232, 85, 45, 0.22);
}

/* H5 宽屏体验：规格弹窗改为居中，而不是贴底 */
/* #ifdef H5 */
.spec-sheet {
  top: 50%;
  bottom: auto;
  transform: translate(-50%, -50%);
  width: 680px;
  max-width: calc(100vw - 48px);
  max-height: 84vh;
  border-radius: 32rpx;
  padding-bottom: 24rpx;
}
/* #endif */
</style>
