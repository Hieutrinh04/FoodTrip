import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const tripId = '20000000-0000-4000-8000-000000000001'
const ticketId = '20000000-0000-4000-8000-000000000002'
const date = '2027-06-20'
const search = `/bus?from=hanoi&to=sapa&date=${date}&people=2`
const trip = {
  id: tripId, price: 300000, seats_left: 2, bookable: true, taken: ['A3'],
  departs_at: `${date}T07:00:00+07:00`, arrives_at: `${date}T13:00:00+07:00`,
  operator: { name: 'Nhà xe kiểm thử' }, vehicle: { name: 'Limousine', kind: 'limousine' },
  payment: { online: true, direct: true },
  route: { from_stop: 'hanoi', to_stop: 'sapa', from_name: 'Hà Nội', to_name: 'Sa Pa', pickup: 'Mỹ Đình', dropoff: 'Sa Pa', duration_minutes: 360, free_cancel_hours: 24 },
  layout: { decks: 1, rows: 1, cols: 3, seats: ['A1', 'A2', 'A3'].map((code, col) => ({ code, deck: 0, row: 0, col })) },
}

async function setup(page, { role = 'customer', fail = false, empty = false, conflict = false, simulated = false } = {}) {
  const mock = await mockBackend(page, { role })
  const departure = { ...trip, operator: { ...trip.operator, is_simulated: simulated } }
  let broken = fail, booking = null, callsBeforeReserve = 0
  let taken = [...trip.taken]
  const calls = []
  await page.route('**/rest/v1/rpc/bus_*', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    const body = route.request().postDataJSON()
    calls.push({ name, body })
    const json = (data) => route.fulfill({ json: data })
    if (name === 'bus_route_pairs') return json([])
    if (name === 'bus_search') return broken
      ? route.fulfill({ status: 404, json: { code: 'PGRST202' } })
      : json(empty ? [] : [departure])
    if (name === 'bus_trip_detail') return json({ ...departure, taken })
    if (name === 'bus_reserve') {
      callsBeforeReserve = calls.filter((c) => c.name === 'bus_trip_detail').length
      if (conflict) {
        taken = ['A1', 'A3']
        return route.fulfill({ status: 409, json: { code: '23505', message: 'seat-taken' } })
      }
      booking = { id: ticketId, trip: departure, is_simulated: simulated, seats: body.p_seats, passenger_name: body.p_name, phone: body.p_phone, total_price: body.p_expected_total, payment_method: body.p_method,
        status: body.p_method === 'online' ? 'held' : 'confirmed', payment_status: 'unpaid', payment_code: 'FT1234567890', hold_until: new Date(Date.now() + 900000).toISOString() }
      return json(booking)
    }
    if (name === 'bus_ticket') return json(booking)
    if (name === 'bus_my_tickets') return json(booking ? [booking] : [])
    if (name === 'bus_confirm_simulated_payment') {
      expect(simulated).toBe(true)
      booking = { ...booking, status: 'confirmed', payment_status: 'paid' }
      return json(booking)
    }
    if (name === 'bus_refund_quote') return json({ quote_token: 'quote-v1', cancellable: true, unpaid: booking.payment_status === 'unpaid', refund: booking.payment_status === 'paid' ? booking.total_price : 0 })
    if (name === 'bus_cancel_ticket_checked') {
      booking = { ...booking, status: 'cancelled', payment_status: booking.payment_status === 'paid' ? (simulated ? 'refunded' : 'refund_pending') : 'unpaid', refund_amount: booking.payment_status === 'paid' ? booking.total_price : 0, refund_account_set: true }
      return json(booking)
    }
    return json([])
  })
  const bankRequests = []
  await page.route('**/functions/v1/sepay-create-payment', (route) => {
    bankRequests.push(route.request().postDataJSON())
    return route.fulfill({ json: {
    status: 'ok', amount: booking.total_price, content: booking.payment_code,
    bank: 'TEST', accountNumber: '0123456789', qrUrl: 'https://example.test/qr.png',
    } })
  })
  return { ...mock, calls, bankRequests, get callsBeforeReserve() { return callsBeforeReserve }, recover: () => { broken = false }, pay: () => { booking = { ...booking, status: 'confirmed', payment_status: 'paid' } } }
}

