import type {
  Category,
  DashboardStats,
  Dish,
  Order,
  OrderItem,
  PayMethod,
  PayStatus,
  PayTiming,
  SelectedOption,
  ServiceCall,
  SessionStatus,
  SpecGroup,
  SpecOption,
  StoreConfig,
  TableInfo,
  TableSession,
  OrderStatus,
} from '@/types'

export interface ApiStoreConfig {
  name: string
  slogan: string
  notice: string
  businessHours: string
  phone: string
  address: string
  payTiming: string
  serviceCallEnabled: boolean
}

export interface ApiCategory {
  id: string
  name: string
  icon: string
  sort: number
}

export interface ApiSpecOption {
  id: string
  name: string
  priceDeltaCents: number
}

export interface ApiSpecGroup {
  id: string
  name: string
  type: 'single' | 'multi'
  required: boolean
  max: number
  options: ApiSpecOption[]
}

export interface ApiDish {
  id: string
  categoryId: string
  name: string
  description: string
  priceCents: number
  imageUrl?: string
  emoji: string
  color: string
  tags: string[]
  specGroups: ApiSpecGroup[]
  status: 'on' | 'off'
  soldOut: boolean
  sort: number
}

export interface ApiTable {
  no: string
  seats: number
  zone: string
  active: boolean
}

export interface ApiSession {
  id: string
  tableNo: string
  status: string
  payTiming: string
  payMethod: string
  openedAt: string
  settledAt?: string
  closedAt?: string
}

export interface ApiBill {
  totalCents: number
  paidCents: number
  unpaidCents: number
}

export interface ApiSelectedOption {
  groupId: string
  groupName: string
  optionId: string
  optionName: string
  priceDeltaCents: number
}

export interface ApiOrderItem {
  dishId: string
  name: string
  imageUrl?: string
  emoji: string
  unitPriceCents: number
  qty: number
  options: ApiSelectedOption[]
  note: string
  amountCents: number
}

export interface ApiOrder {
  id: string
  orderNo: string
  sessionId: string
  tableNo: string
  round: number
  items: ApiOrderItem[]
  itemTotalCents: number
  note: string
  status: string
  payStatus: string
  payTiming: string
  payMethod: string
  createdAt: string
  paidAt?: string
  cookingAt?: string
  servedAt?: string
  cancelledAt?: string
  cancelReason?: string
}

export interface ApiSessionDetail {
  session: ApiSession
  orders: ApiOrder[]
  bill: ApiBill
}

export interface ApiServiceCall {
  id: string
  tableNo: string
  sessionId: string
  type: 'service' | 'checkout'
  note: string
  status: 'pending' | 'done'
  createdAt: string
  doneAt?: string
}

export interface ApiDashboard {
  revenueCents: number
  todayOrders: number
  pendingAccept: number
  cooking: number
  activeTables: number
  settlingTables: number
  unpaidCents: number
  pendingCalls: number
}

export interface ApiAdminTable {
  no: string
  seats: number
  zone: string
  session?: ApiSession
  bill?: ApiBill
}

const toYuan = (cents: number): number => Math.round(cents) / 100
const toTimestamp = (value?: string): number | undefined => {
  if (!value) return undefined
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? undefined : parsed
}
const toRequiredTimestamp = (value?: string): number =>
  toTimestamp(value) ?? Date.now()

export function toStoreConfig(api: ApiStoreConfig): StoreConfig {
  return {
    name: api.name,
    slogan: api.slogan,
    notice: api.notice,
    businessHours: api.businessHours,
    phone: api.phone,
    address: api.address,
    payTiming: api.payTiming as StoreConfig['payTiming'],
    serviceCallEnabled: api.serviceCallEnabled,
  }
}

export function toCategory(api: ApiCategory): Category {
  return { id: api.id, name: api.name, icon: api.icon, sort: api.sort }
}

