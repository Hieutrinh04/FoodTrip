import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off' })
async function setup(page, { mobile = false, stub = false, delayed = false } = {}) {
  await page.setViewportSize(mobile ? { width: 375, height: 900 } : { width: 1280, height: 800 })
  await mockBackend(page)
  await page.addInitScript(({ mobile, delayed }) => {
    localStorage.setItem('foodtrip.3d.low', '1'); localStorage.setItem('ft-motion', mobile ? 'on' : 'off')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
    if (delayed) {
      window.tourWorkers = []; window.tourResponses = 0
      const Native = window.Worker
      window.Worker = class extends Native {
        constructor(...args) { super(...args); this.probe = { terminated: false }; window.tourWorkers.push(this.probe); this.addEventListener('message', () => window.tourResponses++) }
        postMessage(...args) { this.timer = setTimeout(() => super.postMessage(...args), 1600) }
        terminate() { clearTimeout(this.timer); this.probe.terminated = true; super.terminate() }
      }
    }
  }, { mobile, delayed })
  if (stub) await page.route('**/src/components/explore3d/PlaceScene.jsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: 'import React from "/node_modules/.vite/deps/react.js"; export default function Scene(){return React.createElement("canvas", {"data-self-pose":"idle"});}' }))
  if (mobile) await page.route('**/src/data/landmarks.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nSCENES['chua-mot-cot'].spawn = [-4.5, 11.8];` })
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader|props object/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  return errors
}

test('tạm dừng khi đang tìm đường không tự khởi động lại; bỏ qua và thoát hủy worker', async ({ page }) => {
  const errors = await setup(page, { stub: true, delayed: true })
  await page.getByRole('button', { name: /^Bắt đầu tour/ }).click()
  await page.getByRole('button', { name: 'Tạm dừng tự đi', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Tự đi tiếp', exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.tourResponses)).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Tự đi tiếp', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Bỏ qua điểm này', exact: true }).click()
  await expect(page.getByText('Tour · 2/3', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Thoát tour', exact: true }).click()
  expect(await page.evaluate(() => window.tourWorkers.every((worker) => worker.terminated))).toBe(true)
  await expect(page.getByRole('button', { name: /^Bắt đầu tour/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('máy tính: tự đi lên chùa, điều khiển tay ngắt ngay và tiếp tục tới đúng điểm', async ({ page }, testInfo) => {
  test.setTimeout(240000)
  const errors = await setup(page), canvas = page.locator('canvas')
  await page.getByRole('button', { name: 'Chọn điểm: Ban thờ trong chùa', exact: true }).click()
  await page.getByRole('button', { name: 'Tự đi đến đây', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-travel-status', 'walking', { timeout: 45000 })
  await page.keyboard.down('KeyD')
  try { await expect(canvas).toHaveAttribute('data-travel-status', 'paused', { timeout: 30000 }) }
  finally { await page.keyboard.up('KeyD') }
  await expect(page.getByText('Đã chuyển sang điều khiển tay.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Tự đi tiếp', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-travel-status', 'arrived', { timeout: 90000 })
  await expect(page.getByRole('button', { name: /Thắp hương/ })).toBeVisible()
  await expect(canvas).toHaveAttribute('data-effects', '0')
  expect(Number(await canvas.getAttribute('data-walk-y'))).toBeCloseTo(3.4, 1)
  await page.screenshot({ path: testInfo.outputPath('auto-walk-arrived.png') })
  await page.getByRole('button', { name: 'Dừng chỉ dẫn', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-travel-status', '')
  expect(errors).toEqual([])
})

test('điện thoại: tour đủ ba điểm, tạm dừng/tiếp tục và không tự thực hiện tương tác', async ({ page }, testInfo) => {
  test.setTimeout(300000)
  const errors = await setup(page, { mobile: true }), canvas = page.locator('canvas')
  await page.getByRole('button', { name: /Bản đồ nhỏ/ }).click()
  await page.getByRole('button', { name: /^Bắt đầu tour/ }).click()
  await expect(page.getByRole('button', { name: 'Điểm tiếp theo', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Điểm tiếp theo', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-travel-status', 'walking', { timeout: 45000 })
  await page.getByRole('button', { name: 'Tạm dừng tự đi', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-travel-status', 'paused')
  const x = await canvas.getAttribute('data-walk-x')
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(canvas).toHaveAttribute('data-walk-x', x)
  await page.getByRole('button', { name: 'Tự đi tiếp', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-travel-status', 'waiting', { timeout: 90000 })
  await expect(page.getByText('Tour · 2/3', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Điểm tiếp theo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Hoàn tất tour', exact: true })).toBeVisible({ timeout: 90000 })
  await page.getByRole('button', { name: 'Hoàn tất tour', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-travel-status', 'complete')
  await expect(page.getByText('3/3 điểm đã tới', { exact: true })).toBeVisible()
  await expect(canvas).toHaveAttribute('data-effects', '0')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('foodtrip.walk.visited.chua-mot-cot')).length)).toBe(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('mobile-tour-complete.png') })
  await page.getByRole('button', { name: 'Đóng tour', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-travel-status', '')
  expect(errors).toEqual([])
})
