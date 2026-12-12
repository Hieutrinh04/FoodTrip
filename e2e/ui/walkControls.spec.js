import { test, expect } from '@playwright/test'
import { stat } from 'node:fs/promises'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off', hasTouch: true })
async function visit(page, mobile = false) {
  await page.setViewportSize(mobile ? { width: 375, height: 900 } : { width: 850, height: 650 })
  await mockBackend(page)
  await page.addInitScript((mobile) => {
    localStorage.setItem('foodtrip.3d.low', '1')
    localStorage.setItem('ft-motion', mobile ? 'on' : 'off')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
  }, mobile)
  if (!mobile) await page.route('**/src/data/landmarks.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nSCENES['chua-mot-cot'].spawn = [-4.5, 11.7];` })
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  await expect(page.locator('canvas')).toHaveAttribute('data-quality', 'smooth')
  return errors
}

test('máy tính: kéo/cuộn camera, đặt lại, chụp ảnh và dừng dựng hình khi ẩn', async ({ page }, testInfo) => {
  test.setTimeout(240000)
  const errors = await visit(page), canvas = page.locator('canvas')
  expect(await canvas.evaluate((el) => el.getContext('webgl2').getContextAttributes().preserveDrawingBuffer)).toBe(false)
  await page.mouse.move(620, 440); await page.mouse.down(); await page.mouse.move(690, 460, { steps: 3 }); await page.mouse.up()
  await expect.poll(async () => Number(await canvas.getAttribute('data-camera-x'))).toBeLessThan(-5)
  await expect(canvas).toHaveAttribute('data-walk-x', '-4.500')
  await expect(canvas).toHaveAttribute('data-walk-z', '11.700')
  const distance = Number(await canvas.getAttribute('data-camera-distance'))
  await page.mouse.wheel(0, 120)
  await expect.poll(async () => Number(await canvas.getAttribute('data-camera-distance'))).toBeGreaterThan(distance + 0.2)
  await page.keyboard.press('KeyR')
  await expect.poll(async () => Number(await canvas.getAttribute('data-camera-distance'))).toBeCloseTo(8.5, 1)
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: /Chụp ảnh lưu niệm/ }).click()
  const download = await downloadEvent, file = testInfo.outputPath('walk-camera-photo.png')
  await download.saveAs(file)
  expect((await stat(file)).size).toBeGreaterThan(12000)
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect(canvas).toHaveAttribute('data-rendering', 'paused')
  const frames = await canvas.getAttribute('data-frames')
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(canvas).toHaveAttribute('data-frames', frames)
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
  await expect(canvas).toHaveAttribute('data-rendering', 'active')
  expect(errors).toEqual([])
})

test('điện thoại: cần điều hướng, chạy/dừng, pinch camera và hủy thao tác khi mất focus', async ({ page }, testInfo) => {
  test.setTimeout(240000)
  const errors = await visit(page, true), canvas = page.locator('canvas')
  await page.getByRole('button', { name: 'Chạy', exact: true }).click()
  await page.getByRole('button', { name: 'Sang phải', exact: true }).hover()
  await page.mouse.down()
  try { await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.walkX) > 0.3, null, { timeout: 45000 }) }
  finally { await page.mouse.up() }
  await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 45000 })
  const x = Number(await canvas.getAttribute('data-walk-x')), distance = Number(await canvas.getAttribute('data-camera-distance'))
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 110, y: 380, id: 1 }, { x: 210, y: 380, id: 2 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 75, y: 380, id: 1 }, { x: 250, y: 380, id: 2 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => Number(await canvas.getAttribute('data-camera-distance'))).toBeLessThan(distance - 0.3)
  expect(Math.abs(Number(await canvas.getAttribute('data-walk-x')) - x)).toBeLessThan(0.05)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.getByRole('button', { name: 'Chạy', exact: true })).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('mobile-joystick-camera.png') })
  expect(errors).toEqual([])
})

test('điện thoại xoay ngang vẫn có điều khiển và không phải cuộn trang', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await mockBackend(page)
  // This checks the page layout; the two tests above exercise the real renderer.
  await page.route('**/src/components/explore3d/PlaceScene.jsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: 'import React from "/node_modules/.vite/deps/react.js"; export default function Scene(){return React.createElement("canvas");}' }))
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.getByRole('group', { name: 'Di chuyển', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Chạy', exact: true })).toBeVisible()
  const box = await page.getByRole('group', { name: 'Di chuyển', exact: true }).boundingBox()
  expect(box.y).toBeGreaterThanOrEqual(73); expect(box.y + box.height).toBeLessThanOrEqual(390)
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(2)
  await page.getByRole('button', { name: 'Không gian', exact: true }).click()
  await page.getByLabel('Chất lượng hình ảnh', { exact: true }).selectOption('sharp')
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('foodtrip.walk.environment')).quality)).toBe('sharp')
})
