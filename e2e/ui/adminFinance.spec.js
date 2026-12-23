import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const partner = { name: 'Khách sạn Ánh Dương', count: 3, gross: 900000, paid: 0, pct: 10, commission: 90000, net: -90000 }
const period = { id: 'period-1', kind: 'stay', property: { name: partner.name }, status: 'pending', net: partner.net,
  period_end: '2026-12-10', item_count: 3, gross: partner.gross, commission_pct: 10, commission: 90000 }

test.beforeEach(async ({page}) => {
  await mockBackend(page, {role:'customer'})
  await page.route('**/rpc/is_admin', route => route.fulfill({json:true}))
})
async function capture(page, name) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({path: `test-results/admin-${name}-${page.viewportSize().width}.png`, animations:'disabled'})
}

test('finance shows missing bank, payout direction and reference dialog', async ({page}) => {
  await page.route('**/rpc/admin_settlement_candidates', route => route.fulfill({json: {stays:[{...partner, property_id:'h1'}], tours:[]}}))
  await page.route('**/rest/v1/settlements*', route => route.fulfill({json:[period]}))
  await page.route('**/rest/v1/bookings*', route => route.fulfill({json:[{id:'booking-1', guest_name:'Nguyễn An', hotel_name:partner.name,
    payment_code:'FT1234567890', total_price:900000, transfer_total:900, refund_amount:900, guest_phone:'0900000000'}]}))
  await page.goto('/admin?tab=settlements')
  await expect(page.getByText(/Thiếu tài khoản nhận hoàn/)).toBeVisible()
  await expect(page.getByRole('button',{name:'Đã hoàn',exact:true})).toBeDisabled()
  await expect(page.locator('#finance-stay')).toContainText('Đối tác trả FoodTrip')
  await capture(page,'refunds')
  await page.getByRole('link',{name:'Các kỳ đối soát'}).click()
  const history = page.locator('#finance-history')
  await expect(history).toBeInViewport()
  await capture(page,'settlements')
  await history.getByRole('button',{name:'Xác nhận đã thu'}).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('đã thu từ đối tác')
  await expect(dialog).toContainText('90.000đ')
})

test('finance payment search keeps attention filters', async ({page}) => {
  const requests = []
  await page.route('**/rest/v1/payment_transactions*', route => {
    requests.push(new URL(route.request().url()).searchParams)
    return route.fulfill({json:[{id:801, provider:'sepay', gateway:'BIDV', flight_demo_booking_id:'flight-123', trip_order_item_id:'service-123', reference_code:'REF900', payment_code:'FT1234567890',
      content:'Thanh toán vé máy bay', amount:900000, outcome:'underpaid', transaction_date:'2026-12-10T09:00:00Z'}],
      headers:{'content-range':'0-0/1','access-control-expose-headers':'Content-Range'}})
  })
  await page.goto('/admin?tab=payments')
  await expect(page.getByText(/REF900/)).toBeVisible()
  await page.getByRole('searchbox',{name:'Tìm giao dịch'}).fill('REF900')
  await page.getByRole('button',{name:'Tìm',exact:true}).click()
  await expect.poll(()=>requests.at(-1)?.get('or')).toContain('REF900')
  expect(requests.at(-1).get('outcome')).toContain('underpaid')
  await expect(page.getByText(/Máy bay mô phỏng/)).toBeVisible()
  await expect(page.getByText(/Dịch vụ trong đơn chung/)).toBeVisible()
  await expect(page.getByRole('button', {name:'Gán vào đơn'})).toHaveCount(0)
  await capture(page,'payments')
  await page.getByRole('button',{name:'Tất cả',exact:true}).click()
  await expect.poll(()=>requests.at(-1)?.get('outcome')).toBeNull()
  expect(requests.at(-1).get('or')).toContain('REF900')
})
