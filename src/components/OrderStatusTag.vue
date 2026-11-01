<script setup lang="ts">
import { computed } from 'vue'
import { ORDER_STATUS_LABEL, type OrderStatus } from '@/types'

const props = defineProps<{
  status: OrderStatus
}>()

const tone = computed(() => {
  switch (props.status) {
    case 'pending_pay':
      return 'warning'
    case 'pending_accept':
      return 'brand'
    case 'cooking':
      return 'brand'
    case 'served':
      return 'success'
    case 'cancelled':
      return 'muted'
    default:
      return 'muted'
  }
})
</script>

<template>
  <text class="status-tag" :class="`status-tag--${tone}`">
    {{ ORDER_STATUS_LABEL[status] }}
  </text>
</template>

<style lang="scss" scoped>
.status-tag {
  display: inline-flex;
  align-items: center;
  height: 36rpx;
  padding: 0 14rpx;
  border-radius: 8rpx;
  font-size: 20rpx;
  font-weight: 600;
  white-space: nowrap;
}

.status-tag--brand {
  background: $brand-soft;
  color: $brand;
}

.status-tag--success {
  background: #e6f5ed;
  color: $success;
}

.status-tag--warning {
  background: #fff4dc;
  color: $warning;
}

.status-tag--muted {
  background: #f3efec;
  color: $muted;
}
</style>
