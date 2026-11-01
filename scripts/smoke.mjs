import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BASE = process.env.BASE_URL || 'http://localhost:5173/'
const CHROME =
  process.env.CHROME_PATH ||
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].find((candidate) => fs.existsSync(candidate))

if (!CHROME) {
  throw new Error('未找到 Chrome，请通过 CHROME_PATH 指定可执行文件路径')
}

const OUT = process.env.SHOT_DIR || path.join(os.tmpdir(), 'orders-shots')
fs.mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
})
const customer = await context.newPage()
const merchant = await context.newPage()
const errors = []
for (const page of [customer, merchant]) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
}

const shots = []
async function shot(page, name) {
  const path = `${OUT}/${name}.png`
  await page.screenshot({ path, fullPage: true })
  shots.push(path)
}

function log(step) {
  console.log(`✔ ${step}`)
}

async function assertVisible(page, selector, message) {
  await page.locator(selector).first().waitFor({ state: 'visible', timeout: 8000 })
  log(message)
}

async function assertText(page, selector, expected, message) {
  const el = page.locator(selector).first()
  await el.waitFor({ state: 'visible', timeout: 8000 })
  const text = (await el.innerText()).replace(/\s+/g, ' ')
  if (!text.includes(expected)) {
    throw new Error(`${message}: expected "${expected}" in "${text}"`)
  }
  log(message)
}

