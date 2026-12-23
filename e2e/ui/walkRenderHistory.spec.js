import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off' })

test('a measured scene budget is restored before the first frame on a new Canvas', async ({ page }) => {
  test.setTimeout(180000)
  await mockBackend(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })
    localStorage.setItem('ft-motion', 'off')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
    // Known calibration: this test verifies restoration, not a measured FPS claim.
    sessionStorage.setItem('foodtrip.walk.render-budget.v1', JSON.stringify([['chua-cau/day/clear', { scale: .7, at: Date.now() }]]))
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/explore/3d/chua-cau')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready', 'ready', { timeout: 60000 })
  await expect(canvas).toHaveAttribute('data-entry-dpr', '0.7')
  await canvas.evaluate(element => { window.previousWalkCanvas = element })
  await page.getByRole('link', { name: 'FoodTrip', exact: true }).click()
  await expect(canvas).toHaveCount(0, { timeout: 60000 })
  await page.evaluate(() => { history.pushState(history.state, '', '/explore/3d/chua-cau'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
  await expect(canvas).toHaveAttribute('data-scene-ready', 'ready', { timeout: 60000 })
  expect(await canvas.evaluate(element => element !== window.previousWalkCanvas)).toBe(true)
  expect(Number(await canvas.getAttribute('data-entry-dpr'))).toBeLessThanOrEqual(.7)
  expect(Number(await canvas.getAttribute('data-entry-dpr'))).toBeGreaterThanOrEqual(.55)
  expect(errors).toEqual([])
})
