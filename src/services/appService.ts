import {
  createMockProvider,
  type PayMethodId,
  type PayOutcome,
  type PayResult,
} from '@/services/payment'
import { USE_API } from '@/services/runtimeConfig'
import { hasStaffToken } from '@/services/auth'
import { refreshDb } from '@/services/db'
import * as mockSession from '@/services/sessionService'
import * as mockOrder from '@/services/orderService'
import * as mockAdmin from '@/services/adminService'
import * as apiSession from '@/services/apiSessionService'
import * as apiOrder from '@/services/apiOrderService'
import * as apiAdmin from '@/services/apiAdminService'
import * as apiData from '@/services/apiData'
import type { SessionView } from '@/services/apiData'
import type {
  CartItem,
  Category,
  Dish,
  Order,
  PayTiming,
  ServiceCall,
  TableInfo,
  TableSession,
  PaymentResult,
  StoreConfig,
} from '@/types'

export {
  findSession,
  findActiveSession,
  sessionOrders,
  sessionActiveOrders,
  calcSessionBill,
  resolvePayTiming,
  sessionStatusText,
} from '@/services/sessionService'
export { findOrder, pendingPayOrders } from '@/services/orderService'
export { createDishId } from '@/services/adminService'
export type { SessionView }

/* ---------------- 加载 ---------------- */

export async function loadPublicData(): Promise<void> {
  if (USE_API) {
    await apiData.loadPublicData()
  } else {
    refreshDb()
  }
}

export async function loadTables(): Promise<void> {
  if (USE_API) {
    await apiData.loadTables()
  } else {
    refreshDb()
  }
}

function mockSessionView(session: TableSession): SessionView {
  const orders = mockSession.sessionOrders(session.id)
  const bill = mockSession.calcSessionBill(session.id)
  return { session, orders, bill }
}

export async function loadSessionDetail(
  sessionId: string,
): Promise<SessionView> {
  if (USE_API) return apiData.loadSessionDetail(sessionId)
  refreshDb()
  const session = mockSession.findSession(sessionId)
  if (!session) throw new Error('桌台会话不存在')
  return mockSessionView(session)
}

export async function loadActiveSession(
  tableNo: string,
): Promise<SessionView | undefined> {
  if (USE_API) return apiData.loadActiveSession(tableNo)
  refreshDb()
  const session = mockSession.findActiveSession(tableNo)
  return session ? mockSessionView(session) : undefined
}

export async function loadCustomerOrders(): Promise<void> {
  if (USE_API) {
    await apiData.loadCustomerOrders()
  } else {
    refreshDb()
  }
}

export async function loadOrderDetail(orderId: string): Promise<Order> {
  if (USE_API) return apiData.loadOrderDetail(orderId)
  refreshDb()
  const order = mockOrder.findOrder(orderId)
  if (!order) throw new Error('订单不存在')
  return order
}

export async function loadAdminOverview(): Promise<void> {
  if (USE_API) {
    if (!hasStaffToken()) return
    await apiData.loadAdminOverview()
  } else {
    refreshDb()
  }
}

export async function loadAdminData(): Promise<void> {
  if (USE_API) {
    if (!hasStaffToken()) return
    await apiData.loadAdminData()
  } else {
    refreshDb()
  }
}

export async function loadAdminOrders(status = 'all'): Promise<void> {
  if (USE_API) {
    if (!hasStaffToken()) return
    await apiData.loadAdminOrders(status)
  } else {
    refreshDb()
  }
}

export async function loadAdminCalls(status = 'all'): Promise<void> {
  if (USE_API) {
    if (!hasStaffToken()) return
    await apiData.loadAdminCalls(status)
  } else {
    refreshDb()
  }
}

export async function loadAdminMenu(): Promise<void> {
  if (USE_API) {
    if (!hasStaffToken()) return
    await apiData.loadAdminMenu()
  } else {
    refreshDb()
  }
}

export async function loadAdminSettings(): Promise<void> {
  if (USE_API) {
    if (!hasStaffToken()) return
    await apiData.loadAdminSettings()
  } else {
    refreshDb()
  }
}

/* ---------------- 会话 ---------------- */

export async function ensureSession(
  tableNo: string,
  payTiming?: PayTiming,
): Promise<TableSession> {
  if (USE_API) return apiSession.ensureSession(tableNo, payTiming)
  return mockSession.ensureSession(tableNo, payTiming)
}

export async function addServiceCall(
  sessionId: string,
  type: 'service' | 'checkout',
  note = '',
): Promise<ServiceCall> {
  if (USE_API) return apiSession.addServiceCall(sessionId, type, note)
  return mockSession.addServiceCall(sessionId, type, note)
}

export async function requestCheckout(
  sessionId: string,
  note = '顾客请求结账',
): Promise<ServiceCall> {
  if (USE_API) return apiSession.requestCheckout(sessionId, note)
  return mockSession.requestCheckout(sessionId, note)
}

export async function markServiceCallDone(callId: string): Promise<void> {
  if (USE_API) {
    await apiData.markServiceCallDone(callId)
  } else {
    mockSession.markCallDone(callId)
  }
}

export async function settleSession(
  sessionId: string,
  method = 'cash',
): Promise<void> {
  if (USE_API) {
    await apiSession.settleSessionCash(sessionId)
  } else {
    mockSession.settleSession(sessionId, method as any)
  }
}

export async function closeSession(sessionId: string): Promise<void> {
  if (USE_API) {
    await apiSession.closeSession(sessionId)
  } else {
    mockSession.closeSession(sessionId)
  }
}