test('API lỗi: thử lại trong FoodTrip và giữ nguyên lượt tìm', async ({ page }) => {
  const mock = await setup(page, { fail: true })
  await page.goto(search)
  await expect(page.getByRole('heading', { name: 'Chưa tải được danh sách chuyến.', exact: true })).toBeVisible()
  await expect(page.locator('a[href*="12go"]')).toHaveCount(0)
  // Editing a draft must not change the submitted search.
  await page.getByLabel('Số khách').fill('5')
  await expect(page).toHaveURL(/people=2$/)
  mock.recover()
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cập nhật tìm kiếm để chọn' })).toBeDisabled()
  await page.getByRole('button', { name: 'Dùng lại tìm kiếm cũ' }).click()
  await expect(page.getByLabel('Số khách')).toHaveValue('2')
  await expect(page.getByRole('link', { name: 'Chọn ghế', exact: true })).toHaveAttribute('href', `/bus/trip/${tripId}?people=2`)
  mock.assertNoErrors()
})

test('không có chuyến: giữ nhóm 10 khách trong FoodTrip, không chuyển trang ngoài', async ({ page }) => {
  await setup(page, { empty: true })
  await page.goto(search.replace('people=2', 'people=10'))
  await expect(page.getByRole('heading', { name: 'Chưa có chuyến phù hợp', exact: true })).toBeVisible()
  await expect(page.getByLabel('Số khách', { exact: true })).toHaveValue('10')
  await expect(page.locator('a[href*="12go"]')).toHaveCount(0)
})

async function chooseSeats(page, method, simulated = false) {
  await page.getByRole('link', { name: 'Chọn ghế', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Ghế A3, đã có người', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Ghế A1', exact: true }).click()
  await page.getByRole('button', { name: 'Ghế A2', exact: true }).click()
  await page.getByLabel('Họ tên người đi').fill('Nguyễn An')
  await page.getByLabel('Số điện thoại').fill('0912345678')
  await page.getByRole('radio', { name: simulated ? (method === 'direct' ? /Xác nhận vé giả lập ngay/ : /Thanh toán giả lập/) : (method === 'direct' ? /Trả nhà xe khi lên xe/ : /Thanh toán ngay/) }).check()
  await page.getByRole('button', { name: 'Giữ ghế', exact: true }).click()
}

for (const method of ['direct', 'online']) test(`tìm chuyến → chọn ghế → nhận vé → huỷ (${method})`, async ({ page }) => {
  const mock = await setup(page)
  await page.goto(search)
  await chooseSeats(page, method)
  await expect(page).toHaveURL(new RegExp(`/bus/ticket/${ticketId}$`))
  await expect(page.getByTestId('bus-ticket')).toContainText('A1, A2')
  const reserve = mock.calls.filter((c) => c.name === 'bus_reserve')
  expect(reserve).toHaveLength(1)
  expect(reserve[0].body).toMatchObject({ p_trip: tripId, p_seats: ['A1', 'A2'], p_method: method, p_expected_total: 600000, p_name: 'Nguyễn An', p_phone: '0912345678' })
  expect(reserve[0].body.p_key).toMatch(/^[a-f0-9-]{36}$/)
  if (method === 'online') {
    await expect(page.getByRole('heading', { name: 'Quét mã để thanh toán vé' })).toBeVisible()
    mock.pay()
    await expect(page.getByTestId('bus-ticket')).toContainText('Đã thanh toán qua FoodTrip', { timeout: 10000 })
  } else await expect(page.getByTestId('bus-ticket')).toContainText('cho nhà xe khi lên xe')
  await page.getByRole('button', { name: 'Huỷ vé', exact: true }).click()
  if (method === 'online') {
    await page.getByLabel('Ngân hàng', { exact: true }).fill('TEST')
    await page.getByLabel('Số tài khoản', { exact: true }).fill('0123456789')
    await page.getByLabel('Chủ tài khoản', { exact: true }).fill('NGUYEN AN')
  }
  await page.getByRole('button', { name: 'Xác nhận huỷ', exact: true }).click()
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  if (method === 'online') await expect(page.getByTestId('bus-ticket')).toContainText('FoodTrip đang hoàn')
  mock.assertNoErrors()
})

