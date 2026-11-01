import type { Category, Dish, StoreConfig, TableInfo } from '@/types'
import { db, mutate } from '@/services/db'
import { makeId } from '@/utils/id'

export function updateConfig(patch: Partial<StoreConfig>): void {
  mutate(() => {
    Object.assign(db.config, patch)
  })
}

export function addTable(table: TableInfo): void {
  const normalized = table.no.trim().toUpperCase()
  if (!normalized) throw new Error('桌号不能为空')
  if (db.tables.some((item) => item.no === normalized)) {
    throw new Error('桌号已存在')
  }
  mutate(() => {
    db.tables.push({
      no: normalized,
      seats: Number(table.seats) || 4,
      zone: table.zone || '大厅',
    })
  })
}

export interface UpdateTableInput {
  no: string
  seats: number
  zone: string
}

export function updateTable(originalNo: string, patch: UpdateTableInput): void {
  const table = db.tables.find((item) => item.no === originalNo)
  if (!table) throw new Error('桌台不存在')

  const nextNo = patch.no.trim().toUpperCase()
  if (!nextNo) throw new Error('桌号不能为空')

  if (nextNo !== originalNo) {
    const busy = db.sessions.some(
      (session) =>
        session.tableNo === originalNo && session.status !== 'closed',
    )
    if (busy) throw new Error('该桌台正在使用，请先清台再修改桌号')
    if (db.tables.some((item) => item.no === nextNo)) {
      throw new Error('桌号已存在')
    }
  }

  mutate(() => {
    table.no = nextNo
    table.seats = Number(patch.seats) || 4
    table.zone = patch.zone.trim() || '大厅'
  })
}

export function removeTable(no: string): void {
  const active = db.sessions.some(
    (session) => session.tableNo === no && session.status !== 'closed',
  )
  if (active) throw new Error('该桌台还有进行中的用餐，不能删除')
  mutate(() => {
    db.tables = db.tables.filter((table) => table.no !== no)
  })
}

export function saveDish(dish: Dish): void {
  mutate(() => {
    const index = db.dishes.findIndex((item) => item.id === dish.id)
    if (index >= 0) {
      db.dishes[index] = dish
    } else {
      db.dishes.push(dish)
    }
  })
}

export function deleteDish(id: string): void {
  mutate(() => {
    db.dishes = db.dishes.filter((dish) => dish.id !== id)
  })
}

export function toggleDishOnline(id: string): void {
  mutate(() => {
    const dish = db.dishes.find((item) => item.id === id)
    if (dish) dish.status = dish.status === 'on' ? 'off' : 'on'
  })
}

export function toggleDishSoldOut(id: string): void {
  mutate(() => {
    const dish = db.dishes.find((item) => item.id === id)
    if (dish) dish.soldOut = !dish.soldOut
  })
}

export function saveCategory(category: Category): void {
  mutate(() => {
    const existing = db.categories.find((item) => item.id === category.id)
    if (existing) {
      existing.name = category.name
      existing.icon = category.icon
      existing.sort = category.sort
    } else {
      db.categories.push(category)
    }
  })
}

export function addCategory(name: string, icon = '🍽️'): Category {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('分类名称不能为空')
  const sort =
    db.categories.reduce((max, item) => Math.max(max, item.sort), 0) + 1
  const category: Category = {
    id: makeId('c'),
    name: trimmed,
    icon: icon || '🍽️',
    sort,
  }
  mutate(() => {
    db.categories.push(category)
  })
  return category
}

export function moveCategory(id: string, direction: -1 | 1): void {
  const sorted = db.categories.slice().sort((a, b) => a.sort - b.sort)
  const index = sorted.findIndex((category) => category.id === id)
  const targetIndex = index + direction
  if (index < 0 || targetIndex < 0 || targetIndex >= sorted.length) return

  mutate(() => {
    const current = db.categories.find((category) => category.id === sorted[index].id)
    const target = db.categories.find((category) => category.id === sorted[targetIndex].id)
    if (!current || !target) return
    const temp = current.sort
    current.sort = target.sort
    target.sort = temp
  })
}

export function removeCategory(id: string): void {
  const used = db.dishes.some((dish) => dish.categoryId === id)
  if (used) throw new Error('该分类下还有菜品，不能删除')
  mutate(() => {
    db.categories = db.categories.filter((category) => category.id !== id)
  })
}

export function createDishId(): string {
  return makeId('d')
}
