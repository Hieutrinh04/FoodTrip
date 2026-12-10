import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { SCENES } from '../../src/data/landmarks.js'

test.use({ trace: 'off', isMobile: true, hasTouch: true })

test('đổi địa điểm dùng một Canvas, đặt lại điều khiển và dọn tài nguyên cảnh trước', async ({ page }, testInfo) => {
  test.setTimeout(300000)
  await mockBackend(page)
  await page.addInitScript(() => {
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
    localStorage.setItem('ft-motion', 'off')
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })
    const NativeWorker = window.Worker
    window.routeWorkers = []
    window.Worker = class extends NativeWorker {
      constructor(...args) { super(...args); this.probe = { terminated: false }; window.routeWorkers.push(this.probe) }
      terminate() { this.probe.terminated = true; super.terminate() }
    }
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-place-id', 'chua-mot-cot', { timeout: 60000 })
  await expect(canvas).toHaveAttribute('data-scene-ready', 'ready')
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.geos) > 0, null, { timeout: 45000 })
  const initial = await canvas.evaluate((element) => { window.originalWalkCanvas = element; return { geos: Number(element.dataset.geos), textures: Number(element.dataset.textures) } })
  await page.getByRole('button', { name: /Bản đồ nhỏ/ }).click()
  await page.getByRole('button', { name: 'Chọn điểm: Ban thờ trong chùa', exact: true }).click()
  await page.getByRole('button', { name: 'Tự đi đến đây', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.routeWorkers.length)).toBeGreaterThan(0)
  const reports = []
  for (const id of ['cho-ben-thanh', 'chua-cau', 'chua-mot-cot']) {
    await page.getByLabel('Địa điểm tham quan', { exact: true }).selectOption(id)
    await expect(page).toHaveURL(new RegExp(`/explore/3d/${id}$`))
    await expect(canvas).toHaveAttribute('data-place-id', id, { timeout: 60000 })
    await expect(canvas).toHaveAttribute('data-scene-ready', 'ready', { timeout: 45000 })
    await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 45000 })
    expect(await canvas.evaluate((element) => element === window.originalWalkCanvas)).toBe(true)
    await expect(canvas).toHaveCount(1)
    expect(Number(await canvas.getAttribute('data-walk-z'))).toBeCloseTo(SCENES[id].spawn[1], 1)
    expect(await page.evaluate(() => window.routeWorkers.every((worker) => worker.terminated))).toBe(true)
    await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.geos) > 0, null, { timeout: 45000 })
    reports.push(await canvas.evaluate((element) => ({ id: element.dataset.placeId, geos: Number(element.dataset.geos), textures: Number(element.dataset.textures) })))
  }
  const last = reports.at(-1)
  expect(last.geos).toBeLessThanOrEqual(initial.geos + 30)
  expect(last.textures).toBeLessThanOrEqual(initial.textures + 8)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('switched-back.png') })
  await testInfo.attach('gpu-resources', { body: JSON.stringify({ initial, reports }), contentType: 'application/json' })
  // The new room's loss listener must still work on the persistent Canvas.
  await canvas.evaluate((element) => element.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  await expect(page.getByRole('heading', { name: 'Chưa thể mở cảnh tham quan 3D' })).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Thử lại 3D', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-place-id', 'chua-mot-cot', { timeout: 60000 })
  await expect(canvas).toHaveAttribute('data-scene-ready', 'ready')
  expect(errors).toEqual([])
})
