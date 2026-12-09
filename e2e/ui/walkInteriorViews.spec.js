import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

// Walking and reachability are covered separately. Start visual fixtures inside
// the rooms so a renderer check doesn't have to repeat a long walk on a software GPU.
for (const view of [
  { id: 'cho-ben-thanh', spawn: [3.5, -4], room: 'market' },
  { id: 'trang-an', spawn: [0, -4], room: 'cave' },
  { id: 'ruong-bac-thang-sa-pa', spawn: [0, -12.3], y: 5.4, room: 'house', mobile: true, theme: 'dark' },
]) test(`nội thất hoàn thiện ${view.id}: vật liệu, góc nhìn và mái mở`, async ({ page }, testInfo) => {
  test.setTimeout(120000)
  await page.setViewportSize(view.mobile ? { width: 375, height: 900 } : { width: 900, height: 650 })
  await mockBackend(page, { theme: view.theme ?? 'light' })
  await page.addInitScript(() => localStorage.setItem('foodtrip.3d.low', '1'))
  await page.route('**/src/data/landmarks.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nSCENES[${JSON.stringify(view.id)}].spawn = ${JSON.stringify(view.spawn)};\n` })
  })
  if (view.y != null) await page.route('**/src/lib/walk.js*', async (route) => {
    const response = await route.fetch()
    // Normal entry climbs the stairs. This visual fixture starts on that upper floor.
    await route.fulfill({ response, body: `${await response.text()}\nconst fixtureSpawn = spawnOf; spawnOf = (scene) => ({ ...fixtureSpawn(scene), y: ${view.y} });\n` })
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto(`/explore/3d/${view.id}`)
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-room', view.room, { timeout: 45000 })
  await page.screenshot({ path: testInfo.outputPath(`${view.id}-finished.png`), fullPage: true })
  expect(errors).toEqual([])
})
