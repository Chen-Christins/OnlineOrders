export type ID = string

export type OrderStatus =
  | 'pending_pay'
  | 'pending_accept'
  | 'cooking'
  | 'served'
  | 'cancelled'

export type PayStatus = 'unpaid' | 'paid' | 'refunded'

export type PayMethod = 'wechat' | 'alipay' | 'cash' | 'none'

export type PayTiming = 'prepay' | 'postpay'

export type SessionStatus = 'ordering' | 'dining' | 'settling' | 'closed'

export interface SpecOption {
  id: ID
  name: string
  priceDelta: number
}

export interface SpecGroup {
  id: ID
  name: string
  type: 'single' | 'multi'
  required: boolean
  /** 多选时的最多可选数量，0 表示不限 */
  max: number
  options: SpecOption[]
}

export interface SelectedOption {
  groupId: ID
  groupName: string
  optionId: ID
  optionName: string
  priceDelta: number
}

export interface Category {
  id: ID
  name: string
  icon: string
  sort: number
}

export interface Dish {
  id: ID
  categoryId: ID
  name: string
  description: string
  price: number
  /** 图片 URL 或 base64 data URL；为空时使用 emoji + 色块 */
  image?: string
  emoji: string
  color: string
  tags: string[]
  specGroups: SpecGroup[]
  status: 'on' | 'off'
  soldOut: boolean
  sort: number
}

export interface CartItem {
  key: string
  dishId: ID
  name: string
  image?: string
  emoji: string
  color: string
  basePrice: number
  unitPrice: number
  qty: number
  options: SelectedOption[]
  note: string
}

export interface OrderItem {
  dishId: ID
  name: string
  image?: string
  emoji: string
  unitPrice: number
  qty: number
  options: SelectedOption[]
  note: string
  amount: number
}

export interface Order {
  id: ID
  orderNo: string
  sessionId: ID
  tableNo: string
  round: number
  items: OrderItem[]
  itemTotal: number
  note: string
  status: OrderStatus
  payStatus: PayStatus
  payTiming: PayTiming
  payMethod: PayMethod
  createdAt: number
  paidAt?: number
  cookingAt?: number
  servedAt?: number
  cancelledAt?: number
  cancelReason?: string
  operatorNote?: string
}

export interface TableSession {
  id: ID
  tableNo: string
  status: SessionStatus
  payTiming: PayTiming
  orderIds: ID[]
  openedAt: number
  closedAt?: number
  settledAt?: number
  payMethod?: PayMethod
  note?: string
}

export interface TableInfo {
  no: string
  seats: number
  zone: string
  /** 仅 API 列表返回：该桌是否有进行中的会话 */
  active?: boolean
}

export interface ServiceCall {
  id: ID
  tableNo: string
  sessionId: ID
  type: 'service' | 'checkout'
  note?: string
  status: 'pending' | 'done'
  createdAt: number
  doneAt?: number
}

export interface StoreConfig {
  name: string
  slogan: string
  notice: string
  businessHours: string
  phone: string
  address: string
  payTiming: 'prepay' | 'postpay' | 'both'
  serviceCallEnabled: boolean
}

export interface PaymentResult {
  success: boolean
  transactionId?: string
  message?: string
}

export interface DashboardStats {
  revenue: number
  todayOrders: number
  pendingAccept: number
  cooking: number
  activeTables: number
  settlingTables: number
  unpaid: number
  pendingCalls: number
}

export interface Customer {
  id: string
  nickname: string
  avatarUrl: string
  createdAt?: string
}

export interface StaffUser {
  id: string
  username: string
  name: string
  role: string
}

export interface Database {
  schemaVersion: number
  updatedAt: number
  seq: number
  config: StoreConfig
  categories: Category[]
  dishes: Dish[]
  tables: TableInfo[]
  sessions: TableSession[]
  orders: Order[]
  serviceCalls: ServiceCall[]
  customerOrders?: Order[]
  dashboard?: DashboardStats
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_pay: '待支付',
  pending_accept: '待接单',
  cooking: '制作中',
  served: '已上菜',
  cancelled: '已取消',
}

export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  ordering: '点餐中',
  dining: '就餐中',
  settling: '待结账',
  closed: '已清台',
}

export const PAY_STATUS_LABEL: Record<PayStatus, string> = {
  unpaid: '未支付',
  paid: '已支付',
  refunded: '已退款',
}

export const PAY_METHOD_LABEL: Record<PayMethod, string> = {
  wechat: '微信支付',
  alipay: '支付宝',
  cash: '现金/前台',
  none: '未选择',
}

export const PAY_TIMING_LABEL: Record<PayTiming, string> = {
  prepay: '下单先付',
  postpay: '餐后结账',
}