function toSpecOption(option: ApiSpecOption): SpecOption {
  return {
    id: option.id,
    name: option.name,
    priceDelta: toYuan(option.priceDeltaCents),
  }
}

function toSpecGroup(group: ApiSpecGroup): SpecGroup {
  return {
    id: group.id,
    name: group.name,
    type: group.type,
    required: group.required,
    max: group.max,
    options: (group.options || []).map(toSpecOption),
  }
}

export function toDish(api: ApiDish): Dish {
  return {
    id: api.id,
    categoryId: api.categoryId,
    name: api.name,
    description: api.description,
    price: toYuan(api.priceCents),
    image: api.imageUrl || undefined,
    emoji: api.emoji,
    color: api.color,
    tags: api.tags || [],
    specGroups: (api.specGroups || []).map(toSpecGroup),
    status: api.status,
    soldOut: api.soldOut,
    sort: api.sort,
  }
}

export function toTable(api: ApiTable): TableInfo {
  return {
    no: api.no,
    seats: api.seats,
    zone: api.zone,
    active: api.active,
  }
}

export function toSession(api: ApiSession, orderIds: string[] = []): TableSession {
  return {
    id: api.id,
    tableNo: api.tableNo,
    status: api.status as SessionStatus,
    payTiming: api.payTiming as PayTiming,
    payMethod: api.payMethod as PayMethod,
    orderIds,
    openedAt: toRequiredTimestamp(api.openedAt),
    settledAt: toTimestamp(api.settledAt),
    closedAt: toTimestamp(api.closedAt),
  }
}

function toSelectedOption(option: ApiSelectedOption): SelectedOption {
  return {
    groupId: option.groupId,
    groupName: option.groupName,
    optionId: option.optionId,
    optionName: option.optionName,
    priceDelta: toYuan(option.priceDeltaCents),
  }
}

function toOrderItem(item: ApiOrderItem): OrderItem {
  return {
    dishId: item.dishId,
    name: item.name,
    image: item.imageUrl || undefined,
    emoji: item.emoji,
    unitPrice: toYuan(item.unitPriceCents),
    qty: item.qty,
    options: (item.options || []).map(toSelectedOption),
    note: item.note,
    amount: toYuan(item.amountCents),
  }
}

export function toOrder(api: ApiOrder): Order {
  return {
    id: api.id,
    orderNo: api.orderNo,
    sessionId: api.sessionId,
    tableNo: api.tableNo,
    round: api.round,
    items: (api.items || []).map(toOrderItem),
    itemTotal: toYuan(api.itemTotalCents),
    note: api.note,
    status: api.status as OrderStatus,
    payStatus: api.payStatus as PayStatus,
    payTiming: api.payTiming as PayTiming,
    payMethod: api.payMethod as PayMethod,
    createdAt: toRequiredTimestamp(api.createdAt),
    paidAt: toTimestamp(api.paidAt),
    cookingAt: toTimestamp(api.cookingAt),
    servedAt: toTimestamp(api.servedAt),
    cancelledAt: toTimestamp(api.cancelledAt),
    cancelReason: api.cancelReason || undefined,
  }
}

export function toServiceCall(api: ApiServiceCall): ServiceCall {
  return {
    id: api.id,
    tableNo: api.tableNo,
    sessionId: api.sessionId,
    type: api.type,
    note: api.note,
    status: api.status,
    createdAt: toRequiredTimestamp(api.createdAt),
    doneAt: toTimestamp(api.doneAt),
  }
}

export function toDashboard(api: ApiDashboard): DashboardStats {
  return {
    revenue: toYuan(api.revenueCents),
    todayOrders: api.todayOrders,
    pendingAccept: api.pendingAccept,
    cooking: api.cooking,
    activeTables: api.activeTables,
    settlingTables: api.settlingTables,
    unpaid: toYuan(api.unpaidCents),
    pendingCalls: api.pendingCalls,
  }
}
