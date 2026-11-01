import type {
  Category,
  Database,
  Dish,
  Order,
  OrderItem,
  SelectedOption,
  ServiceCall,
  SpecGroup,
  TableInfo,
  TableSession,
} from '@/types'

export const DB_SCHEMA_VERSION = 1

export function heatGroup(): SpecGroup {
  return {
    id: 'g_heat',
    name: '辣度',
    type: 'single',
    required: true,
    max: 1,
    options: [
      { id: 'o_none', name: '不辣', priceDelta: 0 },
      { id: 'o_mild', name: '微辣', priceDelta: 0 },
      { id: 'o_medium', name: '中辣', priceDelta: 0 },
      { id: 'o_hot', name: '特辣', priceDelta: 0 },
    ],
  }
}

export function portionGroup(largeDelta = 8): SpecGroup {
  return {
    id: 'g_portion',
    name: '份量',
    type: 'single',
    required: true,
    max: 1,
    options: [
      { id: 'o_small', name: '小份', priceDelta: 0 },
      { id: 'o_large', name: '大份', priceDelta: largeDelta },
    ],
  }
}

export function addonGroup(): SpecGroup {
  return {
    id: 'g_addon',
    name: '加料',
    type: 'multi',
    required: false,
    max: 3,
    options: [
      { id: 'o_egg', name: '加蛋', priceDelta: 3 },
      { id: 'o_meat', name: '加肉', priceDelta: 8 },
      { id: 'o_noodle', name: '加面', priceDelta: 2 },
      { id: 'o_veg', name: '加青菜', priceDelta: 3 },
    ],
  }
}

function dish(
  id: string,
  categoryId: string,
  name: string,
  description: string,
  price: number,
  emoji: string,
  color: string,
  tags: string[],
  specGroups: SpecGroup[],
  sort: number,
): Dish {
  return {
    id,
    categoryId,
    name,
    description,
    price,
    emoji,
    color,
    tags,
    specGroups,
    status: 'on',
    soldOut: false,
    sort,
  }
}

const categories: Category[] = [
  { id: 'c1', name: '招牌推荐', icon: '🔥', sort: 1 },
  { id: 'c2', name: '热菜', icon: '🍳', sort: 2 },
  { id: 'c3', name: '凉菜', icon: '🥗', sort: 3 },
  { id: 'c4', name: '主食', icon: '🍚', sort: 4 },
  { id: 'c5', name: '汤品', icon: '🍲', sort: 5 },
  { id: 'c6', name: '饮品', icon: '🥤', sort: 6 },
]

