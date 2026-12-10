import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off', isMobile: true, hasTouch: true })

test('giữ giao diện hoạt động khi chờ shader và bỏ qua kết quả nếu đã rời cảnh', async ({ page }) => {
  test.setTimeout(90000)
  await mockBackend(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
  })
  await page.route('**/src/lib/warmWalkShaders.js*', (route) => route.fulfill({ contentType: 'text/javascript', body: `
    export function warmWalkShaders() {
      window.warmupStarted = true;
      return new Promise(resolve => { window.finishWarmup = resolve });
    }` }))
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/explore/3d/chua-mot-cot')
  await expect.poll(() => page.evaluate(() => window.warmupStarted), { timeout: 60000 }).toBe(true)
  await expect(page.locator('canvas')).toHaveAttribute('data-scene-ready', 'loading')
  await expect(page.getByText('Đang dựng khung cảnh…', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'FoodTrip', exact: true }).click()
  await expect(page.locator('canvas')).toHaveCount(0, { timeout: 30000 })
  await page.evaluate(async () => { window.finishWarmup(); await new Promise(requestAnimationFrame) })
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('canvas')).toHaveCount(0)
  expect(errors).toEqual([])
})
