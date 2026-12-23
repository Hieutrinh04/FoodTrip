import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const hotel = 'Khách sạn Ánh Dương Hội An'
const operator = 'Nhà xe Đường Dài'
const tour = 'Đạp xe làng rau Trà Quế và thúng chai Bảy Mẫu'
const rpc = {
  is_admin: true,
  admin_list_properties: [
    { id: 'h1', hotel_place_id: 'FT-HA-01', name: hotel, active: true, inventory_enabled: true, has_payout: true, bookings: 16, awaiting: 2, managers: [{ user_id: '1', email: 'quanly.hoian@example.test', role: 'owner' }] },
    { id: 'h2', hotel_place_id: 'FT-HA-02', name: 'Nhà Gỗ Riverside', active: false, bookings: 2, managers: [] },
  ],
  admin_list_bus_operators: [
    { id: 'b1', name: operator, applicant_email: 'lienhe@example.test', phone: '0900000000', address: 'Hội An', status: 'approved', routes: 8, upcoming: 32, commission_pct: 5 },
    { id: 'b2', name: 'Xe khách Phố Hội', status: 'pending', routes: 0, upcoming: 0, commission_pct: 5, applicant_email: 'phohoi@example.test', phone: '0900000001', address: 'Đà Nẵng' },
  ],
  admin_list_tours: [
    { id: 't1', title: tour, operator: 'Hội An Lantern Trails', destination: 'Hội An', departures: 12, seats: 8, requests: 2, published: true },
    { id: 't2', title: 'Khám phá Tràng An', operator: 'Ninh Bình Travel', destination: 'Ninh Bình', published: false, departures: 0, seats: 0, requests: 0 },
  ],
}
test.beforeEach(async ({ page }) => {
  await mockBackend(page, { role: 'owner' })
  await page.route('**/rest/v1/rpc/*', route => route.fulfill({ json: rpc[new URL(route.request().url()).pathname.split('/').at(-1)] ?? [] }))
})
async function capture(page, tab, target) {
  await target.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await page.evaluate(() => window.scrollBy({ top: -84, behavior: 'instant' }))
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `test-results/admin-${tab}-${page.viewportSize().width}.png`, animations: 'disabled' })
}
for (const [tab, title, query, status] of [
  ['partners', hotel, 'anh duong', 'locked'],
  ['bus', operator, 'duong dai', 'pending'],
  ['tour-partners', tour, 'tra que', 'hidden'],
]) test(`admin service list ${tab} search and filters`, async ({ page }) => {
  await page.goto('/admin?tab=' + tab)
  const content = page.locator('#portal-content')
  const input = content.getByRole('searchbox')
  const row = content.locator('li').filter({ hasText: title })
  await expect(row).toBeVisible()
  await capture(page, tab, input.locator('xpath=../../..'))
  await input.fill(query)
  await expect(row).toBeVisible()
  await expect(content.getByText('Hiển thị 1/2 kết quả')).toBeVisible()
  await content.getByLabel('Lọc theo trạng thái').selectOption(status)
  await expect(content.getByText('Không có kết quả phù hợp.')).toBeVisible()
  await content.getByRole('button', { name: 'Xóa lọc' }).click()
  await expect(row).toBeVisible()
})
test('admin booking details and server search', async ({ page }) => {
  const requests = []
  await page.route('**/rest/v1/bookings*', route => {
    requests.push(new URL(route.request().url()).searchParams)
    return route.fulfill({ headers: { 'content-range': '0-0/1', 'access-control-expose-headers': 'Content-Range' }, json: [{
      id: '12300000-0000-4000-8000-000000000004', hotel_name: hotel, room_name: 'Phòng đôi hướng vườn',
      guest_name: 'Nguyễn Minh Anh', guest_email: 'khach.hoian@example.test', guests: 2,
      check_in: '2027-02-02', check_out: '2027-02-04', total_price: 1800000, transfer_total: 1800, price_per_night: 900000,
      payment_code: 'FT1234567890', payment_status: 'paid', fulfillment_status: 'confirmed', payment_provider: 'sepay',
    }] })
  })
  await page.goto('/admin?tab=bookings')
  const content = page.locator('#portal-content')
  await content.getByRole('searchbox').fill('Minh Anh')
  await content.getByRole('button', { name: 'Tìm', exact: true }).click()
  await expect.poll(() => requests.at(-1)?.get('or')).toContain('Minh Anh')
  await content.getByLabel('Trạng thái đơn').selectOption('paid')
  await expect.poll(() => requests.at(-1)?.get('payment_status')).toBe('eq.paid')
  await content.getByRole('button', { name: new RegExp(hotel) }).click()
  await expect(content.getByText('khach.hoian@example.test')).toBeVisible()
  await expect(content.getByRole('button', { name: 'CSV' })).toBeEnabled()
  await expect(content.getByText('1.800đ', { exact: true }).first()).toBeVisible()
  await capture(page, 'bookings', content)
  await content.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
  await expect(page.getByRole('dialog')).toContainText('1.800đ')
})
