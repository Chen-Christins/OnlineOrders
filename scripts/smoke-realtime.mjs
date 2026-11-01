import { chromium } from 'playwright-core'

const BASE = 'http://localhost:5173/'
const API = 'http://localhost:8080/api/v1'
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
})
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})
const customer = await context.newPage()
const merchant = await context.newPage()
const errors = []
const customerSockets = []
const merchantSockets = []
customer.on('websocket', (ws) => customerSockets.push(ws.url()))
merchant.on('websocket', (ws) => merchantSockets.push(ws.url()))
for (const page of [customer, merchant]) {
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text())
  })
}

async function waitVisible(page, selector, timeout = 12000) {
  await page.locator(selector).first().waitFor({ state: 'visible', timeout })
}

try {
  await customer.goto(BASE, { waitUntil: 'networkidle' })
  await customer.evaluate(() => localStorage.clear())
  await customer.reload({ waitUntil: 'networkidle' })
  await waitVisible(customer, '.table-chip', 15000)
  await customer.waitForTimeout(1200)
  const customerToken = await customer.evaluate(() =>
    localStorage.getItem('xiaoman_customer_token_v1'),
  )
  if (!customerToken) throw new Error('H5 游客身份未自动建立')
  console.log('✔ H5 游客身份自动建立')

  await customer.locator('.table-chip', { hasText: 'A03' }).click()
  await customer.getByText(/开始点餐 · A03/).click()
  await customer.getByText(/开始点餐|继续点餐/).click()
  await customer.waitForURL(/pages\/menu\/menu/, { timeout: 10000 })
  await waitVisible(customer, '.dish', 15000)
  await customer.locator('.dish', { hasText: '招牌红烧肉' }).click()
  await customer.locator('.spec-sheet .add-btn').click()
  await customer.waitForTimeout(800)
  await customer.locator('.cart-action').click()
  await customer.waitForURL(/pages\/cart\/cart/, { timeout: 10000 })
  await customer.locator('.checkout-btn').click()
  await customer.waitForURL(/pages\/order\/confirm/, { timeout: 10000 })
  await customer.locator('.confirm-btn').click()
  await customer.waitForURL(/pages\/order\/detail/, { timeout: 10000 })
  await waitVisible(customer, '.status-title', 15000)
  await customer.waitForTimeout(1000)
  console.log('✔ 顾客下单，订单详情已打开')

  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123' }),
  }).then((r) => r.json())
  const staffToken = login.data.token
  const staffUser = login.data.user
  const pending = await fetch(`${API}/admin/orders?status=pending_accept`, {
    headers: { Authorization: `Bearer ${staffToken}` },
  }).then((r) => r.json())
  const target = pending.data.find((order) => order.tableNo === 'A03')
  if (!target) throw new Error('未找到 A03 待接单订单')

  await fetch(`${API}/admin/orders/${target.id}/accept`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${staffToken}` },
  })

  const start = Date.now()
  await customer.locator('.status-title').filter({ hasText: '制作中' }).waitFor({
    state: 'visible',
    timeout: 5000,
  })
  console.log(`✔ 顾客端 WebSocket 实时更新（${Date.now() - start}ms）`)

  if (!customerSockets.some((url) => url.includes('scope=session'))) {
    throw new Error(`顾客端未建立 session WebSocket: ${customerSockets.join(', ')}`)
  }
  console.log('✔ 顾客端 WebSocket 已连接:', customerSockets.at(-1))

  await merchant.goto(BASE, { waitUntil: 'load' })
  await merchant.evaluate(
    ({ token, user }) => {
      localStorage.setItem('xiaoman_staff_token_v1', token)
      localStorage.setItem('xiaoman_staff_user_v1', JSON.stringify(user))
    },
    { token: staffToken, user: staffUser },
  )
  await merchant.goto(`${BASE}#/pages-merchant/dashboard/dashboard`, {
    waitUntil: 'networkidle',
  })
  await waitVisible(merchant, '.dashboard', 15000)
  await merchant.waitForTimeout(1500)
  if (!merchantSockets.some((url) => url.includes('scope=admin'))) {
    throw new Error(`商家端未建立 admin WebSocket: ${merchantSockets.join(', ')}`)
  }
  console.log('✔ 商家端 WebSocket 已连接:', merchantSockets.at(-1))

  // 顾客历史订单
  await customer.goto(`${BASE}#/pages/mine/mine`, { waitUntil: 'networkidle' })
  await customer.waitForTimeout(1500)
  const count = await customer.locator('.menu-count').first().innerText()
  if (count.trim() !== '1') throw new Error(`顾客历史订单数量错误: ${count}`)
  await customer.goto(`${BASE}#/pages/order/list`, { waitUntil: 'networkidle' })
  await customer.waitForTimeout(1200)
  const listText = await customer.locator('.order-list').innerText()
  if (!listText.includes('A03')) throw new Error('历史订单未显示 A03')
  console.log('✔ 顾客历史订单接口生效')

  console.log('控制台错误:', errors.length ? errors : '无')
  console.log('微信游客 / WebSocket / 历史订单冒烟通过 ✅')
} catch (error) {
  console.error('失败:', error)
  console.log('控制台错误:', errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
