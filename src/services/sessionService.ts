import type {
  Order,
  PayMethod,
  PayTiming,
  ServiceCall,
  TableSession,
} from '@/types'
import { db, mutate, persist } from '@/services/db'
import { makeId } from '@/utils/id'

export function findActiveSession(tableNo: string): TableSession | undefined {
  return db.sessions.find((s) => s.tableNo === tableNo && s.status !== 'closed')
}

export function findSession(sessionId: string): TableSession | undefined {
  return db.sessions.find((s) => s.id === sessionId)
}

export function sessionOrders(sessionId: string): Order[] {
  return db.orders
    .filter((o) => o.sessionId === sessionId)
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt)
}

export function sessionActiveOrders(sessionId: string): Order[] {
  return sessionOrders(sessionId).filter((o) => o.status !== 'cancelled')
}

export interface SessionBill {
  total: number
  paid: number
  unpaid: number
}

export function calcSessionBill(sessionId: string): SessionBill {
  const orders = sessionActiveOrders(sessionId)
  const total = orders.reduce((sum, order) => sum + order.itemTotal, 0)
  const paid = orders
    .filter((order) => order.payStatus === 'paid')
    .reduce((sum, order) => sum + order.itemTotal, 0)
  return {
    total: Math.round(total * 100) / 100,
    paid: Math.round(paid * 100) / 100,
    unpaid: Math.round((total - paid) * 100) / 100,
  }
}

export function resolvePayTiming(preferred?: PayTiming): PayTiming {
  const setting = db.config.payTiming
  if (setting === 'both') return preferred ?? 'postpay'
  return setting
}

export function ensureSession(tableNo: string, preferred?: PayTiming): TableSession {
  const normalized = tableNo.trim().toUpperCase()
  if (!normalized) throw new Error('缺少桌号')

  const existing = findActiveSession(normalized)
  if (existing) {
    if (preferred && existing.orderIds.length === 0) {
      existing.payTiming = resolvePayTiming(preferred)
      persist()
    }
    return existing
  }

  const session: TableSession = {
    id: makeId('s'),
    tableNo: normalized,
    status: 'ordering',
    payTiming: resolvePayTiming(preferred),
    orderIds: [],
    openedAt: Date.now(),
  }

  mutate(() => {
    db.sessions.unshift(session)
  })
  return session
}

export function addServiceCall(
  sessionId: string,
  type: 'service' | 'checkout',
  note = '',
): ServiceCall {
  const session = findSession(sessionId)
  if (!session) throw new Error('桌台会话不存在')
  if (session.status === 'closed') throw new Error('本桌已清台')

  const existing = db.serviceCalls.find(
    (call) =>
      call.sessionId === sessionId &&
      call.type === type &&
      call.status === 'pending',
  )
  if (existing) return existing

  const call: ServiceCall = {
    id: makeId('call'),
    tableNo: session.tableNo,
    sessionId,
    type,
    note,
    status: 'pending',
    createdAt: Date.now(),
  }

  mutate(() => {
    db.serviceCalls.unshift(call)
    if (type === 'checkout' && session.status === 'dining') {
      session.status = 'settling'
    }
  })
  return call
}

export function requestCheckout(sessionId: string, note = '顾客请求结账'): ServiceCall {
  return addServiceCall(sessionId, 'checkout', note)
}

export function markCallDone(callId: string): void {
  mutate(() => {
    const call = db.serviceCalls.find((c) => c.id === callId)
    if (!call) return
    call.status = 'done'
    call.doneAt = Date.now()
  })
}

export function settleSession(sessionId: string, method: PayMethod = 'wechat'): void {
  const session = findSession(sessionId)
  if (!session) throw new Error('桌台会话不存在')
  if (session.status === 'closed') throw new Error('本桌已清台')

  mutate(() => {
    const now = Date.now()
    sessionOrders(sessionId).forEach((order) => {
      if (order.status === 'cancelled') return
      order.payStatus = 'paid'
      order.payMethod = method
      if (!order.paidAt) order.paidAt = now
    })
    session.status = 'settling'
    session.settledAt = now
    session.payMethod = method
    db.serviceCalls
      .filter((call) => call.sessionId === sessionId && call.status === 'pending')
      .forEach((call) => {
        call.status = 'done'
        call.doneAt = now
      })
  })
}

export function closeSession(sessionId: string): void {
  const session = findSession(sessionId)
  if (!session) throw new Error('桌台会话不存在')
  const bill = calcSessionBill(sessionId)
  if (bill.unpaid > 0.001) {
    throw new Error('本桌还有未结账金额，请先结账')
  }

  mutate(() => {
    const now = Date.now()
    session.status = 'closed'
    session.closedAt = now
    db.serviceCalls
      .filter((call) => call.sessionId === sessionId && call.status === 'pending')
      .forEach((call) => {
        call.status = 'done'
        call.doneAt = now
      })
  })
}

export function sessionStatusText(session: TableSession | undefined): string {
  if (!session) return '空闲'
  switch (session.status) {
    case 'ordering':
      return '点餐中'
    case 'dining':
      return '就餐中'
    case 'settling':
      return '待结账'
    case 'closed':
      return '已清台'
    default:
      return '空闲'
  }
}
