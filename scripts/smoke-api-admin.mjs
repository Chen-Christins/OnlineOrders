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
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text())
})

async function login() {
  await page.goto(`${BASE}#/pages-merchant/dashboard/dashboard`, {
    waitUntil: 'networkidle',
  })
  await page.waitForURL(/pages-merchant\/login/, { timeout: 10000 })
  await page.locator('.login-card input').nth(0).fill('admin')
  await page.locator('.login-card input').nth(1).fill('admin123')
  await page.locator('.login-btn').click()
  await page.waitForURL(/pages-merchant\/dashboard/, { timeout: 15000 })
  await page.waitForTimeout(1000)
}

try {
  await login()
  console.log('✔ 登录')

  // 菜品编辑
  await page.locator('.nav-item', { hasText: '菜品' }).click()
  await page.waitForURL(/pages-merchant\/dishes/, { timeout: 10000 })
  await page.waitForTimeout(1200)
  await page
    .locator('.dish-card', { hasText: '招牌红烧肉' })
    .locator('.a-btn', { hasText: '编辑' })
    .click()
  await page.waitForURL(/dish-edit/, { timeout: 10000 })
  await page.waitForTimeout(800)
  await page.locator('.field-row input').first().fill('39')
  await page.locator('.save-btn').click()
  await page.waitForURL(/pages-merchant\/dishes/, { timeout: 10000 })
  await page.waitForTimeout(1200)
  let price = await page
    .locator('.dish-card', { hasText: '招牌红烧肉' })
    .locator('.dish-price')
    .innerText()
  if (!price.includes('39')) throw new Error(`菜品价格未保存: ${price}`)

  await page
    .locator('.dish-card', { hasText: '招牌红烧肉' })
    .locator('.a-btn', { hasText: '编辑' })
    .click()
  await page.waitForURL(/dish-edit/, { timeout: 10000 })
  await page.waitForTimeout(800)
  await page.locator('.field-row input').first().fill('38')
  await page.locator('.save-btn').click()
  await page.waitForURL(/pages-merchant\/dishes/, { timeout: 10000 })
  await page.waitForTimeout(1000)
  console.log('✔ 菜品编辑经 API 保存并还原')

  // 分类
  await page.locator('.head-mini', { hasText: '分类' }).click()
  await page.waitForURL(/pages-merchant\/categories/, { timeout: 10000 })
  await page.waitForTimeout(1000)
  const before = await page.locator('.category-row').count()
  await page.locator('.add-row input').nth(0).fill('🍰')
  await page.locator('.add-row input').nth(1).fill('测试分类')
  await page.locator('.add-btn').click()
  await page.waitForTimeout(1200)
  if ((await page.locator('.category-row').count()) !== before + 1) {
    throw new Error('分类添加失败')
  }
  await page.locator('.category-row').last().locator('.row-delete').click()
  await page.locator('.uni-modal__btn_primary').click()
  await page.waitForTimeout(1200)
  if ((await page.locator('.category-row').count()) !== before) {
    throw new Error('分类删除失败')
  }
  console.log('✔ 分类增删经 API 成功')

  // 桌台
  const tableNo = `T${Math.floor(100 + Math.random() * 900)}`
  await page.goto(`${BASE}#/pages-merchant/settings/settings`, {
    waitUntil: 'networkidle',
  })
  await page.waitForTimeout(1200)
  await page.locator('.add-table-row input').nth(0).fill(tableNo)
  await page.locator('.add-table-row input').nth(1).fill('6')
  await page.locator('.add-table-row input').nth(2).fill('包间')
  await page.locator('.add-table-btn').click()
  await page.waitForTimeout(1500)
  await page.locator('.table-row', { hasText: tableNo }).waitFor({
    state: 'visible',
    timeout: 20000,
  })
  await page.locator('.table-row', { hasText: tableNo }).locator('.table-edit').click()
  await page.locator('.table-row.editing .edit-no input').fill(`${tableNo}X`)
  await page.locator('.table-row.editing .edit-seats input').fill('8')
  await page.locator('.table-row.editing .table-save').click()
  await page.waitForTimeout(1200)
  if (!(await page.locator('.table-row', { hasText: `${tableNo}X` }).count())) {
    throw new Error('桌台编辑失败')
  }
  await page.locator('.table-row', { hasText: `${tableNo}X` }).locator('.table-delete').click()
  await page.locator('.uni-modal__btn_primary').click()
  await page.waitForTimeout(1200)
  if (await page.locator('.table-row', { hasText: `${tableNo}X` }).count()) {
    throw new Error('桌台删除失败')
  }
  console.log('✔ 桌台增删改经 API 成功')

  // 退出登录
  await page.getByText('退出登录', { exact: true }).click()
  await page.waitForURL(/pages-merchant\/login/, { timeout: 10000 })
  console.log('✔ 退出登录成功')

  console.log('控制台错误:', errors.length ? errors : '无')
  console.log('API 商家管理冒烟通过 ✅')
} catch (error) {
  console.error('API 商家管理冒烟失败:', error)
  console.log('控制台错误:', errors)
  await page.screenshot({
    path: '/var/folders/pj/sv4vcqwx02727pn_x0_v69z40000gn/T/orders-shots/api-admin-failure.png',
    fullPage: true,
  })
  process.exitCode = 1
} finally {
  await browser.close()
}
