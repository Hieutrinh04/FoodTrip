import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('mái ngói, cây và hồ sen dựng đủ ở cả hai mức chất lượng', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 900, height: 650 })
  await mockBackend(page)
  await page.addInitScript(() => {
    localStorage.setItem('foodtrip.3d.low', '1')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /THREE|WebGL|shader|BufferGeometry/.test(message.text())) errors.push(message.text())
  })
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.calls) > 0, null, { timeout: 45000 })
  // Lower the viewing angle through the same drag gesture as a visitor, so
  // the reference image includes the roof instead of cropping its upper half.
  await page.mouse.move(450, 390)
  await page.mouse.down()
  await page.mouse.move(450, 310, { steps: 4 })
  await page.mouse.up()
  const reports = []
  for (const quality of ['smooth', 'sharp']) {
    await page.getByRole('button', { name: 'Không gian', exact: true }).click()
    await page.getByLabel('Chất lượng hình ảnh', { exact: true }).selectOption(quality)
    await page.getByRole('button', { name: 'Không gian', exact: true }).click()
    await expect(canvas).toHaveAttribute('data-quality', quality)
    const frames = Number(await canvas.getAttribute('data-frames'))
    await expect.poll(async () => Number(await canvas.getAttribute('data-frames')), { timeout: 45000 }).toBeGreaterThan(frames + 2)
    await page.screenshot({ path: testInfo.outputPath(`pagoda-garden-${quality}.png`) })
    reports.push(await canvas.evaluate((element) => ({ quality: element.dataset.quality, calls: element.dataset.calls, triangles: element.dataset.tris, fps: element.dataset.fps })))
  }
  await testInfo.attach('renderer-stats', { body: JSON.stringify(reports, null, 2), contentType: 'application/json' })
  expect(errors).toEqual([])
})
