import { defineStore } from 'pinia'
import type { CartItem, Dish, SelectedOption } from '@/types'
import { CART_KEY } from '@/services/db'

interface PersistedCart {
  tableNo: string
  sessionId: string
  items: CartItem[]
  note: string
}

function loadCart(): PersistedCart {
  const empty: PersistedCart = { tableNo: '', sessionId: '', items: [], note: '' }
  try {
    const raw = uni.getStorageSync(CART_KEY)
    if (!raw) return empty
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!parsed || !Array.isArray(parsed.items)) return empty
    return {
      tableNo: parsed.tableNo || '',
      sessionId: parsed.sessionId || '',
      items: parsed.items,
      note: parsed.note || '',
    }
  } catch (error) {
    console.warn('[cart] 恢复购物车失败', error)
    return empty
  }
}

export const useCartStore = defineStore('cart', {
  state: () => {
    const saved = loadCart()
    return {
      tableNo: saved.tableNo,
      sessionId: saved.sessionId,
      items: saved.items as CartItem[],
      note: saved.note,
    }
  },
  getters: {
    count: (state) => state.items.reduce((sum, item) => sum + item.qty, 0),
    total: (state) =>
      Math.round(
        state.items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0) * 100,
      ) / 100,
    isEmpty: (state) => state.items.length === 0,
  },
  actions: {
    save() {
      const payload: PersistedCart = {
        tableNo: this.tableNo,
        sessionId: this.sessionId,
        items: this.items,
        note: this.note,
      }
      try {
        uni.setStorageSync(CART_KEY, JSON.stringify(payload))
      } catch (error) {
        console.warn('[cart] 保存购物车失败', error)
      }
    },
    bind(tableNo: string, sessionId: string) {
      if (
        this.tableNo &&
        (this.tableNo !== tableNo || this.sessionId !== sessionId)
      ) {
        this.items = []
        this.note = ''
      }
      this.tableNo = tableNo
      this.sessionId = sessionId
      this.save()
    },
    buildKey(dishId: string, options: SelectedOption[], note: string): string {
      const optionKey = options
        .map((option) => option.optionId)
        .sort()
        .join(',')
      return `${dishId}|${optionKey}|${note.trim()}`
    },
    add(
      dish: Dish,
      options: SelectedOption[] = [],
      qty = 1,
      note = '',
    ): CartItem {
      const key = this.buildKey(dish.id, options, note)
      const unitPrice =
        Math.round(
          (dish.price + options.reduce((sum, option) => sum + option.priceDelta, 0)) *
            100,
        ) / 100

      const existing = this.items.find((item) => item.key === key)
      if (existing) {
        existing.qty += qty
        this.save()
        return existing
      }

      const item: CartItem = {
        key,
        dishId: dish.id,
        name: dish.name,
        image: dish.image,
        emoji: dish.emoji,
        color: dish.color,
        basePrice: dish.price,
        unitPrice,
        qty,
        options: options.map((option) => ({ ...option })),
        note: note.trim(),
      }
      this.items.push(item)
      this.save()
      return item
    },
    setQty(key: string, qty: number) {
      const item = this.items.find((entry) => entry.key === key)
      if (!item) return
      if (qty <= 0) {
        this.items = this.items.filter((entry) => entry.key !== key)
      } else {
        item.qty = qty
      }
      this.save()
    },
    changeQty(key: string, delta: number) {
      const item = this.items.find((entry) => entry.key === key)
      if (!item) return
      this.setQty(key, item.qty + delta)
    },
    remove(key: string) {
      this.items = this.items.filter((entry) => entry.key !== key)
      this.save()
    },
    clear() {
      this.items = []
      this.note = ''
      this.save()
    },
    setNote(note: string) {
      this.note = note
      this.save()
    },
    addFromOrderItems(
      items: Array<{
        dishId: string
        name: string
        image?: string
        emoji: string
        unitPrice: number
        qty: number
        options: SelectedOption[]
        note: string
      }>,
    ) {
      items.forEach((source, index) => {
        const optionKey = source.options
          .map((option) => option.optionId)
          .sort()
          .join(',')
        const key = `${source.dishId}|${optionKey}|${source.note.trim()}|again${index}`
        const existing = this.items.find(
          (item) =>
            item.dishId === source.dishId &&
            item.unitPrice === source.unitPrice &&
            item.note === source.note.trim() &&
            item.options.map((o) => o.optionId).sort().join(',') === optionKey,
        )
        if (existing) {
          existing.qty += source.qty
          return
        }
        this.items.push({
          key,
          dishId: source.dishId,
          name: source.name,
          image: source.image,
          emoji: source.emoji,
          color: '#FFF3D6',
          basePrice: source.unitPrice,
          unitPrice: source.unitPrice,
          qty: source.qty,
          options: source.options.map((option) => ({ ...option })),
          note: source.note,
        })
      })
      this.save()
    },
  },
})