const dishes: Dish[] = [
  dish(
    'd1',
    'c1',
    '招牌红烧肉',
    '五花肉慢炖两小时，肥而不腻，配米饭一绝',
    38,
    '🍖',
    '#FDE7E1',
    ['招牌', '下饭'],
    [portionGroup(10)],
    1,
  ),
  dish(
    'd2',
    'c1',
    '宫保鸡丁',
    '鸡腿肉配花生米，酸甜微辣，经典川味',
    32,
    '🍗',
    '#FFEAD5',
    ['香辣', '人气'],
    [heatGroup(), portionGroup()],
    2,
  ),
  dish(
    'd3',
    'c1',
    '酸菜鱼',
    '现杀黑鱼片，酸爽开胃，汤底可拌饭',
    58,
    '🐟',
    '#E4EEF9',
    ['招牌', '两人份'],
    [portionGroup(18), addonGroup()],
    3,
  ),
  dish(
    'd4',
    'c1',
    '小满牛肉煲',
    '牛腩炖萝卜，暖胃浓香，冬日首选',
    68,
    '🥘',
    '#F3E8DC',
    ['暖胃', '招牌'],
    [portionGroup(20), addonGroup()],
    4,
  ),
  dish(
    'd5',
    'c2',
    '蒜蓉西兰花',
    '现炒蒜香，清爽解腻',
    22,
    '🥦',
    '#E4F3E8',
    ['清淡', '时蔬'],
    [],
    1,
  ),
  dish(
    'd6',
    'c2',
    '干锅花菜',
    '有机花菜配五花肉，锅气十足',
    26,
    '🌶️',
    '#FDE7E1',
    ['下饭', '微辣'],
    [heatGroup()],
    2,
  ),
  dish(
    'd7',
    'c2',
    '麻婆豆腐',
    '嫩豆腐配牛肉末，麻辣鲜香',
    24,
    '🍲',
    '#FDE7E1',
    ['川味', '下饭'],
    [heatGroup()],
    3,
  ),
  dish(
    'd8',
    'c2',
    '糖醋里脊',
    '外酥里嫩，酸甜适口，小朋友最爱',
    36,
    '🍤',
    '#FFF3D6',
    ['酸甜', '儿童'],
    [portionGroup(10)],
    4,
  ),
  dish(
    'd9',
    'c2',
    '青椒肉丝',
    '家常小炒，青椒脆嫩肉丝滑',
    28,
    '🫑',
    '#E4F3E8',
    ['家常'],
    [heatGroup()],
    5,
  ),
  dish(
    'd10',
    'c3',
    '口水鸡',
    '散养鸡腿肉，红油麻辣，花生碎提香',
    26,
    '🍗',
    '#FDE7E1',
    ['麻辣', '凉菜'],
    [heatGroup()],
    1,
  ),
  dish(
    'd11',
    'c3',
    '拍黄瓜',
    '现拍脆黄瓜，蒜香清爽',
    12,
    '🥒',
    '#E4F3E8',
    ['清爽', '低卡'],
    [],
    2,
  ),
  dish(
    'd12',
    'c3',
    '凉拌木耳',
    '黑木耳配彩椒，爽脆开胃',
    16,
    '🥗',
    '#F3E8DC',
    ['爽口'],
    [],
    3,
  ),
  dish(
    'd13',
    'c4',
    '米饭',
    '东北五常大米，现蒸',
    3,
    '🍚',
    '#FFF8E8',
    ['必点'],
    [],
    1,
  ),
  dish(
    'd14',
    'c4',
    '蛋炒饭',
    '粒粒分明，锅气十足',
    16,
    '🍳',
    '#FFF3D6',
    ['管饱'],
    [addonGroup()],
    2,
  ),
  dish(
    'd15',
    'c4',
    '手工水饺',
    '猪肉白菜馅，现包现煮，12 只',
    22,
    '🥟',
    '#FFF8E8',
    ['手工', '管饱'],
    [addonGroup()],
    3,
  ),
  dish(
    'd16',
    'c5',
    '紫菜蛋花汤',
    '清淡家常，饭前暖胃',
    16,
    '🥣',
    '#E4EEF9',
    ['清淡'],
    [],
    1,
  ),
  dish(
    'd17',
    'c5',
    '番茄牛腩汤',
    '番茄慢炖牛腩，酸甜浓郁',
    28,
    '🍅',
    '#FDE7E1',
    ['浓郁', '暖胃'],
    [],
    2,
  ),
  dish(
    'd18',
    'c6',
    '冰柠茶',
    '手打柠檬，冰爽解腻',
    12,
    '🧋',
    '#E4F3E8',
    ['冰镇', '解腻'],
    [
      {
        id: 'g_sugar',
        name: '甜度',
        type: 'single',
        required: true,
        max: 1,
        options: [
          { id: 'o_less', name: '少糖', priceDelta: 0 },
          { id: 'o_normal', name: '正常糖', priceDelta: 0 },
          { id: 'o_none_sugar', name: '无糖', priceDelta: 0 },
        ],
      },
    ],
    1,
  ),
  dish(
    'd19',
    'c6',
    '酸梅汤',
    '古法熬制，冰镇后风味更佳',
    10,
    '🥤',
    '#F3E8DC',
    ['冰镇', '解腻'],
    [],
    2,
  ),
  dish(
    'd20',
    'c6',
    '鲜榨橙汁',
    '当日鲜橙现榨，不加水',
    16,
    '🍊',
    '#FFEAD5',
    ['鲜榨'],
    [],
    3,
  ),
]

const tables: TableInfo[] = [
  { no: 'A01', seats: 2, zone: '大厅' },
  { no: 'A02', seats: 4, zone: '大厅' },
  { no: 'A03', seats: 2, zone: '大厅' },
  { no: 'A04', seats: 4, zone: '大厅' },
  { no: 'A05', seats: 4, zone: '大厅' },
  { no: 'A06', seats: 6, zone: '大厅' },
  { no: 'B01', seats: 4, zone: '靠窗' },
  { no: 'B02', seats: 4, zone: '靠窗' },
  { no: 'B03', seats: 2, zone: '靠窗' },
  { no: 'B04', seats: 6, zone: '包间' },
]

function option(
  groupId: string,
  groupName: string,
  optionId: string,
  optionName: string,
  priceDelta = 0,
): SelectedOption {
  return { groupId, groupName, optionId, optionName, priceDelta }
}

function item(
  dishId: string,
  name: string,
  emoji: string,
  unitPrice: number,
  qty: number,
  options: SelectedOption[] = [],
  note = '',
): OrderItem {
  return {
    dishId,
    name,
    emoji,
    unitPrice,
    qty,
    options,
    note,
    amount: unitPrice * qty,
  }
}

