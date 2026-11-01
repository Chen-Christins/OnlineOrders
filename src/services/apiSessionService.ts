import { apiRequest } from '@/services/api'
import {
  toServiceCall,
  type ApiServiceCall,
  type ApiSessionDetail,
} from '@/services/apiAdapters'
import { loadSessionDetail, applySessionDetail } from '@/services/apiData'
import { db } from '@/services/db'
import type { PaymentResult, ServiceCall, TableSession } from '@/types'

export async function ensureSession(
  tableNo: string,
  payTiming?: string,
): Promise<TableSession> {
  const detail = await apiRequest<ApiSessionDetail>('/sessions', {
    method: 'POST',
    body: { tableNo, payTiming },
  })
  return applySessionDetail(detail).session
}

export async function addServiceCall(
  sessionId: string,
  type: 'service' | 'checkout',
  note = '',
): Promise<ServiceCall> {
  const call = toServiceCall(
    await apiRequest<ApiServiceCall>('/service-calls', {
      method: 'POST',
      body: { sessionId, type, note },
    }),
  )
  const index = db.serviceCalls.findIndex((item) => item.id === call.id)
  if (index >= 0) {
    db.serviceCalls[index] = call
  } else {
    db.serviceCalls.unshift(call)
  }
  return call
}

export async function requestCheckout(
  sessionId: string,
  note = '顾客请求结账',
): Promise<ServiceCall> {
  const call = await addServiceCall(sessionId, 'checkout', note)
  await loadSessionDetail(sessionId)
  return call
}

export async function paySession(
  sessionId: string,
  method = 'wechat',
  outcome = 'success',
): Promise<PaymentResult> {
  const result = await apiRequest<{ sessionId: string; payment: PaymentResult }>(
    `/sessions/${encodeURIComponent(sessionId)}/pay`,
    { method: 'POST', body: { method, outcome } },
  )
  await loadSessionDetail(sessionId)
  return result.payment
}

export async function settleSessionCash(sessionId: string): Promise<void> {
  await apiRequest(`/admin/sessions/${encodeURIComponent(sessionId)}/settle`, {
    method: 'POST',
  })
  await loadSessionDetail(sessionId)
}

export async function closeSession(sessionId: string): Promise<void> {
  await apiRequest(`/admin/sessions/${encodeURIComponent(sessionId)}/close`, {
    method: 'POST',
  })
  await loadSessionDetail(sessionId)
}

export async function loadSession(sessionId: string): Promise<TableSession> {
  const view = await loadSessionDetail(sessionId)
  return view.session
}
