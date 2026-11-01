import { apiRequest } from '@/services/api'
import { toOrder, type ApiOrder } from '@/services/apiAdapters'
import { loadSessionDetail } from '@/services/apiData'
import { db } from '@/services/db'
import { ensureCustomerSession } from '@/services/customerAuth'
import type { CartItem, Order, PaymentResult } from '@/types'

export interface CreateOrderInput {
  sessionId: string
  items: CartItem[]
  note: string
  payTiming: string
}

function applyOrder(order: Order): Order {
  const index = db.orders.findIndex((item) => item.id === order.id)
  if (index >= 0) {
    db.orders[index] = order
  } else {
    db.orders.push(order)
  }
  return order
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  await ensureCustomerSession()
  const order = toOrder(
    await apiRequest<ApiOrder>(
      `/sessions/${encodeURIComponent(input.sessionId)}/orders`,
      {
        method: 'POST',
        body: {
          items: input.items.map((item) => ({
            dishId: item.dishId,
            qty: item.qty,
            optionIds: item.options.map((option) => option.optionId),
            note: item.note,
          })),
          note: input.note,
          payTiming: input.payTiming,
        },
      },
    ),
  )
  applyOrder(order)
  if (db.customerOrders) {
    db.customerOrders.unshift(order)
  } else {
    db.customerOrders = [order]
  }
  await loadSessionDetail(input.sessionId)
  return order
}

export async function payOrder(
  orderId: string,
  method = 'wechat',
  outcome = 'success',
): Promise<PaymentResult> {
  const result = await apiRequest<{
    order: ApiOrder
    payment: PaymentResult
  }>(`/orders/${encodeURIComponent(orderId)}/pay`, {
    method: 'POST',
    body: { method, outcome },
  })
  applyOrder(toOrder(result.order))
  return result.payment
}

export async function cancelOrderByCustomer(orderId: string): Promise<Order> {
  const order = toOrder(
    await apiRequest<ApiOrder>(`/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
    }),
  )
  applyOrder(order)
  return order
}

export async function acceptOrder(orderId: string): Promise<Order> {
  const order = toOrder(
    await apiRequest<ApiOrder>(
      `/admin/orders/${encodeURIComponent(orderId)}/accept`,
      { method: 'POST' },
    ),
  )
  return applyOrder(order)
}

export async function serveOrder(orderId: string): Promise<Order> {
  const order = toOrder(
    await apiRequest<ApiOrder>(
      `/admin/orders/${encodeURIComponent(orderId)}/serve`,
      { method: 'POST' },
    ),
  )
  return applyOrder(order)
}

export async function rejectOrder(
  orderId: string,
  reason = '商家拒单',
): Promise<Order> {
  const order = toOrder(
    await apiRequest<ApiOrder>(
      `/admin/orders/${encodeURIComponent(orderId)}/reject`,
      { method: 'POST', body: { reason } },
    ),
  )
  return applyOrder(order)
}
