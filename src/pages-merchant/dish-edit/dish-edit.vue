<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { db } from '@/services/db'
import {
  createDish,
  createDishId,
  deleteDish,
  loadAdminMenu,
  updateDish,
} from '@/services/appService'
import { requireStaff } from '@/services/auth'
import type { Dish, SpecGroup } from '@/types'
import { makeId } from '@/utils/id'
import { pickDishImage } from '@/utils/image'

interface FormOption {
  id: string
  name: string
  priceDelta: number | string
}

interface FormGroup {
  id: string
  name: string
  type: 'single' | 'multi'
  required: boolean
  max: number | string
  options: FormOption[]
}

const editingId = ref('')

const form = reactive({
  name: '',
  categoryId: '',
  price: '',
  description: '',
  image: '',
  emoji: '🍽️',
  color: '#FDE7E1',
  tagsText: '',
  status: 'on' as 'on' | 'off',
  soldOut: false,
  specGroups: [] as FormGroup[],
})

const colorOptions = [
  '#FDE7E1',
  '#FFEAD5',
  '#FFF3D6',
  '#E4F3E8',
  '#E4EEF9',
  '#F3E8DC',
  '#EFE7FA',
  '#F0F0F0',
]

const categories = computed(() =>
  db.categories.slice().sort((a, b) => a.sort - b.sort),
)
const categoryNames = computed(() => categories.value.map((item) => item.name))
const categoryIndex = computed(() => {
  const index = categories.value.findIndex((item) => item.id === form.categoryId)
  return index >= 0 ? index : 0
})
const isEdit = computed(() => !!editingId.value)

function onCategoryChange(event: any) {
  const index = Number(event.detail.value)
  form.categoryId = categories.value[index]?.id || ''
}

function onStatusChange(event: any) {
  form.status = event.detail.value ? 'on' : 'off'
}

function onSoldOutChange(event: any) {
  form.soldOut = !!event.detail.value
}

function onRequiredChange(group: FormGroup, event: any) {
  group.required = !!event.detail.value
}

function addGroup() {
  form.specGroups.push({
    id: makeId('g'),
    name: '规格',
    type: 'single',
    required: true,
    max: 1,
    options: [{ id: makeId('o'), name: '', priceDelta: 0 }],
  })
}

function removeGroup(index: number) {
  form.specGroups.splice(index, 1)
}

function addOption(group: FormGroup) {
  group.options.push({ id: makeId('o'), name: '', priceDelta: 0 })
}

function removeOption(groupIndex: number, optionIndex: number) {
  form.specGroups[groupIndex].options.splice(optionIndex, 1)
}

async function chooseImage() {
  let image = ''
  let errorMessage = ''
  try {
    uni.showLoading({ title: '处理图片…', mask: true })
    image = await pickDishImage()
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : ''
  } finally {
    uni.hideLoading()
  }

  if (errorMessage) {
    uni.showToast({ title: errorMessage, icon: 'none' })
    return
  }
  if (!image) return
  if (image.length > 500000) {
    uni.showToast({ title: '图片过大，请换一张', icon: 'none' })
    return
  }
  form.image = image
  uni.showToast({ title: '图片已就绪', icon: 'none' })
}

function setGroupType(group: FormGroup, type: 'single' | 'multi') {
  group.type = type
  group.max = type === 'single' ? 1 : group.max && group.max !== 1 ? group.max : 3
}

