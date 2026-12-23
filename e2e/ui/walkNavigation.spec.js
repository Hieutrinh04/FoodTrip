import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off' })
async function visit(page, mobile = false) {
  await page.setViewportSize(mobile ? { width: 375, height: 900 } : { width: 1280, height: 800 })
  await mockBackend(page)
  await page.addInitScript(() => {
    localStorage.setItem('foodtrip.3d.low', '1'); localStorage.setItem('ft-motion', 'off')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
  })
  if (mobile) await page.route('**/src/data/landmarks.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nSCENES['trang-an'].spawn = [-5, 20.1];` })
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto(`/explore/3d/${mobile ? 'trang-an' : 'chua-mot-cot'}`)
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  return errors
}

test('bản đồ nhỏ: worker tìm đường lên chùa, vị trí/hướng nhìn và hủy chỉ dẫn', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  const errors = await visit(page), canvas = page.locator('canvas')
  await expect(page.getByRole('button', { name: /Bản đồ nhỏ/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByLabel('Bạn đang ở đây', { exact: true })).toHaveAttribute('data-player-x', '0.00')
  await page.getByRole('button', { name: 'Chọn điểm: Ban thờ trong chùa', exact: true }).click()
  await expect(page.getByText('Đi theo đường vàng', { exact: true })).toBeVisible({ timeout: 45000 })
  await expect(canvas).toHaveAttribute('data-route-spot', 'incense')
  await expect.poll(async () => Number(await canvas.getAttribute('data-route-points'))).toBeGreaterThan(10)
  // Directions are guidance; choosing a stop does not move or perform an action for the visitor.
  await expect(canvas).toHaveAttribute('data-walk-z', '13.000')
  await expect(canvas).toHaveAttribute('data-effects', '0')
  await page.screenshot({ path: testInfo.outputPath('mini-map-stairs-route.png') })
  await page.getByRole('button', { name: 'Dừng chỉ dẫn', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-route-spot', '')
  await expect(page.getByText('Đi theo đường vàng', { exact: true })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('điện thoại: chọn điểm đã đến, lưu dấu đã ghé và đổi sang đường xuyên hang', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  const errors = await visit(page, true), canvas = page.locator('canvas')
  await page.getByRole('button', { name: /Bản đồ nhỏ/ }).click()
  await expect(page.getByText('1/3', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Chọn điểm: Bến thả đèn Tràng An', exact: true }).click()
  await expect(page.getByText('Đã đến điểm tương tác', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Bản đồ nhỏ/ })).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('foodtrip.walk.visited.trang-an')))).toContain('lantern')
  await expect(page.getByRole('button', { name: /Thả đèn hoa đăng/ })).toBeVisible()
  await page.getByRole('button', { name: /Bản đồ nhỏ/ }).click()
  await page.getByRole('button', { name: 'Chọn điểm: Đền bên kia hang', exact: true }).click()
  await expect(page.getByText('Đi theo đường vàng', { exact: true })).toBeVisible({ timeout: 45000 })
  await expect(canvas).toHaveAttribute('data-route-spot', 'incense')
  await expect.poll(async () => Number(await canvas.getAttribute('data-route-points'))).toBeGreaterThan(60)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const interaction = await page.locator('.life-panel > button').boundingBox()
  const route = await page.locator('.walk-route-card').boundingBox()
  expect(route.y).toBeGreaterThanOrEqual(interaction.y + interaction.height)
  await page.screenshot({ path: testInfo.outputPath('mobile-mini-map-directions.png') })
  await page.getByRole('button', { name: 'Dừng chỉ dẫn', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-route-spot', '')
  expect(errors).toEqual([])
})
