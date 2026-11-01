import type {
  CartItem,
  Order,
  OrderItem,
  PayMethod,
  PayTiming,
} from '@/types'
import { db, mutate } from '@/services/db'
import { findSession, sessionActiveOrders, sessionOrders } from '@/services/sessionService'
import { makeId, makeOrderNo } from '@/utils/id'

export function findOrder(orderId: string): Order | undefined {
  return db.orders.find((order) => order.id === orderId)
}

export interface CreateOrderInput {
  sessionId: string
  items: CartItem[]
  note: string
  payTiming: PayTiming
  payMethod?: PayMethod
}

export function createOrder(input: CreateOrderInput): Order {
  const session = findSession(input.sessionId)
  if (!session) throw new Error('桌台会话不存在，请重新扫码')
  if (session.status === 'closed') throw new Error('本桌已清台，请重新开台')
  if (!input.items.length) throw new Error('购物车是空的')

  const existing = sessionOrders(session.id)
  const payTiming = existing.length > 0 ? session.payTiming : input.payTiming
  const round = existing.length + 1

  const orderItems: OrderItem[] = input.items.map((item) => ({
    dishId: item.dishId,
    name: item.name,
    image: item.image,
    emoji: item.emoji,
    unitPrice: item.unitPrice,
    qty: item.qty,
    options: item.options.map((option) => ({ ...option })),
    note: item.note,
    amount: Math.round(item.unitPrice * item.qty * 100) / 100,
  }))

  const itemTotal =
    Math.round(
      orderItems.reduce((sum, item) => sum + item.amount, 0) * 100,
    ) / 100

  const order: Order = {
    id: makeId('o'),
    orderNo: '',
    sessionId: session.id,
    tableNo: session.tableNo,
    round,
    items: orderItems,
    itemTotal,
    note: input.note,
    status: payTiming === 'prepay' ? 'pending_pay' : 'pending_accept',
    payStatus: 'unpaid',
    payTiming,
    payMethod: 'none',
    createdAt: Date.now(),
  }

  mutate(() => {
    db.seq += 1
    order.orderNo = makeOrderNo(session.tableNo, db.seq)
    db.orders.unshift(order)
    session.orderIds.push(order.id)
    session.payTiming = payTiming
    session.status = 'dining'
  })

  return order
}

export function payOrder(orderId: string, method: PayMethod = 'wechat'): void {
  const order = findOrder(orderId)
  if (!order) throw new Error('订单不存在')
  if (order.status === 'cancelled') throw new Error('订单已取消，无法支付')
  if (order.payStatus === 'paid') return

  mutate(() => {
    order.payStatus = 'paid'
    order.payMethod = method
    order.paidAt = Date.now()
    if (order.status === 'pending_pay') {
      order.status = 'pending_accept'
    }
  })
}

export function acceptOrder(orderId: string): void {
  const order = findOrder(orderId)
  if (!order) throw new Error('订单不存在')
  if (order.status !== 'pending_accept') throw new Error('当前状态不可接单')

  mutate(() => {
    order.status = 'cooking'
    order.cookingAt = Date.now()
  })
}

export function serveOrder(orderId: string): void {
  const order = findOrder(orderId)
  if (!order) throw new Error('订单不存在')
  if (order.status !== 'cooking') throw new Error('当前状态不可上菜')

  mutate(() => {
    order.status = 'served'
    order.servedAt = Date.now()
  })
}

export function rejectOrder(orderId: string, reason = '商家已拒单'): void {
  const order = findOrder(orderId)
  if (!order) throw new Error('订单不存在')
  if (order.status === 'cancelled') return
  if (order.status === 'served') throw new Error('已上菜的订单不能拒单')

  mutate(() => {
    order.status = 'cancelled'
    order.cancelReason = reason
    order.cancelledAt = Date.now()
    if (order.payStatus === 'paid') order.payStatus = 'refunded'
    syncSessionAfterCancel(order.sessionId)
  })
}

export function cancelOrderByCustomer(orderId: string): void {
  const order = findOrder(orderId)
  if (!order) throw new Error('订单不存在')
  if (order.status !== 'pending_pay' && order.status !== 'pending_accept') {
    throw new Error('商家已开始制作，请联系服务员取消')
  }

  mutate(() => {
    order.status = 'cancelled'
    order.cancelReason = '顾客取消'
    order.cancelledAt = Date.now()
    if (order.payStatus === 'paid') order.payStatus = 'refunded'
    syncSessionAfterCancel(order.sessionId)
  })
}

function syncSessionAfterCancel(sessionId: string): void {
  const session = findSession(sessionId)
  if (!session) return
  const active = sessionActiveOrders(sessionId)
  session.status = active.length ? 'dining' : 'ordering'
}

export function pendingPayOrders(sessionId: string): Order[] {
  return sessionOrders(sessionId).filter(
    (order) => order.status !== 'cancelled' && order.payStatus === 'unpaid',
  )
}
