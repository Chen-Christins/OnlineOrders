import { apiRequest, isApiError } from '@/services/api'
import {
  toCategory,
  toDashboard,
  toDish,
  toOrder,
  toServiceCall,
  toSession,
  toStoreConfig,
  toTable,
  type ApiAdminTable,
  type ApiCategory,
  type ApiDashboard,
  type ApiDish,
  type ApiOrder,
  type ApiServiceCall,
  type ApiSessionDetail,
  type ApiStoreConfig,
  type ApiTable,
} from '@/services/apiAdapters'
import { db } from '@/services/db'
import { ensureCustomerSession } from '@/services/customerAuth'
import type { Order, TableSession } from '@/types'

function upsertSession(session: TableSession): void {
  const index = db.sessions.findIndex((item) => item.id === session.id)
  if (index >= 0) {
    db.sessions[index] = session
  } else {
    db.sessions.push(session)
  }
}

function upsertOrder(order: Order): void {
  const index = db.orders.findIndex((item) => item.id === order.id)
  if (index >= 0) {
    db.orders[index] = order
  } else {
    db.orders.push(order)
  }
}

export interface SessionView {
  session: TableSession
  orders: Order[]
  bill: { total: number; paid: number; unpaid: number }
}

export function applySessionDetail(detail: ApiSessionDetail): SessionView {
  const orders = (detail.orders || []).map(toOrder)
  const session = toSession(detail.session, orders.map((order) => order.id))
  upsertSession(session)
  db.orders = db.orders
    .filter((order) => order.sessionId !== session.id)
    .concat(orders)
  return {
    session,
    orders,
    bill: {
      total: detail.bill.totalCents / 100,
      paid: detail.bill.paidCents / 100,
      unpaid: detail.bill.unpaidCents / 100,
    },
  }
}

export async function loadPublicData(): Promise<void> {
  await ensureCustomerSession()
  const [menu, tables] = await Promise.all([
    apiRequest<{
      store: ApiStoreConfig
      categories: ApiCategory[]
      dishes: ApiDish[]
    }>('/menu'),
    apiRequest<ApiTable[]>('/tables'),
  ])
  Object.assign(db.config, toStoreConfig(menu.store))
  db.categories = menu.categories.map(toCategory)
  db.dishes = menu.dishes.map(toDish)
  db.tables = tables.map(toTable)
}

export async function loadTables(): Promise<void> {
  const tables = await apiRequest<ApiTable[]>('/tables')
  db.tables = tables.map(toTable)
}

export async function loadActiveSession(
  tableNo: string,
): Promise<SessionView | undefined> {
  try {
    const detail = await apiRequest<ApiSessionDetail>(
      `/sessions/active?tableNo=${encodeURIComponent(tableNo)}`,
    )
    return applySessionDetail(detail)
  } catch (error) {
    if (isApiError(error) && error.status === 404) return undefined
    throw error
  }
}

export async function loadSessionDetail(sessionId: string): Promise<SessionView> {
  await ensureCustomerSession()
  const detail = await apiRequest<ApiSessionDetail>(
    `/sessions/${encodeURIComponent(sessionId)}`,
  )
  return applySessionDetail(detail)
}

export async function loadCustomerOrders(): Promise<void> {
  await ensureCustomerSession()
  const orders = await apiRequest<ApiOrder[]>('/me/orders')
  db.customerOrders = orders.map(toOrder)
}

export async function loadOrderDetail(orderId: string): Promise<Order> {
  await ensureCustomerSession()
  const order = toOrder(
    await apiRequest<ApiOrder>(`/orders/${encodeURIComponent(orderId)}`),
  )
  upsertOrder(order)
  try {
    await loadSessionDetail(order.sessionId)
  } catch (error) {
    console.warn('[api] 加载订单会话失败', error)
  }
  return order
}

