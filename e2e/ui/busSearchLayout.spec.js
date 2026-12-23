import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('bus search matches the flight layout with working sort, coach filters and party estimate', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  const base = { seats_left: 5, payment: { online: true, direct: true }, route: { from_name: 'Hà Nội', to_name: 'Sa Pa', pickup: 'Bến xe Mỹ Đình', dropoff: 'Văn phòng Sa Pa' } }
  const trips = [
    { id: 'a', operator: { is_simulated: true, id: 'op-a', name: 'Demo Bắc Sơn' }, vehicle: { name: 'Limousine 9 chỗ', kind: 'limousine' }, price: 300000, hour: '10:00', minutes: 360 },
    { id: 'b', operator: { is_simulated: true, id: 'op-b', name: 'Demo Mây Trắng' }, vehicle: { name: 'Giường nằm 40 chỗ', kind: 'sleeper' }, price: 200000, seats_left: 1, hour: '07:00', minutes: 480 },
    { id: 'c', operator: { is_simulated: true, id: 'op-c', name: 'Demo Cao Nguyên' }, vehicle: { name: 'Cabin riêng', kind: 'cabin' }, price: 450000, hour: '09:00', minutes: 240 },
  ].map(t => ({ ...base, ...t, route: { ...base.route, duration_minutes: t.minutes }, departs_at: `2027-06-20T${t.hour}:00+07:00`, arrives_at: new Date(Date.parse(`2027-06-20T${t.hour}:00+07:00`) + t.minutes * 60000).toISOString() }))
  await page.route('**/rest/v1/rpc/bus_route_pairs', route => route.fulfill({ json: [] }))
  await page.route('**/rest/v1/rpc/bus_search', route => route.fulfill({ json: trips }))
  await page.goto('/tickets?type=bus&from=hanoi&to=sapa&date=2027-06-20&people=2')
  const results = page.getByTestId('bus-departure')
  await expect(results).toHaveCount(3)
  await expect(page.getByRole('heading',{level:1,name:'Tìm chuyến xe'})).toBeVisible()
  await expect(page.getByText(/Nếu thanh toán qua QR/)).toBeVisible()
  await page.screenshot({path:`test-results/layout-bus-${page.viewportSize().width}.png`, animations:'disabled'})
  await expect(results.first()).toContainText("mô phỏng Mây Trắng")
  const summary = page.getByRole('complementary', { name: 'Thông tin tìm vé' })
  await expect(summary).toContainText('600.000')
  await page.getByRole('combobox', { name: 'Sắp xếp', exact: true }).selectOption('price')
  await expect(results.nth(1)).toContainText("mô phỏng Bắc Sơn")
  await page.getByRole('combobox', { name: 'Sắp xếp', exact: true }).selectOption('duration')
  await expect(results.first()).toContainText("mô phỏng Cao Nguyên")
  await page.getByRole('combobox', { name: 'Loại xe', exact: true }).selectOption('limousine')
  await expect(results).toHaveCount(1)
  await expect(results.first()).toContainText("mô phỏng Bắc Sơn")
  await expect(summary).toContainText('600.000')
  await expect(results.first().getByRole('link', { name: 'Chọn ghế', exact: true })).toHaveAttribute('href', '/bus/trip/a?people=2')
  await page.getByRole('combobox', { name: 'Loại xe', exact: true }).selectOption('cabin')
  await expect(summary).toContainText('900.000')
  await page.getByRole('combobox', { name: 'Loại xe', exact: true }).selectOption('limousine')
  // An unsent form edit must not change the displayed search or quoted group size.
  await page.getByLabel('Số khách', { exact: true }).fill('4')
  await expect(summary).toContainText('600.000')
  await page.getByRole('combobox', { name: 'Loại xe', exact: true }).selectOption('all')
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.getByLabel('Số khách', { exact: true }).fill('2')
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: `test-results/bus-search-layout-${page.viewportSize().width}.png`, fullPage: true })
  mock.assertNoErrors()
})
