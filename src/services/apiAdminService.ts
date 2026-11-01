import { apiRequest } from '@/services/api'
import {
  toCategory,
  toDish,
  type ApiCategory,
  type ApiDish,
} from '@/services/apiAdapters'
import { loadAdminMenu, loadAdminSettings } from '@/services/apiData'
import { db } from '@/services/db'
import type { Category, Dish, StoreConfig, TableInfo } from '@/types'

function toDishBody(dish: Dish) {
  return {
    id: dish.id,
    categoryId: dish.categoryId,
    name: dish.name,
    description: dish.description,
    priceCents: Math.round(dish.price * 100),
    imageUrl: dish.image || '',
    emoji: dish.emoji,
    color: dish.color,
    tags: dish.tags,
    specGroups: dish.specGroups.map((group) => ({
      id: group.id,
      name: group.name,
      type: group.type,
      required: group.required,
      max: group.max,
      options: group.options.map((option) => ({
        id: option.id,
        name: option.name,
        priceDeltaCents: Math.round(option.priceDelta * 100),
      })),
    })),
    status: dish.status,
    soldOut: dish.soldOut,
    sort: dish.sort,
  }
}

export async function createDish(dish: Dish): Promise<Dish> {
  const created = toDish(
    await apiRequest<ApiDish>('/admin/dishes', {
      method: 'POST',
      body: toDishBody(dish),
    }),
  )
  await loadAdminMenu()
  return created
}

export async function updateDish(dish: Dish): Promise<Dish> {
  const updated = toDish(
    await apiRequest<ApiDish>(
      `/admin/dishes/${encodeURIComponent(dish.id)}`,
      { method: 'PUT', body: toDishBody(dish) },
    ),
  )
  await loadAdminMenu()
  return updated
}

export async function deleteDish(id: string): Promise<void> {
  await apiRequest(`/admin/dishes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
  await loadAdminMenu()
}

export async function toggleDishOnline(id: string): Promise<void> {
  await apiRequest(`/admin/dishes/${encodeURIComponent(id)}/toggle-online`, {
    method: 'POST',
  })
  await loadAdminMenu()
}

export async function toggleDishSoldOut(id: string): Promise<void> {
  await apiRequest(`/admin/dishes/${encodeURIComponent(id)}/toggle-soldout`, {
    method: 'POST',
  })
  await loadAdminMenu()
}

export async function addCategory(
  name: string,
  icon = '🍽️',
): Promise<Category> {
  const category = toCategory(
    await apiRequest<ApiCategory>('/admin/categories', {
      method: 'POST',
      body: { name, icon },
    }),
  )
  await loadAdminMenu()
  return category
}

export async function saveCategory(category: Category): Promise<void> {
  await apiRequest(`/admin/categories/${encodeURIComponent(category.id)}`, {
    method: 'PUT',
    body: {
      name: category.name,
      icon: category.icon,
      sort: category.sort,
    },
  })
  await loadAdminMenu()
}

export async function removeCategory(id: string): Promise<void> {
  await apiRequest(`/admin/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
  await loadAdminMenu()
}

export async function moveCategory(
  id: string,
  direction: -1 | 1,
): Promise<void> {
  const sorted = db.categories.slice().sort((a, b) => a.sort - b.sort)
  const index = sorted.findIndex((category) => category.id === id)
  const targetIndex = index + direction
  if (index < 0 || targetIndex < 0 || targetIndex >= sorted.length) return

  const current = sorted[index]
  const target = sorted[targetIndex]
  const currentSort = current.sort
  const targetSort = target.sort
  await Promise.all([
    saveCategory({ ...current, sort: targetSort }),
    saveCategory({ ...target, sort: currentSort }),
  ])
  await loadAdminMenu()
}

export async function addTable(table: TableInfo): Promise<void> {
  await apiRequest('/admin/tables', {
    method: 'POST',
    body: { no: table.no, seats: table.seats, zone: table.zone },
  })
  await loadAdminSettings()
}

export async function updateTable(
  originalNo: string,
  table: TableInfo,
): Promise<void> {
  await apiRequest(`/admin/tables/${encodeURIComponent(originalNo)}`, {
    method: 'PUT',
    body: { no: table.no, seats: table.seats, zone: table.zone },
  })
  await loadAdminSettings()
}

export async function removeTable(no: string): Promise<void> {
  await apiRequest(`/admin/tables/${encodeURIComponent(no)}`, {
    method: 'DELETE',
  })
  await loadAdminSettings()
}

export async function updateConfig(config: StoreConfig): Promise<void> {
  await apiRequest('/admin/settings', {
    method: 'PUT',
    body: config,
  })
  Object.assign(db.config, config)
}
