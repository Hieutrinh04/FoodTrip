import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

for (const mobile of [false, true]) test(`cử chỉ nhân vật: vỗ tay, vui mừng và trở lại nghỉ ${mobile ? 'điện thoại giảm chuyển động' : 'máy tính'}`, async ({ page }, testInfo) => {
  test.setTimeout(120000)
  await page.setViewportSize(mobile ? { width: 375, height: 900 } : { width: 800, height: 600 })
  await mockBackend(page)
  await page.addInitScript((mobile) => {
    localStorage.setItem('foodtrip.3d.low', '1')
    localStorage.setItem('ft-motion', mobile ? 'off' : 'on')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
  }, mobile)
  // Keep the real WebGL rig and interaction handlers; omit distant scenery so
  // short gestures remain observable on software GPUs used by the test runner.
  for (const name of ['Surroundings', 'Walkables']) await page.route(`**/src/components/explore3d/${name}.jsx*`, (route) => route.fulfill({ contentType: 'text/javascript', body: 'export default function Scenery(){return null}' }))
  await page.route('**/src/data/landmarks.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nSCENES['chua-mot-cot'] = {...SCENES['chua-mot-cot'], radius: 8, spawn: [0, 0], walls: [], floors: [], rooms: [], decor: [], spots: []};` })
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 45000 })
  await expect(canvas).toHaveAttribute('data-motion', mobile ? 'off' : 'on')
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.frames) >= 8, null, { timeout: 60000 })
  // Record short poses in the page: a slow test driver can receive a click
  // result after the entire gesture, even though it rendered correctly.
  await page.evaluate(() => {
    window.characterPoses = []
    const canvas = document.querySelector('canvas')
    new MutationObserver(() => window.characterPoses.push(canvas.dataset.selfPose)).observe(canvas, { attributes: true, attributeFilter: ['data-self-pose'] })
  })
  for (const [emoji, pose] of [['👏', 'clap'], ['🤩', 'cheer'], ['❤️', 'wave']]) {
    await page.evaluate(() => { window.characterPoses = [] })
    await page.getByRole('button', { name: emoji, exact: true }).click()
    await expect.poll(() => page.evaluate((pose) => window.characterPoses.includes(pose), pose)).toBe(true)
    await expect(canvas).toHaveAttribute('data-self-pose', 'idle')
  }
  await page.screenshot({ path: testInfo.outputPath('visitor-gestures.png') })
  if (!mobile) {
    await page.keyboard.down('KeyS')
    try { await expect(canvas).toHaveAttribute('data-self-pose', 'walk') }
    finally { await page.keyboard.up('KeyS') }
    await expect(canvas).toHaveAttribute('data-self-pose', 'idle')
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  expect(errors).toEqual([])
})
