import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { LANDMARKS } from '../../src/data/landmarks.js'

test('các mô hình công trình và cảnh quan dựng đầy đủ, không có lỗi WebGL', async ({ page }, testInfo) => {
  test.setTimeout(360000)
  await mockBackend(page)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /THREE|WebGL|shader|BufferGeometry/.test(message.text())) errors.push(message.text())
  })
  await page.goto('/explore?view=3d')
  await expect(page.locator('canvas')).toBeVisible()
  const chooser = page.getByRole('combobox', { name: 'Chọn công trình' })
  for (const landmark of LANDMARKS) {
    await chooser.selectOption(landmark.id)
    await expect(page.locator('#landmark-title')).toHaveText(landmark.name.vi)
    await page.getByRole('button', { name: 'Đặt lại góc nhìn' }).click()
    if (['chua-mot-cot', 'cau-rong', 'trang-an', 'ruong-bac-thang-sa-pa'].includes(landmark.id)) {
      await page.screenshot({ path: testInfo.outputPath(`${landmark.id}.png`), fullPage: true })
    }
    await expect(page.locator('canvas')).toBeVisible()
  }
  expect(errors).toEqual([])
})

test('mô hình nâng cấp trong chế độ đi tham quan vẫn dựng và di chuyển được', async ({ page }, testInfo) => {
  test.setTimeout(360000)
  await mockBackend(page)
  await page.addInitScript(() => localStorage.setItem('foodtrip.3d.low', '1'))
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  for (const id of ['ngo-mon-hue', 'trang-an', 'ruong-bac-thang-sa-pa']) {
    await page.goto(`/explore/3d/${id}`)
    await expect(page.locator('canvas')).toBeVisible({ timeout: 45000 })
    // Wait for scene geometry and its batched materials to finish a rendered frame.
    await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.calls) > 0, null, { timeout: 45000 })
    await page.keyboard.down('ArrowUp')
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.keyboard.up('ArrowUp')
    await page.screenshot({ path: testInfo.outputPath(`walk-${id}.png`), fullPage: true })
  }
  expect(errors).toEqual([])
})

test('cảnh quan 3D ở chế độ tối trên điện thoại giữ được vật liệu và điều khiển', async ({ page }, testInfo) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 375, height: 900 })
  await mockBackend(page, { theme: 'dark' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/explore?view=3d&o=ruong-bac-thang-sa-pa')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Đặt lại góc nhìn' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('mobile-dark-sapa.png'), fullPage: true })
  expect(errors).toEqual([])
})