function buildSeedOrders(now: number): {
  sessions: TableSession[]
  orders: Order[]
  calls: ServiceCall[]
} {
  const sessionA02: TableSession = {
    id: 's_demo_a02',
    tableNo: 'A02',
    status: 'dining',
    payTiming: 'postpay',
    orderIds: ['o_demo_1', 'o_demo_2'],
    openedAt: now - 46 * 60 * 1000,
  }

  const sessionB01: TableSession = {
    id: 's_demo_b01',
    tableNo: 'B01',
    status: 'settling',
    payTiming: 'postpay',
    orderIds: ['o_demo_3'],
    openedAt: now - 72 * 60 * 1000,
  }

  const order1: Order = {
    id: 'o_demo_1',
    orderNo: 'A02-0001',
    sessionId: sessionA02.id,
    tableNo: 'A02',
    round: 1,
    items: [
      item('d1', '招牌红烧肉', '🍖', 38, 1, [
        option('g_portion', '份量', 'o_small', '小份'),
      ]),
      item('d13', '米饭', '🍚', 3, 2),
      item('d18', '冰柠茶', '🧋', 12, 2, [
        option('g_sugar', '甜度', 'o_less', '少糖'),
      ]),
    ],
    itemTotal: 68,
    note: '米饭晚一点上',
    status: 'pending_accept',
    payStatus: 'unpaid',
    payTiming: 'postpay',
    payMethod: 'none',
    createdAt: now - 44 * 60 * 1000,
  }

  const order2: Order = {
    id: 'o_demo_2',
    orderNo: 'A02-0002',
    sessionId: sessionA02.id,
    tableNo: 'A02',
    round: 2,
    items: [
      item('d5', '蒜蓉西兰花', '🥦', 22, 1),
      item('d16', '紫菜蛋花汤', '🥣', 16, 1),
    ],
    itemTotal: 38,
    note: '',
    status: 'cooking',
    payStatus: 'unpaid',
    payTiming: 'postpay',
    payMethod: 'none',
    createdAt: now - 18 * 60 * 1000,
    cookingAt: now - 15 * 60 * 1000,
  }

  const order3: Order = {
    id: 'o_demo_3',
    orderNo: 'B01-0001',
    sessionId: sessionB01.id,
    tableNo: 'B01',
    round: 1,
    items: [
      item('d2', '宫保鸡丁', '🍗', 32, 1, [
        option('g_heat', '辣度', 'o_medium', '中辣'),
        option('g_portion', '份量', 'o_small', '小份'),
      ]),
      item('d13', '米饭', '🍚', 3, 2),
      item('d19', '酸梅汤', '🥤', 10, 2),
    ],
    itemTotal: 58,
    note: '',
    status: 'served',
    payStatus: 'unpaid',
    payTiming: 'postpay',
    payMethod: 'none',
    createdAt: now - 68 * 60 * 1000,
    cookingAt: now - 64 * 60 * 1000,
    servedAt: now - 52 * 60 * 1000,
  }

  const calls: ServiceCall[] = [
    {
      id: 'call_demo_1',
      tableNo: 'A02',
      sessionId: sessionA02.id,
      type: 'service',
      note: '需要两套餐具',
      status: 'pending',
      createdAt: now - 6 * 60 * 1000,
    },
    {
      id: 'call_demo_2',
      tableNo: 'B01',
      sessionId: sessionB01.id,
      type: 'checkout',
      note: '餐后结账',
      status: 'pending',
      createdAt: now - 3 * 60 * 1000,
    },
  ]

  return {
    sessions: [sessionA02, sessionB01],
    orders: [order1, order2, order3],
    calls,
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function createSeedDb(): Database {
  const now = Date.now()
  const seed = buildSeedOrders(now)
  return {
    schemaVersion: DB_SCHEMA_VERSION,
    updatedAt: now,
    seq: 3,
    config: {
      name: '小满食堂',
      slogan: '好好吃饭，慢慢生活',
      notice: '本店所有菜品现点现做，高峰期请耐心等待 15-20 分钟。',
      businessHours: '10:30 - 21:30',
      phone: '0571-8888 6666',
      address: '杭州市西湖区文三路 88 号 1 层',
      payTiming: 'both',
      serviceCallEnabled: true,
    },
    categories: clone(categories),
    dishes: clone(dishes),
    tables: clone(tables),
    sessions: seed.sessions,
    orders: seed.orders,
    serviceCalls: seed.calls,
  }
}
