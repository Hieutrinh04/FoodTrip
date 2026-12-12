import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off', isMobile: true, hasTouch: true })

test('điện thoại yếu: giữ cảnh và điều khiển khi đổi mức chất lượng nhiều lần', async ({ page }, testInfo) => {
  test.setTimeout(240000)
  await mockBackend(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 })
    localStorage.setItem('ft-motion', 'on')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'auto' }))
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader|BufferGeometry/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  await expect(canvas).toHaveAttribute('data-quality', 'smooth')
  await expect.poll(async () => Number(await canvas.getAttribute('data-fleet-parts')), { timeout: 45000 }).toBeGreaterThan(0)
  expect(await canvas.evaluate((element) => element.width / element.clientWidth)).toBeLessThanOrEqual(0.86)
  const z = Number(await canvas.getAttribute('data-walk-z'))
  const stick = page.getByRole('group', { name: 'Di chuyển' })
  const box = await stick.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 15)
  try { await expect.poll(async () => Math.abs(Number(await canvas.getAttribute('data-walk-z')) - z), { timeout: 30000 }).toBeGreaterThan(0.1) }
  finally { await page.mouse.up() }
  await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 30000 })
  for (const quality of ['sharp', 'smooth', 'sharp', 'smooth']) {
    await page.getByRole('button', { name: 'Không gian', exact: true }).click()
    await page.getByLabel('Chất lượng hình ảnh', { exact: true }).selectOption(quality)
    await page.getByRole('button', { name: 'Không gian', exact: true }).click()
    await expect(canvas).toHaveAttribute('data-quality', quality)
    const batches = expect.poll(async () => Number(await canvas.getAttribute('data-fleet-batches')), { timeout: 45000 })
    if (quality === 'sharp') await batches.toBe(0)
    else await batches.toBeGreaterThan(0)
  }
  await page.screenshot({ path: testInfo.outputPath('weak-phone-smooth.png') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

test('thuyền trong cảnh sông núi vẫn dựng và chuyển động ở chế độ mượt', async ({ page }, testInfo) => {
  test.setTimeout(150000)
  await mockBackend(page)
  await page.addInitScript(() => {
    localStorage.setItem('ft-motion', 'on')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'sunset', weather: 'mist', quality: 'smooth' }))
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/trang-an')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  await expect.poll(async () => Number(await canvas.getAttribute('data-fleet-parts')), { timeout: 45000 }).toBeGreaterThan(0)
  const frames = Number(await canvas.getAttribute('data-frames'))
  await expect.poll(async () => Number(await canvas.getAttribute('data-frames')), { timeout: 30000 }).toBeGreaterThan(frames + 3)
  await page.screenshot({ path: testInfo.outputPath('river-fleet-smooth.png') })
  expect(errors).toEqual([])
})
