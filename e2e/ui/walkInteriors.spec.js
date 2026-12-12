import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const visits = [
  { id: 'chua-mot-cot', room: 'shrine', z: 1.25 },
  { id: 'cho-ben-thanh', room: 'market', z: -4, x: 3.5 },
  { id: 'trang-an', room: 'cave', z: -4 },
  { id: 'ruong-bac-thang-sa-pa', room: 'house', z: -12.2, mobile: true, theme: 'dark' },
]

for (const visit of visits) test(`đi vào nội thất ${visit.id}, mái mở và vật liệu dựng đủ`, async ({ page }, testInfo) => {
  test.setTimeout(240000)
  await page.setViewportSize(visit.mobile ? { width: 375, height: 900 } : { width: 900, height: 650 })
  await mockBackend(page, { theme: visit.theme ?? 'light' })
  // Exercise the existing light profile used on devices with a smaller GPU.
  await page.addInitScript(() => localStorage.setItem('foodtrip.3d.low', '1'))
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto(`/explore/3d/${visit.id}`)
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible({ timeout: 45000 })
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.calls) > 0, null, { timeout: 45000 })
  await page.keyboard.down('ArrowUp')
  await page.keyboard.down('Shift')
  try {
    await page.waitForFunction((target) => {
      const data = document.querySelector('canvas')?.dataset
      return data?.walkZ != null && Number(data.walkZ) < target
    }, visit.z, { timeout: 120000 })
  } finally { await page.keyboard.up('ArrowUp'); await page.keyboard.up('Shift') }
  if (visit.x) {
    await page.keyboard.down('ArrowRight')
    await page.keyboard.down('Shift')
    try {
      await page.waitForFunction((x) => Number(document.querySelector('canvas')?.dataset.walkX) > x, visit.x, { timeout: 60000 })
    } finally { await page.keyboard.up('ArrowRight'); await page.keyboard.up('Shift') }
  }
  await expect(canvas).toHaveAttribute('data-room', visit.room)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath(`${visit.id}-interior.png`), fullPage: true })
  expect(errors).toEqual([])
})
