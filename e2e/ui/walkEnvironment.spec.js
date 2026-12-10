import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off' })

async function visit(page, { mobile = false, motion = 'on', period = 'sunset' } = {}) {
  await page.setViewportSize(mobile ? { width: 375, height: 900 } : { width: 850, height: 680 })
  await mockBackend(page)
  await page.addInitScript(({ motion, period }) => {
    localStorage.setItem('foodtrip.3d.low', '1'); localStorage.setItem('ft-motion', motion)
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ weather: 'rain', period, volume: 0.4 }))
    window.audioProbe = []
    const NativeAudioContext = window.AudioContext
    window.AudioContext = class extends NativeAudioContext {
      constructor(...args) { super(...args); window.audioProbe.push(this); this.probeGains = [] }
      createGain() { const gain = super.createGain(); this.probeGains.push(gain); return gain }
    }
  }, { motion, period })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  await expect(page.locator('canvas')).toHaveAttribute('data-period', period)
  await expect(page.locator('canvas')).toHaveAttribute('data-weather', 'rain')
  await expect(page.locator('canvas')).toHaveAttribute('data-precipitation', motion === 'on' ? 'on' : 'off')
  expect(await page.evaluate(() => window.audioProbe.length)).toBe(0)
  await page.getByRole('button', { name: 'Không gian', exact: true }).click()
  return errors
}

test('mưa hoàng hôn, âm thanh tự chọn và giải phóng audio khi rời tham quan', async ({ page }, testInfo) => {
  test.setTimeout(360000)
  const errors = await visit(page)
  await page.getByRole('button', { name: 'Bật âm thanh', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Tắt âm thanh', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => page.evaluate(() => window.audioProbe[0]?.state)).toBe('running')
  await expect.poll(() => page.evaluate(() => window.audioProbe[0]?.probeGains[0]?.gain.value)).toBeGreaterThan(0)
  await page.getByRole('slider', { name: /Âm lượng môi trường/ }).fill('25')
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('foodtrip.walk.environment')).volume)).toBe(0.25)
  await page.getByRole('button', { name: 'Tắt âm thanh', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.audioProbe[0]?.state)).toBe('suspended')
  await page.locator('#walk-environment').getByRole('button', { name: '×', exact: true }).click()
  await page.screenshot({ path: testInfo.outputPath('sunset-rain.png') })
  expect(errors).toEqual([])
  // A normal in-app route change exercises cleanup without loading another WebGL map.
  await page.getByRole('link', { name: 'FoodTrip', exact: true }).click()
  // React keeps the old scene visible while the destination route loads.
  await expect(page.locator('canvas')).toHaveCount(0, { timeout: 60000 })
  await expect.poll(() => page.evaluate(() => window.audioProbe[0]?.state)).toBe('closed')
})

test('điện thoại: đêm, sương và giảm chuyển động, lưu lựa chọn thời tiết', async ({ page }, testInfo) => {
  test.setTimeout(240000)
  const errors = await visit(page, { mobile: true, motion: 'off', period: 'night' })
  await expect(page.getByText('Đang giảm chuyển động:', { exact: false })).toBeVisible()
  await page.getByLabel('Thời tiết', { exact: true }).selectOption('mist')
  await expect(page.locator('canvas')).toHaveAttribute('data-weather', 'mist')
  await expect(page.locator('canvas')).toHaveAttribute('data-precipitation', 'off')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('foodtrip.walk.environment')).weather)).toBe('mist')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('mobile-night-atmosphere.png') })
  await page.getByLabel('Thời tiết', { exact: true }).selectOption('clear')
  await page.locator('#walk-environment').getByRole('button', { name: '×', exact: true }).click()
  await page.mouse.move(180, 430); await page.mouse.down(); await page.mouse.move(180, 350, { steps: 4 }); await page.mouse.up()
  const frames = Number(await page.locator('canvas').getAttribute('data-frames'))
  await expect.poll(async () => Number(await page.locator('canvas').getAttribute('data-frames')), { timeout: 45000 }).toBeGreaterThan(frames + 1)
  await page.screenshot({ path: testInfo.outputPath('mobile-night-stars.png') })
  expect(errors).toEqual([])
})

test('Web Audio tạo tín hiệu hữu hạn, có tiếng và fade âm lượng về im lặng', async ({ page }) => {
  await mockBackend(page)
  // No WebGL scene is needed to validate the actual browser audio graph.
  await page.goto('/login')
  const result = await page.evaluate(async () => {
    const { WalkAudio } = await import('/src/lib/walkAudio.js')
    const context = new OfflineAudioContext(1, 48000 * 3, 48000), audio = new WalkAudio(context)
    context.suspend(1).then(() => { audio.master.gain.setTargetAtTime(0, 1, 0.05); context.resume() })
    const rendered = context.startRendering()
    audio.update({ id: 'trang-an', weather: 'rain', volume: 0.45, night: false, sheltered: false })
    audio.activity('drum')
    const buffer = await rendered, values = buffer.getChannelData(0)
    const rms = (a, b) => Math.sqrt(values.slice(a, b).reduce((sum, value) => sum + value * value, 0) / (b - a))
    return { finite: values.every(Number.isFinite), start: rms(12000, 36000), end: rms(120000, 144000) }
  })
  expect(result.finite).toBe(true); expect(result.start).toBeGreaterThan(0.001); expect(result.end).toBeLessThan(0.0001)
})

test('audio lifecycle khi rời trang, không cần chờ WebGL', async ({ page }) => {
  await mockBackend(page)
  await page.addInitScript(() => {
    window.audioProbe = []
    const Native = window.AudioContext
    window.AudioContext = class extends Native {
      constructor(...args) { super(...args); window.audioProbe.push(this) }
    }
  })
  await page.route('**/src/components/explore3d/PlaceScene.jsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: 'import React from "/node_modules/.vite/deps/react.js"; export default function PlaceScene({period}){return React.createElement("canvas", {"data-period":period});}' }))
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.locator('canvas')).toHaveAttribute('data-period', 'day')
  await page.getByRole('button', { name: 'Đổi giao diện sáng / tối', exact: true }).click()
  await expect(page.locator('canvas')).toHaveAttribute('data-period', 'night')
  await page.getByRole('button', { name: 'Không gian', exact: true }).click()
  await page.getByRole('button', { name: 'Bật âm thanh', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Tắt âm thanh', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Tắt âm thanh', exact: true }).click()
  await page.getByRole('link', { name: 'FoodTrip', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.audioProbe.map((c) => c.state))).toEqual(['closed'])
})

test('âm thanh stereo có hướng nghe rõ và không tạo mẫu lỗi hoặc clipping', async ({ page }) => {
  await mockBackend(page)
  await page.goto('/login')
  const result = await page.evaluate(async () => {
    const { WalkAudio } = await import('/src/lib/walkAudio.js')
    const context = new OfflineAudioContext(2, 48000 * 2, 48000), audio = new WalkAudio(context)
    const rendered = context.startRendering()
    audio.master.gain.value = 0.6
    audio.activity('flute', 1, 0.8)
    const buffer = await rendered
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
    return { energy: channels.map((values) => values.reduce((sum, value) => sum + value * value, 0)),
      valid: channels.every((values) => values.every((value) => Number.isFinite(value) && Math.abs(value) <= 1)) }
  })
  expect(result.valid).toBe(true)
  expect(result.energy[1]).toBeGreaterThan(0)
  expect(result.energy[1]).toBeGreaterThan(result.energy[0] * 5)
})