try {
  // ---------- 顾客端：扫码进入 A03 ----------
  await customer.goto(BASE, { waitUntil: 'networkidle' })
  await customer.evaluate(() => localStorage.clear())
  await customer.reload({ waitUntil: 'networkidle' })
  await assertVisible(customer, '.table-grid', '首页加载')
  await shot(customer, '01-home')

  await customer.locator('.table-chip', { hasText: 'A03' }).click()
  await customer.getByText(/开始点餐 · A03/).click()
  await customer.getByText('开始点餐', { exact: true }).click()
  await customer.waitForURL(/pages\/menu\/menu/, { timeout: 8000 })
  await assertVisible(customer, '.menu-page', '进入菜单')
  await shot(customer, '02-menu')

  // 规格菜
  await customer.locator('.dish', { hasText: '招牌红烧肉' }).click()
  await assertVisible(customer, '.spec-sheet', '打开规格弹窗')
  await customer.locator('.spec-sheet .option', { hasText: '大份' }).click()
  await assertText(
    customer,
    '.spec-selected-value',
    '份量：大份',
    '规格弹窗展示已选规格',
  )
  await shot(customer, '03-spec')
  await customer.locator('.spec-sheet .add-btn').click()
  await customer.waitForTimeout(800)

  await customer.locator('.cart-left').click()
  await assertVisible(customer, '.cart-sheet', '打开购物车列表')
  await assertText(
    customer,
    '.cart-row .row-options',
    '份量：大份',
    '购物车列表展示已选规格',
  )
  await shot(customer, '03b-cart-sheet')
  await customer.locator('.cart-sheet .close-btn').click()
  await customer.waitForTimeout(400)

  // 无规格菜
  await customer.locator('.cat-item', { hasText: '主食' }).click()
  await customer.locator('.dish', { hasText: '米饭' }).first().click()
  await customer.waitForTimeout(400)
  await shot(customer, '04-menu-cart')
  const cartCount = await customer.locator('.cart-count').innerText()
  if (Number(cartCount) !== 2) throw new Error(`购物车数量错误: ${cartCount}`)
  log('购物车累计 2 件')

  await customer.locator('.cart-action').click()
  await customer.waitForURL(/pages\/cart\/cart/, { timeout: 8000 })
  await assertVisible(customer, '.cart-list', '进入购物车')
  await customer.locator('textarea').fill('少放盐，米饭晚点上')
  await shot(customer, '05-cart')
  await customer.locator('.checkout-btn').click()
  await customer.waitForURL(/pages\/order\/confirm/, { timeout: 8000 })
  await assertVisible(customer, '.timing-card', '进入确认订单')
  await shot(customer, '06-confirm')

  // 餐后结账
  await customer.locator('.confirm-btn').click()
  await customer.waitForURL(/pages\/order\/detail/, { timeout: 8000 })
  await assertText(customer, '.status-title', '待接单', '下单成功，状态为待接单')
  await shot(customer, '07-detail-pending')

  // ---------- 商家端：接单 + 上菜 ----------
  await merchant.goto(`${BASE}#/pages-merchant/dashboard/dashboard`, {
    waitUntil: 'networkidle',
  })
  await assertVisible(merchant, '.dashboard', '商家工作台加载')
  await assertVisible(merchant, '.stat-value', '商家工作台统计渲染')
  await shot(merchant, '08-merchant-dashboard')

  await merchant
    .locator('.pending-row', { hasText: 'A03' })
    .locator('.accept-btn')
    .click()
  await merchant.waitForTimeout(1200)
  log('商家接单 A03')

  await merchant.locator('.nav-item', { hasText: '接单' }).click()
  await merchant.waitForURL(/pages-merchant\/orders/, { timeout: 8000 })
  await assertVisible(merchant, '.orders-page', '进入接单台')
  await merchant.locator('.tab', { hasText: '制作中' }).click()
  await merchant.waitForTimeout(500)
  await shot(merchant, '09-merchant-orders')
  await merchant
    .locator('.order-card', { hasText: 'A03' })
    .locator('.a-btn', { hasText: '标记已上菜' })
    .click()
  await merchant.waitForTimeout(1200)
  log('商家标记 A03 已上菜')

  // 顾客端自动刷新
  await customer.waitForTimeout(2600)
  await assertText(customer, '.status-title', '菜品已上齐', '顾客端同步已上菜')
  await shot(customer, '10-detail-served')

  // ---------- 商家桌台：现金结账 + 清台 ----------
  await merchant.locator('.nav-item', { hasText: '桌台' }).click()
  await merchant.waitForURL(/pages-merchant\/tables/, { timeout: 8000 })
  await assertVisible(merchant, '.table-grid', '进入桌台管理')
  await shot(merchant, '11-merchant-tables')

  const a03 = merchant.locator('.table-card', { hasText: 'A03' })
  await a03.locator('.t-btn', { hasText: '结账' }).click()
  await merchant.locator('.uni-modal__btn_primary').click()
  await merchant.waitForTimeout(1000)
  await a03.locator('.t-btn', { hasText: '清台' }).click()
  await merchant.locator('.uni-modal__btn_primary').click()
  await merchant.waitForTimeout(1200)
  await assertText(merchant, '.table-card:has-text("A03")', '空闲', 'A03 已清台')
  await shot(merchant, '12-merchant-cleared')

  // ---------- 先付流程：A05 ----------
  await customer.goto(BASE, { waitUntil: 'networkidle' })
  await customer.locator('.table-chip', { hasText: 'A05' }).click()
  await customer.getByText(/开始点餐 · A05/).click()
  await customer.getByText('开始点餐', { exact: true }).click()
  await customer.waitForURL(/pages\/menu\/menu/, { timeout: 8000 })
  await customer.locator('.cat-item', { hasText: '饮品' }).click()
  await customer.locator('.dish', { hasText: '酸梅汤' }).click()
  await customer.waitForTimeout(400)
  await customer.locator('.cart-action').click()
  await customer.locator('.checkout-btn').click()
  await customer.waitForURL(/pages\/order\/confirm/, { timeout: 8000 })
  await customer.locator('.pay-option', { hasText: '下单先付' }).click()
  await customer.locator('.confirm-btn').click()
  await customer.waitForURL(/pages\/order\/pay/, { timeout: 8000 })
  await assertVisible(customer, '.pay-page', '进入收银台')
  await shot(customer, '13-pay')
  await customer.locator('.pay-btn').click()
  await customer.waitForURL(/pages\/order\/detail/, { timeout: 8000 })
  await assertText(customer, '.info-row:has-text("支付状态") .info-value', '已支付', '先付支付成功')
  await shot(customer, '14-paid-detail')

  // ---------- 服务呼叫 ----------
  await customer.getByText('呼叫服务员', { exact: true }).click()
  await customer.waitForTimeout(800)
  await merchant.locator('.nav-item', { hasText: '服务' }).click()
  await merchant.waitForURL(/pages-merchant\/service/, { timeout: 8000 })
  await assertText(merchant, '.service-page', 'A05', '商家端收到服务呼叫')
  await shot(merchant, '15-merchant-service')
  await merchant.getByText('标记已处理', { exact: true }).first().click()
  await merchant.waitForTimeout(600)
  log('服务呼叫已处理')

  // ---------- 菜品管理 / 设置 ----------
  await merchant.locator('.nav-item', { hasText: '菜品' }).click()
  await merchant.waitForURL(/pages-merchant\/dishes/, { timeout: 8000 })
  await assertVisible(merchant, '.dishes-page', '进入菜品管理')
  await shot(merchant, '16-merchant-dishes')

  await merchant.locator('.head-mini', { hasText: '分类' }).click()
  await merchant.waitForURL(/pages-merchant\/categories/, { timeout: 8000 })
  await shot(merchant, '17-merchant-categories')
  await merchant.locator('.nav-item', { hasText: '工作台' }).click()
  await merchant.waitForURL(/pages-merchant\/dashboard/, { timeout: 8000 })

  // 打开设置
  await merchant.locator('.quick-card', { hasText: '店铺设置' }).click()
  await merchant.waitForURL(/pages-merchant\/settings/, { timeout: 8000 })
  await assertVisible(merchant, '.settings-page', '进入店铺设置')
  await shot(merchant, '18-merchant-settings')

  console.log('\n截图目录:', OUT)
  console.log('控制台错误:', errors.length ? errors : '无')
  console.log('全部冒烟步骤通过 ✅')
} catch (error) {
  console.error('冒烟测试失败:', error)
  try {
    await shot(customer, '99-customer-failure')
    await shot(merchant, '99-merchant-failure')
  } catch {}
  console.log('控制台错误:', errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