async function save() {
  if (!form.name.trim()) {
    uni.showToast({ title: '请填写菜品名称', icon: 'none' })
    return
  }
  if (!form.categoryId) {
    uni.showToast({ title: '请选择分类', icon: 'none' })
    return
  }
  const price = Number(form.price)
  if (!Number.isFinite(price) || price < 0) {
    uni.showToast({ title: '请填写正确的价格', icon: 'none' })
    return
  }

  const specGroups: SpecGroup[] = form.specGroups
    .map((group) => ({
      id: group.id,
      name: group.name.trim(),
      type: group.type,
      required: group.required,
      max: group.type === 'single' ? 1 : Number(group.max) || 0,
      options: group.options
        .filter((option) => option.name.trim())
        .map((option) => ({
          id: option.id,
          name: option.name.trim(),
          priceDelta: Number(option.priceDelta) || 0,
        })),
    }))
    .filter((group) => group.name && group.options.length > 0)

  const existing = editingId.value
    ? db.dishes.find((dish) => dish.id === editingId.value)
    : undefined
  const sameCategory = db.dishes.filter(
    (dish) => dish.categoryId === form.categoryId,
  )
  const nextSort =
    existing?.sort ??
    sameCategory.reduce((max, dish) => Math.max(max, dish.sort), 0) + 1

  const dish: Dish = {
    id: editingId.value || createDishId(),
    categoryId: form.categoryId,
    name: form.name.trim(),
    description: form.description.trim(),
    price: Math.round(price * 100) / 100,
    image: form.image || undefined,
    emoji: form.emoji.trim() || '🍽️',
    color: form.color,
    tags: form.tagsText
      .split(/[,，\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 4),
    specGroups,
    status: form.status,
    soldOut: form.soldOut,
    sort: nextSort,
  }

  try {
    if (isEdit.value) {
      await updateDish(dish)
    } else {
      await createDish(dish)
    }
    uni.showToast({ title: '已保存', icon: 'success' })
    setTimeout(() => uni.navigateBack(), 500)
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '保存失败',
      icon: 'none',
    })
  }
}

function removeDish() {
  if (!editingId.value) return
  uni.showModal({
    title: '删除菜品',
    content: '删除后顾客将无法看到该菜品，确定继续吗？',
    confirmColor: '#D94A3D',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await deleteDish(editingId.value)
        uni.showToast({ title: '已删除', icon: 'none' })
        setTimeout(() => uni.navigateBack(), 500)
      } catch (error) {
        uni.showToast({
          title: error instanceof Error ? error.message : '删除失败',
          icon: 'none',
        })
      }
    },
  })
}

onLoad((query: any) => {
  if (!requireStaff()) return
  const id = String(query?.id || '')
  editingId.value = id
  void bootstrap(id, String(query?.categoryId || ''))
})

async function bootstrap(id: string, categoryId: string) {
  try {
    await loadAdminMenu()
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '加载菜品失败',
      icon: 'none',
    })
  }

  if (id) {
    const dish = db.dishes.find((item) => item.id === id)
    if (!dish) {
      uni.showToast({ title: '菜品不存在', icon: 'none' })
      setTimeout(() => uni.navigateBack(), 500)
      return
    }
    form.name = dish.name
    form.categoryId = dish.categoryId
    form.price = String(dish.price)
    form.description = dish.description
    form.image = dish.image || ''
    form.emoji = dish.emoji
    form.color = dish.color
    form.tagsText = dish.tags.join('，')
    form.status = dish.status
    form.soldOut = dish.soldOut
    form.specGroups = JSON.parse(JSON.stringify(dish.specGroups))
    return
  }

  form.categoryId = categories.value.some((item) => item.id === categoryId)
    ? categoryId
    : categories.value[0]?.id || ''
}
</script>

