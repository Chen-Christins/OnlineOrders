<script setup lang="ts">
import { reactive, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { db, resetDb } from '@/services/db'
import {
  addTable,
  loadAdminSettings,
  removeTable,
  updateConfig,
  updateTable,
} from '@/services/appService'
import { currentStaff, requireStaff, staffLogout } from '@/services/auth'
import { USE_API } from '@/services/runtimeConfig'
import type { TableInfo } from '@/types'
import { useCartStore } from '@/stores/cart'
import FontSizePicker from '@/components/FontSizePicker.vue'

const cart = useCartStore()
const staff = currentStaff()

const form = reactive({
  name: db.config.name,
  slogan: db.config.slogan,
  notice: db.config.notice,
  businessHours: db.config.businessHours,
  phone: db.config.phone,
  address: db.config.address,
  payTiming: db.config.payTiming,
  serviceCallEnabled: db.config.serviceCallEnabled,
})

const newTable = reactive({
  no: '',
  seats: '4',
  zone: '大厅',
})

const editingTableNo = ref('')
const tableDraft = reactive({
  no: '',
  seats: '4',
  zone: '大厅',
})

const timingOptions = [
  {
    value: 'both' as const,
    label: '顾客自选',
    desc: '下单时由顾客选择先付或餐后结账',
  },
  {
    value: 'prepay' as const,
    label: '下单先付',
    desc: '每轮下单立即微信支付，适合快餐',
  },
  {
    value: 'postpay' as const,
    label: '餐后结账',
    desc: '用餐结束统一结账，适合正餐',
  },
]

function isTableBusy(no: string) {
  return db.sessions.some(
    (session) => session.tableNo === no && session.status !== 'closed',
  )
}

function onServiceCallChange(event: any) {
  form.serviceCallEnabled = !!event.detail.value
}

async function save() {
  if (!form.name.trim()) {
    uni.showToast({ title: '店铺名称不能为空', icon: 'none' })
    return
  }
  try {
    await updateConfig({
      name: form.name.trim(),
      slogan: form.slogan.trim(),
      notice: form.notice.trim(),
      businessHours: form.businessHours.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      payTiming: form.payTiming,
      serviceCallEnabled: form.serviceCallEnabled,
    })
    uni.showToast({ title: '设置已保存', icon: 'success' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '保存失败',
      icon: 'none',
    })
  }
}

function startEditTable(table: TableInfo) {
  editingTableNo.value = table.no
  tableDraft.no = table.no
  tableDraft.seats = String(table.seats)
  tableDraft.zone = table.zone
}

function cancelEditTable() {
  editingTableNo.value = ''
}

async function saveEditTable() {
  try {
    await updateTable(editingTableNo.value, {
      no: tableDraft.no,
      seats: Number(tableDraft.seats) || 4,
      zone: tableDraft.zone,
    })
    editingTableNo.value = ''
    uni.showToast({ title: '桌台已更新', icon: 'success' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '保存失败',
      icon: 'none',
    })
  }
}

async function handleAddTable() {
  try {
    await addTable({
      no: newTable.no,
      seats: Number(newTable.seats) || 4,
      zone: newTable.zone || '大厅',
    })
    newTable.no = ''
    uni.showToast({ title: '桌台已添加', icon: 'success' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '添加失败',
      icon: 'none',
    })
  }
}

function handleRemoveTable(no: string) {
  if (isTableBusy(no)) {
    uni.showToast({ title: '该桌台有进行中的用餐', icon: 'none' })
    return
  }
  uni.showModal({
    title: '删除桌台',
    content: `确定删除 ${no} 桌吗？删除后对应桌码将失效。`,
    confirmColor: '#D94A3D',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await removeTable(no)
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

async function hydrate() {
  try {
    await loadAdminSettings()
    Object.assign(form, {
      name: db.config.name,
      slogan: db.config.slogan,
      notice: db.config.notice,
      businessHours: db.config.businessHours,
      phone: db.config.phone,
      address: db.config.address,
      payTiming: db.config.payTiming,
      serviceCallEnabled: db.config.serviceCallEnabled,
    })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '加载设置失败',
      icon: 'none',
    })
  }
}

onLoad(() => {
  if (!requireStaff()) return
  void hydrate()
})

function resetDemo() {
  if (USE_API) {
    uni.showToast({ title: '后端模式请在数据库侧重置', icon: 'none' })
    return
  }
  uni.showModal({
    title: '重置演示数据',
    content: '将恢复初始菜品、桌台和示例订单，所有本地数据会被清空。',
    confirmColor: '#D94A3D',
    success: (res) => {
      if (!res.confirm) return
      resetDb()
      cart.clear()
      uni.showToast({ title: '已重置', icon: 'success' })
      setTimeout(() => {
        uni.reLaunch({ url: '/pages/index/index' })
      }, 700)
    },
  })
}
</script>

<template>
  <view class="page merchant-page settings-page">
    <view class="card">
      <view class="section-title">店铺信息</view>

      <view class="field">
        <text class="field-label">店铺名称</text>
        <input v-model="form.name" class="input" maxlength="20" />
      </view>

      <view class="field">
        <text class="field-label">标语</text>
        <input v-model="form.slogan" class="input" maxlength="30" />
      </view>

      <view class="field">
        <text class="field-label">公告</text>
        <textarea v-model="form.notice" class="textarea" maxlength="120" />
      </view>

      <view class="field-row">
        <view class="field grow">
          <text class="field-label">营业时间</text>
          <input v-model="form.businessHours" class="input" maxlength="30" />
        </view>
        <view class="field grow">
          <text class="field-label">联系电话</text>
          <input v-model="form.phone" class="input" maxlength="30" />
        </view>
      </view>

      <view class="field">
        <text class="field-label">门店地址</text>
        <input v-model="form.address" class="input" maxlength="60" />
      </view>
    </view>

    <view class="card">
      <view class="section-title">付款设置</view>
      <view
        v-for="option in timingOptions"
        :key="option.value"
        class="timing-option"
        :class="{ active: form.payTiming === option.value }"
        @tap="form.payTiming = option.value"
      >
        <view class="grow">
          <view class="timing-title">{{ option.label }}</view>
          <view class="timing-desc">{{ option.desc }}</view>
        </view>
        <view class="radio" :class="{ on: form.payTiming === option.value }" />
      </view>
    </view>

    <view class="card">
      <view class="row between">
        <view>
          <view class="section-title no-margin">服务呼叫</view>
          <view class="switch-desc">允许顾客在点餐页和账单页呼叫服务员</view>
        </view>
        <switch
          :checked="form.serviceCallEnabled"
          color="#E8552D"
          @change="onServiceCallChange"
        />
      </view>
    </view>

    <!-- #ifdef H5 -->
    <view class="card">
      <view class="section-title">字体大小</view>
      <FontSizePicker />
    </view>
    <!-- #endif -->

    <view class="card">
      <view class="row between">
        <text class="section-title no-margin">桌台管理</text>
        <text class="small muted">{{ db.tables.length }} 桌</text>
      </view>

      <view class="add-table-row">
        <input
          v-model="newTable.no"
          class="input table-no-input"
          maxlength="8"
          placeholder="A07"
        />
        <input
          v-model="newTable.seats"
          class="input table-seat-input"
          type="number"
          placeholder="座位"
        />
        <input
          v-model="newTable.zone"
          class="input table-zone-input"
          maxlength="8"
          placeholder="区域"
        />
        <view class="add-table-btn" @tap="handleAddTable">添加</view>
      </view>

      <view class="table-list">
        <view
          v-for="table in db.tables"
          :key="table.no"
          class="table-row"
          :class="{ editing: editingTableNo === table.no }"
        >
          <template v-if="editingTableNo === table.no">
            <view class="edit-fields">
              <input
                v-model="tableDraft.no"
                class="input edit-no"
                maxlength="8"
                placeholder="桌号"
              />
              <input
                v-model="tableDraft.seats"
                class="input edit-seats"
                type="number"
                placeholder="座位"
              />
              <input
                v-model="tableDraft.zone"
                class="input edit-zone"
                maxlength="8"
                placeholder="区域"
              />
            </view>
            <view class="table-edit-actions">
              <view class="table-cancel" @tap="cancelEditTable">取消</view>
              <view class="table-save" @tap="saveEditTable">保存</view>
            </view>
          </template>
          <template v-else>
            <view class="table-badge">{{ table.no }}</view>
            <view class="grow">
              <view class="table-name">{{ table.no }} 桌</view>
              <view class="table-meta">
                {{ table.seats }} 人 · {{ table.zone }}
                <text v-if="isTableBusy(table.no)" class="busy">使用中</text>
              </view>
            </view>
            <view class="table-actions">
              <view class="table-edit" @tap="startEditTable(table)">编辑</view>
              <view class="table-delete" @tap="handleRemoveTable(table.no)">
                删除
              </view>
            </view>
          </template>
        </view>
      </view>

      <view class="table-tip">
        使用中的桌台可以修改座位数和区域；修改桌号需要先清台。修改桌号后，旧桌码需要重新生成。
      </view>
    </view>

    <view v-if="USE_API" class="card">
      <view class="row between">
        <view>
          <view class="section-title no-margin">商家账号</view>
          <view class="small muted" style="margin-top: 4rpx">
            {{ staff?.name || staff?.username || '已登录' }} · 退出后需重新登录
          </view>
        </view>
        <view class="logout-btn" @tap="staffLogout">退出登录</view>
      </view>
    </view>

    <view class="card pay-note">
      <view class="pay-note-title">关于真实支付</view>
      <view class="pay-note-text">
        当前为本地演示，支付不会真实扣款。接入微信支付需要：企业主体小程序 AppID、
        微信支付商户号、后端下单与回调服务；支付宝将在后续版本开放。
      </view>
    </view>

    <view v-if="!USE_API" class="card danger-card">
      <view class="danger-title">重置演示数据</view>
      <view class="danger-desc">恢复初始菜品、桌台和示例订单，清空本地数据。</view>
      <view class="danger-btn" @tap="resetDemo">重置全部数据</view>
    </view>

    <view class="save-bar">
      <view class="btn btn-primary save-btn" @tap="save">保存设置</view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.settings-page {
  padding-bottom: calc(env(safe-area-inset-bottom) + 170rpx);
}

.field-label {
  display: block;
  font-size: 23rpx;
  font-weight: 600;
  color: $text-2;
  margin-bottom: 10rpx;
}

.field-row {
  display: flex;
  gap: 16rpx;
}

.section-title.no-margin {
  margin-bottom: 0;
}

.timing-option {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 18rpx 20rpx;
  border-radius: 18rpx;
  border: 2rpx solid $line;
  margin-top: 14rpx;
}

.timing-option.active {
  border-color: $brand;
  background: $brand-soft;
}

.timing-title {
  font-size: 26rpx;
  font-weight: 700;
}

.timing-desc {
  margin-top: 2rpx;
  font-size: 20rpx;
  color: $muted;
}

.radio {
  width: 32rpx;
  height: 32rpx;
  border-radius: 50%;
  border: 3rpx solid #d8c9be;
  flex-shrink: 0;
}

.radio.on {
  border-color: $brand;
  background: radial-gradient(circle, $brand 0 45%, transparent 48%);
}

.switch-desc {
  font-size: 20rpx;
  color: $muted;
  margin-top: 4rpx;
}

.add-table-row {
  display: flex;
  gap: 10rpx;
  margin-top: 18rpx;
}

.table-no-input {
  width: 120rpx;
  flex-shrink: 0;
  text-align: center;
}

.table-seat-input {
  width: 110rpx;
  flex-shrink: 0;
  text-align: center;
}

.table-zone-input {
  flex: 1;
  min-width: 0;
}

.add-table-btn {
  flex-shrink: 0;
  height: 88rpx;
  padding: 0 26rpx;
  border-radius: 16rpx;
  background: $brand;
  color: #fff;
  font-size: 24rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
}

.table-list {
  margin-top: 12rpx;
}

.table-row {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 16rpx 0;
  border-bottom: 2rpx solid #f8f2ed;
}

.table-row:last-child {
  border-bottom: none;
}

.table-badge {
  width: 70rpx;
  height: 70rpx;
  border-radius: 18rpx;
  background: #faf6f2;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  font-weight: 800;
  flex-shrink: 0;
}

.table-name {
  font-size: 25rpx;
  font-weight: 600;
}

.table-meta {
  font-size: 20rpx;
  color: $muted;
}

.busy {
  margin-left: 8rpx;
  color: $warning;
  font-weight: 600;
}

.table-row.editing {
  flex-wrap: wrap;
  background: #faf6f2;
  border-radius: 16rpx;
  padding: 14rpx;
  border-bottom: none;
}

.edit-fields {
  display: flex;
  gap: 8rpx;
  width: 100%;
}

.edit-no {
  width: 110rpx;
  height: 68rpx;
  flex-shrink: 0;
  text-align: center;
  background: #fff;
  font-size: 24rpx;
}

.edit-seats {
  width: 100rpx;
  height: 68rpx;
  flex-shrink: 0;
  text-align: center;
  background: #fff;
  font-size: 24rpx;
}

.edit-zone {
  flex: 1;
  min-width: 0;
  height: 68rpx;
  background: #fff;
  font-size: 24rpx;
}

.table-edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10rpx;
  width: 100%;
  margin-top: 12rpx;
}

.table-cancel,
.table-save {
  height: 56rpx;
  padding: 0 26rpx;
  border-radius: 999rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  font-weight: 600;
}

.table-cancel {
  background: #f2ece7;
  color: $text-2;
}

.table-save {
  background: $brand;
  color: #fff;
}

.table-actions {
  display: flex;
  gap: 8rpx;
  flex-shrink: 0;
}

.table-edit {
  flex-shrink: 0;
  font-size: 21rpx;
  color: $brand;
  padding: 10rpx;
}

.table-delete {
  flex-shrink: 0;
  font-size: 21rpx;
  color: $danger;
  padding: 10rpx;
}

.table-tip {
  margin-top: 14rpx;
  padding-top: 14rpx;
  border-top: 2rpx solid #f8f2ed;
  font-size: 19rpx;
  color: $muted;
  line-height: 1.6;
}

.pay-note {
  background: #fff8e8;
  border: 2rpx solid #f3e2bc;
}

.pay-note-title {
  font-size: 25rpx;
  font-weight: 700;
  color: #8a6412;
}

.pay-note-text {
  margin-top: 8rpx;
  font-size: 21rpx;
  color: #9a7a35;
  line-height: 1.65;
}

.danger-card {
  background: #fdfafa;
  border: 2rpx solid #f3dedb;
}

.danger-title {
  font-size: 25rpx;
  font-weight: 700;
  color: $danger;
}

.danger-desc {
  margin-top: 4rpx;
  font-size: 21rpx;
  color: $muted;
}

.danger-btn {
  margin-top: 16rpx;
  height: 68rpx;
  border-radius: 999rpx;
  background: #fdeceb;
  color: $danger;
  font-size: 23rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.logout-btn {
  flex-shrink: 0;
  height: 64rpx;
  padding: 0 24rpx;
  border-radius: 999rpx;
  background: #f6f1ed;
  color: $text-2;
  font-size: 22rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
}

.save-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  padding: 18rpx 24rpx calc(env(safe-area-inset-bottom) + 18rpx);
  background: rgba(255, 255, 255, 0.97);
  border-top: 2rpx solid $line;
  backdrop-filter: blur(16rpx);
}

.save-btn {
  max-width: 640px;
  margin: 0 auto;
}
</style>
