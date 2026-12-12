import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

async function atActivity(page, { id, spawn, y = 0, mobile = false, motion = 'off' }) {
  await page.setViewportSize(mobile ? { width: 375, height: 900 } : { width: 800, height: 600 })
  await mockBackend(page)
  await page.addInitScript((motion) => { localStorage.setItem('foodtrip.3d.low', '1'); localStorage.setItem('ft-motion', motion) }, motion)
  await page.route('**/src/data/landmarks.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nSCENES[${JSON.stringify(id)}].spawn = ${JSON.stringify(spawn)};\n` })
  })
  if (y) await page.route('**/src/lib/walk.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nconst fixtureSpawn = spawnOf; spawnOf = (scene) => ({ ...fixtureSpawn(scene), y: ${y} });\n` })
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto(`/explore/3d/${id}`)
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 45000 })
  await expect(page.locator('canvas')).toHaveAttribute('data-motion', motion)
  // Record transient UI feedback even when a software renderer makes frames slow.
  await page.evaluate(() => {
    const probe = window.walkProbe = { busy: false, effects: 0, poses: [], statuses: [] }
    const read = () => {
      const data = document.querySelector('canvas')?.dataset
      probe.effects = Math.max(probe.effects, Number(data?.effects ?? 0))
      if (data?.selfPose && !probe.poses.includes(data.selfPose)) probe.poses.push(data.selfPose)
      if (document.querySelector('button[aria-busy="true"]')) probe.busy = true
      for (const el of document.querySelectorAll('[role="status"]')) if (!probe.statuses.includes(el.textContent)) probe.statuses.push(el.textContent)
    }
    new MutationObserver(read).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy', 'data-effects', 'data-self-pose'] })
    read()
  })
  return errors
}

for (const activity of [
  { id: 'chua-mot-cot', spawn: [0, 1.2], y: 3.4, label: 'Thắp hương', accepted: 'vừa thắp hương', motion: 'off' },
  { id: 'ngo-mon-hue', spawn: [-4, -0.9], y: 4.2, label: 'Đánh trống', accepted: 'vừa đánh trống', motion: 'on' },
]) test(`nhân vật và phản hồi ${activity.label}, không lặp hoạt động khi giữ E`, async ({ page }, testInfo) => {
  test.setTimeout(150000)
  const errors = await atActivity(page, activity)
  await page.screenshot({ path: testInfo.outputPath(`${activity.id}-character.png`), fullPage: true })
  await page.getByRole('button', { name: new RegExp(activity.label) }).click()
  await page.waitForFunction((accepted) => window.walkProbe.busy && window.walkProbe.statuses.some((text) => text.includes(accepted)), activity.accepted)
  await page.evaluate(() => {
    for (let i = 0; i < 20; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE', repeat: true, bubbles: true }))
  })
  await expect.poll(() => page.evaluate(() => window.walkProbe.effects)).toBe(1)
  expect(errors).toEqual([])
})

test('điện thoại: bật chạy, dừng điều khiển và thả đèn có phản hồi', async ({ page }, testInfo) => {
  test.setTimeout(150000)
  const errors = await atActivity(page, { id: 'trang-an', spawn: [-5, 20.1], y: 0.4, mobile: true, motion: 'on' })
  await page.getByRole('button', { name: /Thả đèn hoa đăng/ }).click()
  await page.waitForFunction(() => window.walkProbe.busy && window.walkProbe.statuses.some((text) => text.includes('vừa thả đèn')))
  await expect.poll(() => page.evaluate(() => window.walkProbe.effects)).toBe(1)
  const run = page.getByRole('button', { name: 'Chạy', exact: true })
  await run.click()
  await expect(run).toHaveAttribute('aria-pressed', 'true')
  const right = page.getByRole('button', { name: 'Sang phải', exact: true })
  await right.hover()
  await page.mouse.down()
  try {
    await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.walkX) > -4.55, null, { timeout: 45000 })
  } finally { await page.mouse.up() }
  await page.waitForFunction(() => window.walkProbe.poses.includes('run'))
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 30000 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('mobile-visitor-lantern.png'), fullPage: true })
  expect(errors).toEqual([])
})
