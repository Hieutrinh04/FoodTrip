import {approveItinerary, withCompletedItinerary} from '../fixtures/itineraryReview.js'
import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const inDays = (d) => new Date(Date.now() + d * 86400000).toISOString()
const reservation = (over = {}) => ({
  id: '40000000-0000-4000-8000-000000000001', tour_id: '40000000-0000-4000-8000-0000000000aa', title: 'Food tour phố cổ',
  operator_name: 'Đơn vị fixture', meeting_point: 'Hồ Hoàn Kiếm', seats: 2, total_price: 1000000, status: 'confirmed',
  payment_status: 'unpaid', payment_code: 'FT0123456789', online_payment: true, starts_at: inDays(5), ends_at: inDays(5.2),
  tour_snapshot: {}, ...over,
})
const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data), headers: { 'access-control-allow-origin': '*' } })

test('trả tiền tour đã xác nhận: nút thanh toán, mã QR, tự chuyển sang đã nhận khi tiền về', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  let paid = false
  await page.route('**/rpc/tour_my_reservations', (route) => json(route, [reservation()]))
  await page.route('**/functions/v1/sepay-create-payment', (route) => json(route, {
    status: paid ? 'paid' : 'ok', amount: 1000000, content: 'FT0123456789', bank: 'BIDV', accountNumber: '962471C8L9', accountName: 'FOODTRIP',
    qrUrl: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E',
    tour: { id: reservation().id, title: 'Food tour phố cổ', startsAt: inDays(5), seats: 2 },
  }))
  await page.route('**/rest/v1/tour_reservations*', (route) => json(route, { payment_status: paid ? 'paid' : 'unpaid', status: 'confirmed' }))

  await page.goto('/bookings#tours', { waitUntil: 'domcontentloaded' })
  const card = page.locator('article').filter({ hasText: 'Food tour phố cổ' })
  await expect(card.getByText('Chưa thanh toán', { exact: true })).toBeVisible()
  await card.getByRole('link', { name: /Thanh toán/ }).click()
  await expect(page).toHaveURL(/\/pay\/tour\/40000000-0000-4000-8000-000000000001$/)
  await expect(page.getByRole('heading', { name: 'Quét mã để thanh toán tour' })).toBeVisible()
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Hoàn tất lịch trình' })).toBeVisible()
  // Model the return from the planner after completing the missing itinerary.
  await withCompletedItinerary(page)
  await page.reload()
  await approveItinerary(page)
  await expect(page.getByText('FT0123456789').first()).toBeVisible()
  await expect(page.getByText('1.000.000đ').first()).toBeVisible()
  paid = true
  await expect(page.getByText('Đã nhận thanh toán tour!')).toBeVisible({ timeout: 15000 })
  expect(mock.writes).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  mock.assertNoErrors()
})

test('tour đã trả: huỷ trước 48 giờ cần tài khoản hoàn tiền; sát giờ thì phải liên hệ đơn vị', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  const calls = []
  await page.route('**/rpc/tour_my_reservations', (route) => json(route, [
    reservation({ payment_status: 'paid' }),
    reservation({ id: '40000000-0000-4000-8000-000000000002', title: 'Tour sát giờ', payment_status: 'paid', starts_at: inDays(1) }),
  ]))
  await page.route('**/rpc/tour_set_reservation', (route) => { calls.push(route.request().postDataJSON()); return json(route, null) })
  await page.goto('/bookings#tours', { waitUntil: 'domcontentloaded' })
  const late = page.locator('article').filter({ hasText: 'Tour sát giờ' })
  await expect(late.getByText(/liên hệ đơn vị tour để huỷ/)).toBeVisible()
  await expect(late.getByRole('button', { name: 'Huỷ giữ chỗ' })).toHaveCount(0)

  const card = page.locator('article').filter({ hasText: 'Food tour phố cổ' })
  await expect(card.getByText('Đã thanh toán', { exact: true })).toBeVisible()
  await card.getByRole('button', { name: 'Huỷ giữ chỗ' }).click()
  await card.getByLabel('Ngân hàng').fill('VCB')
  await card.getByLabel('Số tài khoản').fill('9988776655')
  await card.getByLabel('Chủ tài khoản').fill('Nguyen An')
  page.once('dialog', (d) => d.accept())
  await card.getByRole('button', { name: 'Huỷ và nhận hoàn tiền' }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0]).toMatchObject({ p_status: 'cancelled', p_bank: 'VCB', p_account: '9988776655', p_holder: 'Nguyen An' })
  mock.assertNoErrors()
})