export async function paySession(
  sessionId: string,
  method = 'wechat',
  outcome: PayOutcome = 'success',
): Promise<PaymentResult> {
  if (USE_API) return apiSession.paySession(sessionId, method, outcome)

  const bill = mockSession.calcSessionBill(sessionId)
  const provider = createMockProvider(method as PayMethodId, outcome)
  let result: PayResult
  if (method === 'alipay') {
    result = { success: false, message: '支付宝暂未开放' }
  } else {
    result = await provider.pay({
      amount: bill.unpaid,
      sessionId,
      method: method as PayMethodId,
    })
  }
  if (result.success) {
    mockSession.settleSession(sessionId, method as any)
  }
  return result
}

/* ---------------- 订单 ---------------- */

export interface CreateOrderInput {
  sessionId: string
  items: CartItem[]
  note: string
  payTiming: PayTiming
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  if (USE_API) return apiOrder.createOrder(input)
  return mockOrder.createOrder(input)
}

export async function payOrder(
  orderId: string,
  method = 'wechat',
  outcome: PayOutcome = 'success',
): Promise<PaymentResult> {
  if (USE_API) return apiOrder.payOrder(orderId, method, outcome)

  const order = mockOrder.findOrder(orderId)
  if (!order) throw new Error('订单不存在')
  if (order.payStatus === 'paid') {
    return { success: true, message: '订单已支付' }
  }
  const provider = createMockProvider(method as PayMethodId, outcome)
  let result: PayResult
  if (method === 'alipay') {
    result = { success: false, message: '支付宝暂未开放' }
  } else {
    result = await provider.pay({
      amount: order.itemTotal,
      orderId,
      method: method as PayMethodId,
    })
  }
  if (result.success) {
    mockOrder.payOrder(orderId, method as any)
  }
  return result
}

export async function cancelOrderByCustomer(orderId: string): Promise<Order> {
  if (USE_API) return apiOrder.cancelOrderByCustomer(orderId)
  mockOrder.cancelOrderByCustomer(orderId)
  return mockOrder.findOrder(orderId)!
}

export async function acceptOrder(orderId: string): Promise<Order> {
  if (USE_API) return apiOrder.acceptOrder(orderId)
  mockOrder.acceptOrder(orderId)
  return mockOrder.findOrder(orderId)!
}

export async function serveOrder(orderId: string): Promise<Order> {
  if (USE_API) return apiOrder.serveOrder(orderId)
  mockOrder.serveOrder(orderId)
  return mockOrder.findOrder(orderId)!
}

export async function rejectOrder(
  orderId: string,
  reason = '商家拒单',
): Promise<Order> {
  if (USE_API) return apiOrder.rejectOrder(orderId, reason)
  mockOrder.rejectOrder(orderId, reason)
  return mockOrder.findOrder(orderId)!
}

/* ---------------- 菜品 / 分类 / 桌台 / 设置 ---------------- */

export async function createDish(dish: Dish): Promise<Dish> {
  if (USE_API) return apiAdmin.createDish(dish)
  mockAdmin.saveDish(dish)
  return dish
}

export async function updateDish(dish: Dish): Promise<Dish> {
  if (USE_API) return apiAdmin.updateDish(dish)
  mockAdmin.saveDish(dish)
  return dish
}

export async function deleteDish(id: string): Promise<void> {
  if (USE_API) {
    await apiAdmin.deleteDish(id)
  } else {
    mockAdmin.deleteDish(id)
  }
}

export async function toggleDishOnline(id: string): Promise<void> {
  if (USE_API) {
    await apiAdmin.toggleDishOnline(id)
  } else {
    mockAdmin.toggleDishOnline(id)
  }
}

export async function toggleDishSoldOut(id: string): Promise<void> {
  if (USE_API) {
    await apiAdmin.toggleDishSoldOut(id)
  } else {
    mockAdmin.toggleDishSoldOut(id)
  }
}

export async function addCategory(name: string, icon = '🍽️'): Promise<Category> {
  if (USE_API) return apiAdmin.addCategory(name, icon)
  return mockAdmin.addCategory(name, icon)
}

export async function saveCategory(category: Category): Promise<void> {
  if (USE_API) {
    await apiAdmin.saveCategory(category)
  } else {
    mockAdmin.saveCategory(category)
  }
}

export async function removeCategory(id: string): Promise<void> {
  if (USE_API) {
    await apiAdmin.removeCategory(id)
  } else {
    mockAdmin.removeCategory(id)
  }
}

export async function moveCategory(
  id: string,
  direction: -1 | 1,
): Promise<void> {
  if (USE_API) {
    await apiAdmin.moveCategory(id, direction)
  } else {
    mockAdmin.moveCategory(id, direction)
  }
}

export async function addTable(table: TableInfo): Promise<void> {
  if (USE_API) {
    await apiAdmin.addTable(table)
  } else {
    mockAdmin.addTable(table)
  }
}

export async function updateTable(
  originalNo: string,
  table: TableInfo,
): Promise<void> {
  if (USE_API) {
    await apiAdmin.updateTable(originalNo, table)
  } else {
    mockAdmin.updateTable(originalNo, table)
  }
}

export async function removeTable(no: string): Promise<void> {
  if (USE_API) {
    await apiAdmin.removeTable(no)
  } else {
    mockAdmin.removeTable(no)
  }
}

export async function updateConfig(config: StoreConfig): Promise<void> {
  if (USE_API) {
    await apiAdmin.updateConfig(config)
  } else {
    mockAdmin.updateConfig(config)
  }
}