test('ghế vừa bị người khác giữ: thông báo và tải lại sơ đồ, không mở vé', async ({ page }) => {
  const mock = await setup(page, { conflict: true })
  await page.goto(search)
  await chooseSeats(page, 'direct')
  await expect(page.getByText('Có ghế vừa được người khác giữ', { exact: false }).first()).toBeVisible()
  await expect.poll(() => mock.calls.filter((c) => c.name === 'bus_trip_detail').length).toBeGreaterThan(mock.callsBeforeReserve)
  await expect(page.getByRole('button', { name: 'Ghế A1, đã có người', exact: true })).toBeDisabled()
  await expect(page).toHaveURL(new RegExp(`/bus/trip/${tripId}`))
  mock.assertNoErrors()
})

test('khách chưa đăng nhập được yêu cầu đăng nhập trước khi giữ ghế', async ({ page }) => {
  const mock = await setup(page, { role: 'guest' })
  await page.goto(search)
  await chooseSeats(page, 'direct')
  await expect(page.locator('.ft-auth-dialog')).toBeVisible()
  expect(mock.calls.filter((c) => c.name === 'bus_reserve')).toHaveLength(0)
  mock.assertNoErrors()
})

for (const method of ['online', 'direct']) test(`vé giả lập lưu lại sau tải trang, xem trong tài khoản và huỷ không cần ngân hàng (${method})`, async ({ page }, info) => {
  const mock = await setup(page, { simulated: true })
  await page.goto(search)
  await expect(page.getByText('FoodTrip · Giả lập', { exact: true }).last()).toBeVisible()
  await chooseSeats(page, method, true)
  await expect(page.getByTestId('bus-ticket')).toBeVisible()
  await expect(page.getByRole('img', { name: /VietQR/ })).toHaveCount(0)
  if (method === 'online') {
    await page.getByRole('button', { name: 'Xác nhận thanh toán giả lập', exact: true }).click()
    await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận thanh toán giả lập')
  } else await expect(page.getByTestId('bus-ticket')).toContainText('Vé giả lập đã xác nhận')
  await page.reload()
  await expect(page.getByTestId('bus-ticket')).toContainText('A1, A2')
  await page.locator('a[href="/bookings#bus"]').click()
  await expect(page.locator('#bus')).toContainText('FoodTrip · Giả lập')
  await page.locator(`#bus a[href="/bus/ticket/${ticketId}"]`).click()
  await page.getByRole('button', { name: 'Huỷ vé', exact: true }).click()
  await expect(page.getByLabel('Ngân hàng', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Xác nhận huỷ', exact: true }).click()
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  if (method === 'online') await expect(page.getByTestId('bus-ticket')).toContainText('giả lập. Không có giao dịch ngân hàng.')
  expect(mock.bankRequests).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.screenshot({ path: info.outputPath('simulated-ticket.png'), fullPage: true })
  mock.assertNoErrors()
})

test('virtual bus seats can be saved for combined checkout',async({page})=>{
 await setup(page,{simulated:true})
 await page.goto(search)
 await page.getByRole('link',{name:'Chọn ghế',exact:true}).click()
 await expect(page.getByRole('button',{name:'Ghế A3, đã có người',exact:true})).toBeDisabled()
 for(const seat of ['A1','A2'])await page.getByRole('button',{name:'Ghế '+seat,exact:true}).click()
 await expect(page.getByRole('button',{name:'Lưu vé & xem lịch trình'})).toBeEnabled()
})
