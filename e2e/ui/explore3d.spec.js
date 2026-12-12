import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('3D: chọn công trình, giữ liên kết và bố cục trên mọi kích thước', async ({ page }, testInfo) => {
  await mockBackend(page)
  await page.goto('/explore?view=3d&city=hanoi&q=pho&o=trang-an')
  const chooser = page.getByRole('combobox', { name: 'Chọn công trình' })
  await expect(chooser).toHaveValue('trang-an')
  await chooser.selectOption('cau-rong')
  await expect(page.locator('#landmark-title')).toHaveText('Cầu Rồng')
  await expect(page.getByRole('complementary', { name: 'Mời đăng nhập FoodTrip' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Trợ lý FoodTrip', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Vào tham quan/ })).toHaveAttribute('href', '/explore/3d/cau-rong')
  expect(new URL(page.url()).searchParams.get('q')).toBe('pho')
  expect(new URL(page.url()).searchParams.get('city')).toBe('hanoi')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const nav = page.getByRole('navigation', { name: 'Các công trình' })
  await expect(nav.getByRole('button', { name: 'Cầu Rồng' })).toBeInViewport()
  await page.getByRole('button', { name: 'Đặt lại góc nhìn' }).click()
  if (testInfo.project.use.viewport.width < 768) {
    const actions = await page.locator('.explore-3d-panel-actions').boundingBox()
    expect(actions.height).toBeLessThan(80)
    await page.getByRole('button', { name: 'Lên lịch đi Đà Nẵng', exact: true }).click({ trial: true })
  }
  await page.screenshot({ path: testInfo.outputPath('selected.png'), fullPage: true })
  await page.keyboard.press('Escape')
  await expect(page.locator('#landmark-title')).toHaveCount(0)
  await expect(chooser).toHaveValue('')
})

test('3D: không có WebGL vẫn đọc được thông tin và mở 360 độ', async ({ page }, testInfo) => {
  await mockBackend(page)
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return /webgl/.test(kind) ? null : original.call(this, kind, ...args)
    }
  })
  await page.goto('/explore?view=3d')
  await expect(page.getByText('Bạn vẫn có thể chọn công trình', { exact: false })).toBeVisible()
  await page.getByRole('combobox', { name: 'Chọn công trình' }).selectOption('chua-mot-cot')
  await expect(page.locator('#landmark-title')).toHaveText('Chùa Một Cột')
  await expect(page.getByRole('link', { name: 'Trước cổng chùa' })).toHaveAttribute('href', /map_action=pano/)
  await expect(page.getByRole('group', { name: 'Điều khiển bản đồ' })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('fallback.png'), fullPage: true })
  await page.getByRole('tab', { name: /Quán ăn & bản đồ/ }).click()
  await expect(page.getByRole('complementary', { name: 'Mời đăng nhập FoodTrip' })).toBeVisible()
})

test('3D: điều khiển camera, phục hồi sau mất WebGL', async ({ page }, testInfo) => {
  test.setTimeout(120000)
  await mockBackend(page)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/explore?view=3d')
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible()
  await expect(page.getByRole('group', { name: 'Điều khiển bản đồ' })).toBeVisible()
  await page.getByRole('button', { name: 'Phóng to', exact: true }).click()
  await page.getByRole('button', { name: 'Thu nhỏ', exact: true }).click()
  await page.getByRole('button', { name: 'Xoay trái', exact: true }).click()
  await page.getByRole('button', { name: 'Xoay phải', exact: true }).click()
  await page.getByRole('button', { name: 'Đặt lại góc nhìn' }).click()
  await page.screenshot({ path: testInfo.outputPath('overview.png'), fullPage: true })
  await canvas.evaluate((el) => el.dispatchEvent(new Event('webglcontextlost', { cancelable: true })))
  await expect(canvas).toHaveCount(0)
  await page.getByRole('button', { name: 'Thử tải lại 3D' }).click()
  await expect(canvas).toBeVisible()
  expect(errors).toEqual([])
})