<template>
  <view class="page merchant-page dish-edit">
    <view class="card">
      <view class="section-title">基本信息</view>

      <view class="field">
        <text class="field-label">菜品名称</text>
        <input
          v-model="form.name"
          class="input"
          placeholder="例如：招牌红烧肉"
          maxlength="20"
        />
      </view>

      <view class="field">
        <text class="field-label">所属分类</text>
        <picker
          :range="categoryNames"
          :value="categoryIndex"
          @change="onCategoryChange"
        >
          <view class="picker-value">
            <text>{{ categoryNames[categoryIndex] || '请选择分类' }}</text>
            <text class="picker-arrow">›</text>
          </view>
        </picker>
      </view>

      <view class="field-row">
        <view class="field grow">
          <text class="field-label">价格（元）</text>
          <input
            v-model="form.price"
            class="input"
            type="digit"
            placeholder="0.00"
          />
        </view>
        <view class="field icon-field">
          <text class="field-label">图标</text>
          <input v-model="form.emoji" class="input center-input" maxlength="4" />
        </view>
      </view>

      <view class="field">
        <text class="field-label">菜品描述</text>
        <textarea
          v-model="form.description"
          class="textarea"
          placeholder="简单描述口味和特色"
          maxlength="60"
        />
      </view>

      <view class="field">
        <text class="field-label">标签（逗号分隔）</text>
        <input
          v-model="form.tagsText"
          class="input"
          placeholder="招牌，下饭，微辣"
          maxlength="40"
        />
      </view>

      <view class="field">
        <view class="row between image-label-row">
          <text class="field-label no-margin">菜品图片</text>
          <text class="field-hint">可选，设置后优先展示</text>
        </view>
        <view class="image-editor">
          <view class="image-preview" :style="{ background: form.color }">
            <image
              v-if="form.image"
              :src="form.image"
              mode="aspectFill"
              class="preview-img"
            />
            <text v-else class="preview-emoji">{{ form.emoji }}</text>
          </view>
          <view class="image-actions">
            <view class="image-btn primary" @tap="chooseImage">上传图片</view>
            <view v-if="form.image" class="image-btn" @tap="form.image = ''">
              移除图片
            </view>
            <view class="image-tip">
              演示环境会压缩后保存在本地；正式环境请上传到对象存储并保存 URL。
            </view>
          </view>
        </view>
      </view>

      <view class="field">
        <text class="field-label">卡片底色</text>
        <view class="colors">
          <view
            v-for="color in colorOptions"
            :key="color"
            class="color-dot"
            :class="{ active: form.color === color }"
            :style="{ background: color }"
            @tap="form.color = color"
          />
        </view>
      </view>

      <view class="switch-row">
        <view>
          <view class="switch-title">上架销售</view>
          <view class="switch-desc">关闭后顾客端不可见</view>
        </view>
        <switch
          :checked="form.status === 'on'"
          color="#E8552D"
          @change="onStatusChange"
        />
      </view>

      <view class="switch-row">
        <view>
          <view class="switch-title">标记售罄</view>
          <view class="switch-desc">仍然展示，但顾客无法下单</view>
        </view>
        <switch
          :checked="form.soldOut"
          color="#F5A623"
          @change="onSoldOutChange"
        />
      </view>
    </view>

    <view class="card spec-card">
      <view class="row between">
        <text class="section-title">规格 / 加料</text>
        <view class="add-group" @tap="addGroup">＋ 添加规格组</view>
      </view>

      <view v-if="!form.specGroups.length" class="spec-empty">
        未设置规格时，顾客点击菜品会直接加入购物车。
        可添加“份量”“辣度”等单选规格，或“加料”等多选加料。
      </view>

      <view
        v-for="(group, groupIndex) in form.specGroups"
        :key="group.id"
        class="group-card"
      >
        <view class="group-top">
          <input
            v-model="group.name"
            class="input group-name"
            placeholder="规格组名称，如：辣度"
            maxlength="12"
          />
          <view class="group-remove" @tap="removeGroup(groupIndex)">删除</view>
        </view>

        <view class="group-opts">
          <view
            class="type-chip"
            :class="{ active: group.type === 'single' }"
            @tap="setGroupType(group, 'single')"
          >
            单选
          </view>
          <view
            class="type-chip"
            :class="{ active: group.type === 'multi' }"
            @tap="setGroupType(group, 'multi')"
          >
            多选
          </view>
          <view class="required-toggle">
            <text>必选</text>
            <switch
              :checked="group.required"
              color="#E8552D"
              style="transform: scale(0.7)"
              @change="onRequiredChange(group, $event)"
            />
          </view>
        </view>

        <view v-if="group.type === 'multi'" class="max-row">
          <text>最多可选</text>
          <input
            v-model="group.max"
            class="input max-input"
            type="number"
            placeholder="0"
          />
          <text>项（0 表示不限）</text>
        </view>

        <view class="option-list">
          <view
            v-for="(option, optionIndex) in group.options"
            :key="option.id"
            class="option-row"
          >
            <input
              v-model="option.name"
              class="input option-name"
              placeholder="选项名，如：大份"
              maxlength="12"
            />
            <input
              v-model="option.priceDelta"
              class="input option-price"
              type="digit"
              placeholder="加价"
            />
            <view class="option-remove" @tap="removeOption(groupIndex, optionIndex)">
              ✕
            </view>
          </view>
        </view>

        <view class="add-option" @tap="addOption(group)">＋ 添加选项</view>
      </view>
    </view>

    <view class="bottom-actions">
      <view v-if="isEdit" class="btn btn-danger delete-btn" @tap="removeDish">
        删除
      </view>
      <view class="btn btn-primary save-btn" @tap="save">保存菜品</view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.dish-edit {
  padding-bottom: 40rpx;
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

.icon-field {
  width: 150rpx;
  flex-shrink: 0;
}

.center-input {
  text-align: center;
  font-size: 32rpx;
}

.picker-value {
  height: 88rpx;
  padding: 0 24rpx;
  border-radius: 16rpx;
  background: #faf7f4;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 27rpx;
}

.picker-arrow {
  color: $muted;
  font-size: 30rpx;
}

.image-label-row {
  margin-bottom: 10rpx;
}

.field-label.no-margin {
  margin-bottom: 0;
}

.field-hint {
  font-size: 20rpx;
  color: $muted;
}

.image-editor {
  display: flex;
  gap: 20rpx;
  align-items: flex-start;
}

.image-preview {
  width: 160rpx;
  height: 160rpx;
  border-radius: 20rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.preview-img {
  width: 100%;
  height: 100%;
}

.preview-emoji {
  font-size: 70rpx;
}

.image-actions {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12rpx;
}

.image-btn {
  height: 60rpx;
  padding: 0 22rpx;
  border-radius: 999rpx;
  background: #f6f1ed;
  color: $text-2;
  font-size: 22rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
}

.image-btn.primary {
  background: $brand-soft;
  color: $brand;
}

.image-tip {
  width: 100%;
  font-size: 19rpx;
  color: $muted;
  line-height: 1.5;
}

.colors {
  display: flex;
  gap: 14rpx;
  flex-wrap: wrap;
}

.color-dot {
  width: 62rpx;
  height: 62rpx;
  border-radius: 50%;
  border: 4rpx solid transparent;
  box-shadow: inset 0 0 0 2rpx rgba(0, 0, 0, 0.04);
}

.color-dot.active {
  border-color: $brand;
  box-shadow: 0 0 0 4rpx rgba(232, 85, 45, 0.12);
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18rpx 0;
  border-top: 2rpx solid #f8f2ed;
}

.switch-title {
  font-size: 26rpx;
  font-weight: 600;
}

.switch-desc {
  margin-top: 2rpx;
  font-size: 20rpx;
  color: $muted;
}

.spec-card {
  margin-top: 20rpx;
}

.spec-card .section-title {
  margin-bottom: 0;
}

.add-group {
  font-size: 22rpx;
  color: $brand;
  font-weight: 700;
}

.spec-empty {
  margin-top: 18rpx;
  padding: 18rpx 20rpx;
  border-radius: 16rpx;
  background: #faf6f2;
  font-size: 21rpx;
  color: $muted;
  line-height: 1.6;
}

.group-card {
  margin-top: 18rpx;
  padding: 20rpx;
  border-radius: 20rpx;
  background: #faf7f4;
  border: 2rpx solid #f0e6de;
}

.group-top {
  display: flex;
  gap: 12rpx;
}

.group-name {
  flex: 1;
  background: #fff;
}

.group-remove {
  flex-shrink: 0;
  width: 84rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 21rpx;
  color: $danger;
}

.group-opts {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-top: 14rpx;
}

.type-chip {
  height: 52rpx;
  padding: 0 22rpx;
  border-radius: 999rpx;
  background: #fff;
  border: 2rpx solid #e6d9cf;
  display: flex;
  align-items: center;
  font-size: 21rpx;
  color: $text-2;
  font-weight: 600;
}

.type-chip.active {
  background: $brand-soft;
  border-color: $brand;
  color: $brand;
}

.required-toggle {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4rpx;
  font-size: 21rpx;
  color: $text-2;
}

.max-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-top: 12rpx;
  font-size: 21rpx;
  color: $text-2;
}

.max-input {
  width: 100rpx;
  height: 60rpx;
  background: #fff;
  text-align: center;
  font-size: 22rpx;
}

.option-list {
  margin-top: 14rpx;
}

.option-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-bottom: 10rpx;
}

.option-name {
  flex: 1;
  background: #fff;
  height: 72rpx;
}

.option-price {
  width: 140rpx;
  background: #fff;
  height: 72rpx;
  text-align: center;
}

.option-remove {
  width: 52rpx;
  height: 52rpx;
  border-radius: 50%;
  background: #f3ece6;
  color: $muted;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  flex-shrink: 0;
}

.add-option {
  margin-top: 6rpx;
  height: 60rpx;
  border-radius: 999rpx;
  border: 2rpx dashed #e0cdbf;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 21rpx;
  color: $brand;
  font-weight: 600;
}

.bottom-actions {
  display: flex;
  gap: 16rpx;
  margin-top: 26rpx;
}

.delete-btn {
  width: 180rpx;
  flex-shrink: 0;
}

.save-btn {
  flex: 1;
}
</style>