export async function loadAdminOverview(): Promise<void> {
  const [dashboard, tables, orders, calls] = await Promise.all([
    apiRequest<ApiDashboard>('/admin/dashboard'),
    apiRequest<ApiAdminTable[]>('/admin/tables'),
    apiRequest<ApiOrder[]>('/admin/orders?status=all'),
    apiRequest<ApiServiceCall[]>('/admin/service-calls?status=all'),
  ])
  db.dashboard = toDashboard(dashboard)
  db.orders = orders.map(toOrder)
  db.tables = tables.map((table) => ({
    no: table.no,
    seats: table.seats,
    zone: table.zone,
  }))
  db.sessions = tables
    .filter((table) => table.session)
    .map((table) =>
      toSession(
        table.session!,
        db.orders
          .filter((order) => order.sessionId === table.session!.id)
          .map((order) => order.id),
      ),
    )
  db.serviceCalls = calls.map(toServiceCall)
}

export async function loadAdminData(): Promise<void> {
  const [dashboard, tables, orders, calls, dishes, categories, settings] =
    await Promise.all([
      apiRequest<ApiDashboard>('/admin/dashboard'),
      apiRequest<ApiAdminTable[]>('/admin/tables'),
      apiRequest<ApiOrder[]>('/admin/orders?status=all'),
      apiRequest<ApiServiceCall[]>('/admin/service-calls?status=all'),
      apiRequest<ApiDish[]>('/admin/dishes'),
      apiRequest<ApiCategory[]>('/admin/categories'),
      apiRequest<ApiStoreConfig>('/admin/settings'),
    ])

  db.dashboard = toDashboard(dashboard)
  db.orders = orders.map(toOrder)
  db.tables = tables.map((table) => ({
    no: table.no,
    seats: table.seats,
    zone: table.zone,
  }))
  db.sessions = tables
    .filter((table) => table.session)
    .map((table) =>
      toSession(
        table.session!,
        db.orders
          .filter((order) => order.sessionId === table.session!.id)
          .map((order) => order.id),
      ),
    )
  db.serviceCalls = calls.map(toServiceCall)
  db.dishes = dishes.map(toDish)
  db.categories = categories.map(toCategory)
  Object.assign(db.config, toStoreConfig(settings))
}

export async function loadAdminOrders(status = 'all'): Promise<void> {
  const orders = await apiRequest<ApiOrder[]>(
    `/admin/orders?status=${encodeURIComponent(status)}`,
  )
  db.orders = orders.map(toOrder)
}

export async function loadAdminCalls(status = 'all'): Promise<void> {
  const calls = await apiRequest<ApiServiceCall[]>(
    `/admin/service-calls?status=${encodeURIComponent(status)}`,
  )
  db.serviceCalls = calls.map(toServiceCall)
}

export async function loadAdminMenu(): Promise<void> {
  const [dishes, categories] = await Promise.all([
    apiRequest<ApiDish[]>('/admin/dishes'),
    apiRequest<ApiCategory[]>('/admin/categories'),
  ])
  db.dishes = dishes.map(toDish)
  db.categories = categories.map(toCategory)
}

export async function loadAdminSettings(): Promise<void> {
  const [settings, tables] = await Promise.all([
    apiRequest<ApiStoreConfig>('/admin/settings'),
    apiRequest<ApiAdminTable[]>('/admin/tables'),
  ])
  Object.assign(db.config, toStoreConfig(settings))
  db.tables = tables.map((table) => ({
    no: table.no,
    seats: table.seats,
    zone: table.zone,
  }))
  db.sessions = tables
    .filter((table) => table.session)
    .map((table) =>
      toSession(
        table.session!,
        db.orders
          .filter((order) => order.sessionId === table.session!.id)
          .map((order) => order.id),
      ),
    )
}

export async function markServiceCallDone(callId: string): Promise<void> {
  await apiRequest(`/admin/service-calls/${encodeURIComponent(callId)}/done`, {
    method: 'POST',
  })
  await loadAdminCalls('all')
}
