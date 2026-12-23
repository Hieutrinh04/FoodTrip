import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

async function resume(page) {
  await page.getByRole('link', { name: 'FoodTrip', exact: true }).click()
  await page.getByRole('complementary', { name: 'Tiếp tục thao tác gần đây' }).getByRole('link', { name: 'Tiếp tục', exact: true }).click()
}

test('both bus seat selections and passenger contact survive leaving and reload', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  const outId = '80000000-0000-4000-8000-000000000001', backId = '80000000-0000-4000-8000-000000000002'
  const out = { id: outId, price: 200000, seats_left: 2, bookable: true, taken: [], layout: { decks: 1, rows: 1, cols: 2, seats: [{ code: 'A1', deck: 0, row: 0, col: 0 }, { code: 'A2', deck: 0, row: 0, col: 1 }] }, operator: { id: 'operator-fixture', name: 'Nhà xe kiểm thử' }, vehicle: { name: 'Xe kiểm thử', kind: 'limousine' }, payment: { online: true, direct: true }, departs_at: '2027-06-20T10:00:00+07:00', arrives_at: '2027-06-20T16:00:00+07:00', route: { from_stop: 'hanoi', to_stop: 'sapa', from_name: 'Hà Nội', to_name: 'Sa Pa', duration_minutes: 360 } }
  const back = { ...out, id: backId, departs_at: '2027-06-22T12:00:00+07:00', arrives_at: '2027-06-22T18:00:00+07:00', route: { ...out.route, from_stop: 'sapa', to_stop: 'hanoi', from_name: 'Sa Pa', to_name: 'Hà Nội' } }
  let outTaken = []
  await page.route('**/rpc/bus_trip_detail', route => route.fulfill({ json: route.request().postDataJSON().p_trip === outId ? { ...out, taken: outTaken } : back }))
  await page.goto(`/bus/roundtrip?out=${outId}&back=${backId}&people=1`)
  const outbound = page.getByRole('region', { name: 'Ghế lượt đi', exact: true }), inbound = page.getByRole('region', { name: 'Ghế lượt về', exact: true })
  await outbound.getByRole('button', { name: 'Ghế A1', exact: true }).click()
  await inbound.getByRole('button', { name: 'Ghế A2', exact: true }).click()
  await page.getByLabel('Họ tên người đi', { exact: true }).fill('Khách lưu phiên')
  await page.getByLabel('Số điện thoại', { exact: true }).fill('0900000000')
  await resume(page)
  await expect(outbound.getByRole('button', { name: 'Ghế A1', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(inbound.getByRole('button', { name: 'Ghế A2', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Họ tên người đi', { exact: true })).toHaveValue('Khách lưu phiên')
  await page.reload()
  await expect(page.getByLabel('Số điện thoại', { exact: true })).toHaveValue('0900000000')
  await expect(page.getByRole('button', { name: 'Giữ ghế và thanh toán chung', exact: true })).toBeEnabled()
  outTaken = ['A1']
  await page.reload()
  await expect(outbound.getByRole('button', { name: 'Ghế A1, đã có người', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Giữ ghế và thanh toán chung', exact: true })).toBeDisabled()
  // An uncertain reservation must restore its original payload, not make a new order.
  outTaken = []
  await page.reload()
  await outbound.getByRole('button', { name: 'Ghế A1', exact: true }).click()
  const attempts = []
  await page.route('**/rpc/bus_reserve_roundtrip', route => { attempts.push(route.request().postDataJSON()); return route.abort('failed') })
  await page.route('**/rpc/bus_roundtrip_for_request', route => route.abort('failed'))
  await page.getByRole('button', { name: 'Giữ ghế và thanh toán chung', exact: true }).click()
  const recover = page.getByRole('button', { name: 'Kiểm tra và tiếp tục đơn', exact: true })
  await expect(recover).toBeEnabled()
  await resume(page)
  await expect(recover).toBeEnabled()
  await page.reload()
  await expect(recover).toBeEnabled()
  await recover.click()
  await expect.poll(() => attempts.length).toBe(2)
  expect(attempts[1]).toEqual(attempts[0])
  mock.assertNoErrors()
})

test('generated itinerary survives returning and reload; only starting a new itinerary resets it', async ({ page }) => {
  test.setTimeout(90000)
  const mock = await mockBackend(page, { role: 'customer' })
  await page.goto('/plan')
  await page.getByRole('button', { name: 'Hà Nội Hà Nội', exact: true }).click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await page.getByRole('button', { name: 'Bỏ qua, chọn sau', exact: true }).click()
  await page.getByRole('button', { name: 'Tạo lịch trình', exact: true }).click()
  const restart = page.getByRole('button', { name: 'Tạo lịch trình khác', exact: true })
  await expect(restart).toBeVisible({ timeout: 45000 })
  const readDays = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('foodtrip.drafts.v1') ?? '{}').entries?.find(([key]) => key.endsWith('/planner:days'))?.[1].value)
  await expect.poll(readDays).not.toBeNull()
  const days = await readDays()
  expect(days.length).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Lưu lịch trình', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Đã lưu', exact: true })).toBeDisabled()
  await resume(page)
  await expect(restart).toBeVisible()
  await page.reload()
  await expect(restart).toBeVisible()
  expect(await readDays()).toEqual(days)
  await expect(page.getByRole('button', { name: 'Đã lưu', exact: true })).toBeDisabled()
  expect(mock.writes.filter(write => write.path.endsWith('/itineraries'))).toHaveLength(1)
  if (page.viewportSize().width >= 1024) {
    await page.getByRole('link', { name: 'Tạo lịch trình', exact: true }).click()
    await expect(restart).toBeVisible()
  }
  await restart.click()
  await expect(page.getByRole('button', { name: 'Hà Nội Hà Nội', exact: true })).toBeVisible()
  await expect.poll(readDays).toBeNull()
  mock.assertNoErrors()
})

test('hotel room and guest details resume while explicit link dates and fresh inventory take precedence', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  const hotel = 'ft-fixture-homestay', room = '50000000-0000-4000-8000-0000000000aa'
  let roomsLeft = 3
  await page.route('**/rpc/hotel_booking_status', route => route.fulfill({ json: [{ hotel_place_id: hotel, name: 'Homestay thử phiên', address: 'Đà Nẵng', cancellation_policy: 'flexible' }] }))
  await page.route('**/rpc/hotel_room_quote', route => route.fulfill({ json: { managed: true, rooms: [{ id: room, name: 'Phòng đôi', capacity: 2, total_price: 650000, rooms_left: roomsLeft }] } }))
  await page.goto(`/booking/${hotel}?in=2027-02-09&out=2027-02-11&guests=2`)
  await page.getByRole('button', { name: /Phòng đôi/ }).click()
  await page.locator('input[autocomplete="name"]').fill('Khách lưu phòng')
  await page.locator('input[autocomplete="tel"]').fill('0912345678')
  await resume(page)
  await expect(page.getByRole('button', { name: /Phòng đôi/ })).toContainText('Đã chọn')
  await expect(page.locator('input[autocomplete="name"]')).toHaveValue('Khách lưu phòng')
  await page.reload()
  await expect(page.locator('input[autocomplete="tel"]')).toHaveValue('0912345678')
  await page.goto(`/booking/${hotel}?in=2027-03-01&out=2027-03-03&guests=2`)
  await expect(page.getByLabel('Nhận phòng', { exact: true })).toHaveValue('2027-03-01')
  await page.goto(`/booking/${hotel}`)
  await expect(page.getByLabel('Nhận phòng', { exact: true })).toHaveValue('2027-03-01')
  await expect(page.getByLabel('Trả phòng', { exact: true })).toHaveValue('2027-03-03')
  roomsLeft = 0
  await page.reload()
  await expect(page.getByRole('button', { name: /Phòng đôi/ })).toHaveCount(0)
  expect(mock.writes).toHaveLength(0)
  mock.assertNoErrors()
})
