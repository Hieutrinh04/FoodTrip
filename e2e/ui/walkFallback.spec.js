import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('không có WebGL: giữ điều hướng, thông tin và không tải gói dựng cảnh', async ({ page }, testInfo) => {
  await mockBackend(page)
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) { return /webgl/i.test(kind) ? null : original.call(this, kind, ...args) }
  })
  let sceneRequests = 0
  page.on('request', (request) => { if (request.url().includes('/PlaceScene.jsx')) sceneRequests++ })
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.getByRole('heading', { name: 'Chưa thể mở cảnh tham quan 3D' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Chùa Một Cột', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'FoodTrip', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /Xem 360° trên Google Maps/ }).first()).toHaveAttribute('href', /google/)
  await expect(page.getByRole('link', { name: 'Về bản đồ địa điểm', exact: true })).toHaveAttribute('href', /view=map/)
  expect(sceneRequests).toBe(0)
  await page.getByRole('button', { name: 'Thử lại 3D', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Chưa thể mở cảnh tham quan 3D' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.screenshot({ path: testInfo.outputPath('webgl-fallback.png') })
})

test('canvas WebGL thật bị mất context vẫn giữ thông tin và có thể khởi động lại', async ({ page }) => {
  test.setTimeout(180000)
  await mockBackend(page)
  await page.addInitScript(() => {
    localStorage.setItem('foodtrip.3d.low', '1')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
  })
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  const lost = await page.locator('canvas').evaluate((canvas) => {
    const extension = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
    extension?.loseContext()
    return Boolean(extension)
  })
  expect(lost).toBe(true)
  await expect(page.getByRole('heading', { name: 'Chưa thể mở cảnh tham quan 3D' })).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Thử lại 3D', exact: true }).click()
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
})

test('lỗi dựng cảnh và mất context có thể thử lại mà không mất khung website', async ({ page }) => {
  await mockBackend(page)
  await page.addInitScript(() => { window.failScene = true })
  await page.route('**/src/components/explore3d/PlaceScene.jsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: `import React from '/node_modules/.vite/deps/react.js'; export default function Scene({onCanvas}) {
    if (window.failScene) throw new Error('fixture renderer failure');
    const ref=React.useRef(null); React.useEffect(()=>{onCanvas(ref.current,()=>null)},[onCanvas]);
    return React.createElement('canvas',{ref,'data-scene-ready':'true'});
  }` }))
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.getByRole('heading', { name: 'Chưa thể mở cảnh tham quan 3D' })).toBeVisible()
  await page.evaluate(() => { window.failScene = false })
  await page.getByRole('button', { name: 'Thử lại 3D', exact: true }).click()
  await expect(page.locator('canvas[data-scene-ready]')).toBeVisible()
  await page.locator('canvas').dispatchEvent('webglcontextlost', { cancelable: true })
  await expect(page.getByRole('heading', { name: 'Chưa thể mở cảnh tham quan 3D' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'FoodTrip', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Thử lại 3D', exact: true }).click()
  await expect(page.locator('canvas[data-scene-ready]')).toBeVisible()
})
