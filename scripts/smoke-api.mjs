import { chromium } from 'playwright-core'

const BASE = 'http://localhost:5173/'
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
for (const page of [customer, merchant]) {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text())
  })
}
const OUT = '/var/folders/pj/sv4vcqwx02727pn_x0_v69z40000gn/T/orders-shots'

async function waitVisible(page, selector, timeout = 10000) {
  await page.locator(selector).first().waitFor({ state: 'visible', timeout })
}

async function textOf(page, selector) {
  return (await page.locator(selector).first().innerText()).replace(/\s+/g, ' ')
}

try {
  await customer.goto(BASE, { waitUntil: 'networkidle' })
  await customer.evaluate(() => localStorage.clear())
  await customer.reload({ waitUntil: 'networkidle' })
  await waitVisible(customer, '.table-chip', 15000)
  const chips = await customer.locator('.table-chip').count()
  if (chips !== 10) throw new Error(`API 桌台数量错误: ${chips}`)
  console.log('✔ 首页从 Go API 加载 10 张桌台')

  // 顾客：A03 后付
  await customer.locator('.table-chip', { hasText: 'A03' }).click()
  await customer.getByText(/开始点餐 · A03/).click()
  await customer.getByText(/开始点餐|继续点餐/).click()
  await customer.waitForURL(/pages\/menu\/menu/, { timeout: 10000 })
  await waitVisible(customer, '.dish', 15000)
  await customer.locator('.dish', { hasText: '招牌红烧肉' }).click()
  await customer.locator('.spec-sheet .option', { hasText: '大份' }).click()
  await customer.locator('.spec-sheet .add-btn').click()
  await customer.waitForTimeout(900)
  await customer.locator('.cart-action').click()
  await customer.waitForURL(/pages\/cart\/cart/, { timeout: 10000 })
  await customer.locator('.checkout-btn').click()
  await customer.waitForURL(/pages\/order\/confirm/, { timeout: 10000 })
  await waitVisible(customer, '.confirm-btn', 15000)
  await customer.locator('.confirm-btn').click()
  await customer.waitForURL(/pages\/order\/detail/, { timeout: 10000 })
  await waitVisible(customer, '.status-title', 15000)
  await customer.waitForTimeout(800)
  const custStatus = await textOf(customer, '.status-title')
  if (custStatus !== '待接单') throw new Error(`顾客下单状态错误: ${custStatus}`)
  console.log('✔ 顾客 API 下单成功，状态待接单')

  // 商家：未登录 -> 登录
  await merchant.goto(`${BASE}#/pages-merchant/dashboard/dashboard`, {
    waitUntil: 'networkidle',
  })
  await merchant.waitForURL(/pages-merchant\/login/, { timeout: 10000 })
  await waitVisible(merchant, '.login-card', 10000)
  await merchant.locator('.login-card input').nth(0).fill('admin')
  await merchant.locator('.login-card input').nth(1).fill('admin123')
  await merchant.locator('.login-btn').click()
  await merchant.waitForURL(/pages-merchant\/dashboard/, { timeout: 15000 })
  await waitVisible(merchant, '.dashboard', 15000)
  await merchant.waitForTimeout(1200)
  console.log('✔ 商家登录成功')

  await merchant.locator('.nav-item', { hasText: '接单' }).click()
  await merchant.waitForURL(/pages-merchant\/orders/, { timeout: 10000 })
  await waitVisible(merchant, '.orders-page', 10000)
  const acceptButtons = merchant
    .locator('.order-card', { hasText: 'A03' })
    .locator('.a-btn', { hasText: '接单并制作' })
  while ((await acceptButtons.count()) > 0) {
    await acceptButtons.first().click()
    await merchant.waitForTimeout(900)
  }
  console.log('✔ 商家接单 A03')

  await merchant.locator('.tab', { hasText: '制作中' }).click()
  await merchant.waitForTimeout(800)
  const serveButtons = merchant
    .locator('.order-card', { hasText: 'A03' })
    .locator('.a-btn', { hasText: '标记已上菜' })
  while ((await serveButtons.count()) > 0) {
    await serveButtons.first().click()
    await merchant.waitForTimeout(900)
  }
  console.log('✔ 商家上菜 A03')

  await customer.waitForTimeout(3000)
  const servedStatus = await textOf(customer, '.status-title')
  if (servedStatus !== '菜品已上齐') throw new Error(`顾客状态未同步: ${servedStatus}`)
  console.log('✔ 顾客端轮询同步已上菜')

  // 商家：结账 + 清台
  await merchant.locator('.nav-item', { hasText: '桌台' }).click()
  await merchant.waitForURL(/pages-merchant\/tables/, { timeout: 10000 })
  await waitVisible(merchant, '.table-grid', 10000)
  const a03 = merchant.locator('.table-card', { hasText: 'A03' })
  await a03.locator('.t-btn', { hasText: '结账' }).click()
  await merchant.locator('.uni-modal__btn_primary').click()
  await merchant.waitForTimeout(1200)
  await a03.locator('.t-btn', { hasText: '清台' }).click()
  await merchant.locator('.uni-modal__btn_primary').click()
  await merchant.waitForTimeout(1500)
  const a03Text = await textOf(merchant, '.table-card:has-text("A03")')
  if (!a03Text.includes('空闲')) throw new Error(`A03 清台失败: ${a03Text}`)
  console.log('✔ 商家结账 + 清台成功')

  // 顾客：A05 呼叫服务员
  await customer.goto(BASE, { waitUntil: 'networkidle' })
  await customer.reload({ waitUntil: 'networkidle' })
  await waitVisible(customer, '.table-chip', 15000)
  await customer.locator('.table-chip', { hasText: 'A05' }).click()
  await customer.getByText(/开始点餐 · A05/).click()
  await customer.getByText(/开始点餐|继续点餐/).click()
  await customer.waitForURL(/pages\/menu\/menu/, { timeout: 10000 })
  await waitVisible(customer, '.dish', 15000)
  await customer.locator('.cat-item', { hasText: '主食' }).click()
  await customer.locator('.dish', { hasText: '米饭' }).first().click()
  await customer.waitForTimeout(800)
  await customer.locator('.cart-action').click()
  await customer.waitForURL(/pages\/cart\/cart/, { timeout: 10000 })
  await customer.locator('.checkout-btn').click()
  await customer.waitForURL(/pages\/order\/confirm/, { timeout: 10000 })
  await customer.locator('.confirm-btn').click()
  await customer.waitForURL(/pages\/order\/detail/, { timeout: 10000 })
  await customer.getByText('呼叫服务员', { exact: true }).click()
  await customer.waitForTimeout(1000)

  await merchant.locator('.nav-item', { hasText: '服务' }).click()
  await merchant.waitForURL(/pages-merchant\/service/, { timeout: 10000 })
  await waitVisible(merchant, '.service-page', 10000)
  await merchant.waitForTimeout(1000)
  const serviceText = await merchant.locator('.service-page').innerText()
  if (!serviceText.includes('A05')) throw new Error('商家端未收到 A05 呼叫')
  console.log('✔ 服务呼叫同步到商家端')
  const a05Call = merchant.locator('.call-card', { hasText: 'A05' })
  await a05Call.locator('.done-btn').click()
  await merchant.waitForTimeout(800)

  // 顾客：A06 先付
  await customer.goto(BASE, { waitUntil: 'networkidle' })
  await customer.reload({ waitUntil: 'networkidle' })
  await waitVisible(customer, '.table-chip', 15000)
  await customer.locator('.table-chip', { hasText: 'A06' }).click()
  await customer.getByText(/开始点餐 · A06/).click()
  await customer.getByText(/开始点餐|继续点餐/).click()
  await customer.waitForURL(/pages\/menu\/menu/, { timeout: 10000 })
  await waitVisible(customer, '.dish', 15000)
  await customer.locator('.cat-item', { hasText: '饮品' }).click()
  await customer.locator('.dish', { hasText: '冰柠茶' }).click()
  await customer.locator('.spec-sheet .option', { hasText: '少糖' }).click()
  await customer.locator('.spec-sheet .add-btn').click()
  await customer.waitForTimeout(900)
  await customer.locator('.cart-action').click()
  await customer.waitForURL(/pages\/cart\/cart/, { timeout: 10000 })
  await customer.locator('.checkout-btn').click()
  await customer.waitForURL(/pages\/order\/confirm/, { timeout: 10000 })
  await customer.locator('.pay-option', { hasText: '下单先付' }).click()
  await customer.locator('.confirm-btn').click()
  await customer.waitForURL(/pages\/order\/pay/, { timeout: 10000 })
  await waitVisible(customer, '.pay-btn', 10000)
  await customer.locator('.pay-btn').click()
  await customer.waitForURL(/pages\/order\/detail/, { timeout: 10000 })
  await customer.waitForTimeout(1200)
  const payState = await textOf(customer, '.info-row:has-text("支付状态") .info-value')
  if (payState !== '已支付') throw new Error(`先付支付状态错误: ${payState}`)
  console.log('✔ 顾客先付 + 后端 mock 支付成功')
  await customer.screenshot({ path: `${OUT}/api-customer-paid.png`, fullPage: true })
  await merchant.screenshot({ path: `${OUT}/api-merchant-service.png`, fullPage: true })

  console.log('控制台错误:', errors.length ? errors : '无')
  console.log('前端接入 API 冒烟通过 ✅')
} catch (error) {
  console.error('API 冒烟失败:', error)
  console.log('控制台错误:', errors)
  try {
    await customer.screenshot({ path: `${OUT}/api-customer-failure.png`, fullPage: true })
    await merchant.screenshot({ path: `${OUT}/api-merchant-failure.png`, fullPage: true })
  } catch {}
  process.exitCode = 1
} finally {
  await browser.close()
}
