import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BASE = process.env.BASE_URL || 'http://localhost:5173/'
const OUT = process.env.SHOT_DIR || path.join(os.tmpdir(), 'orders-shots')
fs.mkdirSync(OUT, { recursive: true })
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

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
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

async function open(path) {
  await page.goto(`${BASE}#${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
}

try {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await open('/pages-merchant/dishes/dishes')
  await page.locator('.dish-card', { hasText: '招牌红烧肉' }).locator('.a-btn', { hasText: '编辑' }).click()
  await page.waitForURL(/dish-edit/, { timeout: 8000 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${OUT}/30-dish-edit.png`, fullPage: true })
  await page.locator('.field-row input').first().fill('39')
  await page.locator('.save-btn').click()
  await page.waitForURL(/pages-merchant\/dishes/, { timeout: 8000 })
  await page.waitForTimeout(900)
  const priceText = await page.locator('.dish-card', { hasText: '招牌红烧肉' }).locator('.dish-price').innerText()
  if (!priceText.includes('39')) throw new Error(`菜品价格未保存: ${priceText}`)
  console.log('✔ 菜品编辑保存成功')

  await page.locator('.dish-card', { hasText: '招牌红烧肉' }).locator('.a-btn', { hasText: '标记售罄' }).click()
  await page.waitForTimeout(500)
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.locator('.table-chip', { hasText: 'A01' }).click()
  await page.getByText(/开始点餐 · A01/).click()
  await page.getByText('开始点餐', { exact: true }).click()
  await page.waitForURL(/pages\/menu\/menu/, { timeout: 8000 })
  await page.waitForTimeout(600)
  const soldOut = await page
    .locator('.dish', { hasText: '招牌红烧肉' })
    .locator('.sold-out')
    .count()
  if (!soldOut) throw new Error('顾客端未显示售罄状态')
  console.log('✔ 售罄状态同步到顾客端')

  await open('/pages-merchant/categories/categories')
  await page.locator('.add-row input').nth(0).fill('🍰')
  await page.locator('.add-row input').nth(1).fill('甜品')
  const beforeCategoryCount = await page.locator('.category-row').count()
  await page.locator('.add-btn').click()
  await page.waitForTimeout(800)
  const afterCategoryCount = await page.locator('.category-row').count()
  if (afterCategoryCount !== beforeCategoryCount + 1) {
    throw new Error(`分类添加失败: ${beforeCategoryCount} -> ${afterCategoryCount}`)
  }
  console.log('✔ 分类添加成功')
  await page.locator('.category-row').last().locator('.row-delete').click()
  await page.locator('.uni-modal__btn_primary').click()
  await page.waitForTimeout(700)
  if ((await page.locator('.category-row').count()) !== beforeCategoryCount) {
    throw new Error('分类删除失败')
  }
  console.log('✔ 分类删除成功')

  const firstBefore = await page.locator('.category-row').nth(0).locator('input').nth(1).inputValue()
  const secondBefore = await page.locator('.category-row').nth(1).locator('input').nth(1).inputValue()
  await page.locator('.category-row').nth(0).locator('.order-btn').nth(1).click()
  await page.waitForTimeout(500)
  const firstAfter = await page.locator('.category-row').nth(0).locator('input').nth(1).inputValue()
  if (firstAfter !== secondBefore) {
    throw new Error(`分类排序失败: ${firstBefore}/${secondBefore} -> ${firstAfter}`)
  }
  await page.locator('.category-row').nth(1).locator('.order-btn').nth(0).click()
  await page.waitForTimeout(500)
  const restoredName = await page.locator('.category-row').nth(0).locator('input').nth(1).inputValue()
  if (restoredName !== firstBefore) throw new Error('分类排序恢复失败')
  console.log('✔ 分类排序成功')

  await open('/pages-merchant/settings/settings')
  await page.locator('.add-table-row input').nth(0).fill('C01')
  await page.locator('.add-table-row input').nth(1).fill('6')
  await page.locator('.add-table-row input').nth(2).fill('包间')
  await page.locator('.add-table-btn').click()
  await page.locator('.table-row', { hasText: 'C01' }).waitFor({ state: 'visible', timeout: 5000 })
  console.log('✔ 桌台添加成功')

  // 编辑空闲桌台：改桌号 / 座位 / 区域
  await page.locator('.table-row', { hasText: 'C01' }).locator('.table-edit').click()
  await page.locator('.table-row.editing .edit-no input').fill('C02')
  await page.locator('.table-row.editing .edit-seats input').fill('6')
  await page.locator('.table-row.editing .edit-zone input').fill('包间')
  await page.locator('.table-row.editing .table-save').click()
  await page.waitForTimeout(800)
  await page.locator('.table-row', { hasText: 'C02' }).waitFor({ state: 'visible', timeout: 5000 })
  const editedMeta = await page.locator('.table-row', { hasText: 'C02' }).innerText()
  if (!editedMeta.includes('6 人') || !editedMeta.includes('包间')) {
    throw new Error(`桌台编辑未保存: ${editedMeta}`)
  }
  console.log('✔ 桌台编辑成功（桌号 / 座位 / 区域）')

  // 使用中的桌台不允许改桌号
  await page.locator('.table-row', { hasText: 'A02' }).locator('.table-edit').click()
  await page.locator('.table-row.editing .edit-no input').fill('A29')
  await page.locator('.table-row.editing .table-save').click()
  await page.waitForTimeout(500)
  if (!(await page.getByText('该桌台正在使用，请先清台再修改桌号').count())) {
    throw new Error('使用中桌台改桌号未被阻止')
  }
  await page.locator('.table-row.editing .table-cancel').click()
  await page.waitForTimeout(300)
  if (!(await page.locator('.table-row', { hasText: 'A02' }).count())) {
    throw new Error('取消编辑后桌台数据异常')
  }
  console.log('✔ 使用中桌台改桌号被正确阻止')

  await page.locator('.table-row', { hasText: 'C02' }).locator('.table-delete').click()
  await page.locator('.uni-modal__btn_primary').click()
  await page.waitForTimeout(600)
  if (await page.locator('.table-row', { hasText: 'C02' }).count()) {
    throw new Error('桌台删除失败')
  }
  console.log('✔ 桌台删除成功')

  await page.locator('.field input').first().fill('小满食堂测试')
  await page.locator('.save-btn').click()
  await page.waitForTimeout(800)
  await open('/pages-merchant/dashboard/dashboard')
  const title = await page.locator('.title').innerText()
  if (!title.includes('小满食堂测试')) throw new Error(`店铺名未保存: ${title}`)
  console.log('✔ 店铺设置保存成功')

  // 使用应用内「重置演示数据」恢复种子，验证被修改的菜品也会还原
  await open('/pages-merchant/settings/settings')
  await page.locator('.danger-btn').click()
  await page.locator('.uni-modal__btn_primary').click()
  await page.waitForTimeout(1600)
  await open('/pages-merchant/dishes/dishes')
  const priceAfterReset = await page
    .locator('.dish-card', { hasText: '招牌红烧肉' })
    .locator('.dish-price')
    .innerText()
  if (!priceAfterReset.includes('38')) {
    throw new Error(`重置后菜品价格未恢复: ${priceAfterReset}`)
  }
  const soldOutAfterReset = await page
    .locator('.dish-card', { hasText: '招牌红烧肉' })
    .locator('.tag--warning')
    .count()
  if (soldOutAfterReset) throw new Error('重置后售罄状态未恢复')
  await open('/pages-merchant/dashboard/dashboard')
  const restored = await page.locator('.title').innerText()
  if (!restored.includes('小满食堂')) throw new Error('重置后未恢复店铺名称')
  console.log('✔ 应用内重置成功（菜品价格 / 售罄 / 店铺名称已还原）')

  console.log('控制台错误:', errors.length ? errors : '无')
  console.log('后台管理冒烟通过 ✅')
} catch (error) {
  console.error('后台管理冒烟失败:', error)
  await page.screenshot({ path: `${OUT}/99-admin-failure.png`, fullPage: true })
  console.log('控制台错误:', errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
