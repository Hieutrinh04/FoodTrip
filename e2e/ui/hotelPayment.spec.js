import {approveItinerary, withCompletedItinerary} from '../fixtures/itineraryReview.js'
import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

// Booking a partner room and paying for it by SePay transfer, both in mock
// mode (simulated transfers) and with real bank details. Everything the page
// asks the backend is answered here; nothing reaches a real database.
const HOTEL = 'ft-fixture-homestay'
const BOOKING = '50000000-0000-4000-8000-000000000001'
const ROOM = '50000000-0000-4000-8000-0000000000aa'
const day = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10)
const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data), headers: { 'access-control-allow-origin': '*' } })

async function hotelBackend(page, { mode }) {
  const mock = await mockBackend(page, { role: 'customer' })
  const state = { status: 'pending', reserve: [], simulate: [] }
  const booking = () => ({
    id: BOOKING, user_id: '10000000-0000-4000-8000-000000000001', hotel_place_id: HOTEL, hotel_name: 'Homestay giả lập',
    room_key: ROOM, room_name: 'Phòng đôi', check_in: day(5), check_out: day(6), nights: 1, guests: 2, total_price: 650000,
    payment_status: state.status, payment_code: 'FT0A1B2C3D4E', payment_txn_ref: state.status === 'paid' ? (mode === 'mock' ? 'DEMO' : 'SEPAY-1') : null,
    guest_name: 'Nguyễn An', guest_phone: '0912345678', created_at: new Date().toISOString(),
  })
  const summary = () => ({ id: BOOKING, hotelName: 'Homestay giả lập', roomName: 'Phòng đôi', checkIn: day(5), checkOut: day(6), nights: 1, guests: 2, holdUntil: new Date(Date.now() + 1800000).toISOString(), mock: mode === 'mock' })
  await page.route('**/rpc/hotel_booking_status', (route) => json(route, [{ hotel_place_id: HOTEL, name: 'Homestay giả lập', address: 'Đà Nẵng', cancellation_policy: 'flexible' }]))
  await page.route('**/rpc/hotel_room_quote', (route) => json(route, { managed: true, payment: { online: true }, rooms: [{ id: ROOM, name: 'Phòng đôi', capacity: 2, total_price: 650000, rooms_left: 3 }] }))
  await page.route('**/rpc/reserve_partner_room', (route) => { state.reserve.push(route.request().postDataJSON()); return json(route, booking()) })
  await page.route('**/rpc/mock_sepay_transfer', (route) => {
    const body = route.request().postDataJSON()
    state.simulate.push(body)
    if (body.p_scenario === 'exact') state.status = 'paid'
    return json(route, { success: true, mock: true, kind: 'booking', outcome: body.p_scenario === 'exact' ? 'paid' : 'underpaid', transactionId: -1 })
  })
  await page.route('**/rest/v1/bookings*', (route) => json(route, booking()))
  await page.route('**/functions/v1/sepay-create-payment', (route) => {
    const body = route.request().postDataJSON()
    if (body.check) return json(route, { status: mode === 'mock' ? 'mock' : 'ready' })
    if (state.status !== 'pending') return json(route, { status: state.status, booking: summary() })
    if (mode === 'mock') return json(route, { status: 'ok', mock: true, amount: 650000, content: 'FT0A1B2C3D4E', booking: summary() })
    return json(route, {
      status: 'ok', amount: 650000, content: 'FT0A1B2C3D4E', bank: 'BIDV', accountNumber: '962471C8L9', accountName: 'FOODTRIP',
      qrUrl: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E', booking: summary(),
    })
  })
  return { mock, state }
}

test('lưu phòng vào lịch trình trước khi tạo đơn', async ({page}) => {
  const {mock, state} = await hotelBackend(page, {mode:'ready'})
  await page.goto(`/booking/${HOTEL}?in=${day(5)}&out=${day(6)}&guests=2`)
  await page.getByRole('button', {name:/Phòng đôi/}).click()
  await page.locator('input[autocomplete="name"]').fill('Nguyễn An')
  await page.locator('input[autocomplete="tel"]').fill('0912345678')
  await page.getByRole('button', {name:'Lưu phòng & xem lịch trình'}).click()
  await expect(page).toHaveURL(/\/plan$/)
  const selected = page.getByRole('region', {name:'Dịch vụ đã chọn'})
  await expect(selected).toContainText('Phòng đôi')
  await expect(selected).toContainText('650.000')
  expect(state.reserve).toHaveLength(0)
  mock.assertNoErrors()
})

async function openExistingBooking(page) {
  await withCompletedItinerary(page)
  await page.goto('/pay/' + BOOKING)
  await expect(page.getByRole('img', {name:/VietQR/})).toHaveCount(0)
}

test('khách sạn, chế độ mock: mô phỏng đúng số tiền, thấy phiếu đặt phòng', async ({ page }) => {
  const { mock, state } = await hotelBackend(page, { mode: 'mock' })
  await openExistingBooking(page)
  await expect(page.getByRole('heading', { name: 'Thử thanh toán SePay' })).toBeVisible()
  await approveItinerary(page)
  await page.getByRole('button', { name: 'Đúng số tiền' }).click()
  await expect(page.getByText('Đủ tiền: đơn đã thanh toán thử')).toBeVisible()
  expect(state.simulate[0]).toMatchObject({ p_booking: BOOKING, p_scenario: 'exact' })
  await page.getByRole('button', { name: 'Xem trạng thái đơn' }).click()
  await expect(page.getByText('Đã ghi nhận thanh toán thử')).toBeVisible()
  await expect(page.getByText('FT0A1B2C3D4E')).toBeVisible()
  mock.assertNoErrors()
})

test('khách sạn, SePay thật: hiện QR và thông tin chuyển khoản, tự chuyển sang đã nhận khi tiền về', async ({ page }) => {
  const { mock, state } = await hotelBackend(page, { mode: 'ready' })
  await openExistingBooking(page)
  await expect(page.getByRole('heading', { name: 'Quét mã để thanh toán' })).toBeVisible()
  await approveItinerary(page)
  await expect(page.getByText('962471C8L9')).toBeVisible()
  await expect(page.getByText('650.000đ').first()).toBeVisible()
  state.status = 'paid'
  await expect(page.getByText('Đã nhận thanh toán!')).toBeVisible({ timeout: 15000 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  mock.assertNoErrors()
})
