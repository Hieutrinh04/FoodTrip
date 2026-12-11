import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const outId = '80000000-0000-4000-8000-000000000001'
const backId = '80000000-0000-4000-8000-000000000002'
const ticketId = '80000000-0000-4000-8000-000000000003'
const operator = { id: '80000000-0000-4000-8000-000000000004', name: 'Demo Round Trip' }
const layout = { decks: 1, rows: 1, cols: 2, seats: [{ code: 'A1', deck: 0, row: 0, col: 0 }, { code: 'A2', deck: 0, row: 0, col: 1 }] }
const out = { id: outId, price: 200000, seats_left: 2, bookable: true, taken: [], layout, operator, vehicle: { name: 'Demo Coach', kind: 'limousine' }, payment: { online: true, direct: true }, departs_at: '2027-06-20T10:00:00+07:00', arrives_at: '2027-06-20T16:00:00+07:00', route: { from_stop: 'hanoi', to_stop: 'sapa', from_name: 'Hà Nội', to_name: 'Sa Pa', pickup: 'Bến xe Mỹ Đình', dropoff: 'Văn phòng Sa Pa', duration_minutes: 360, free_cancel_hours: 24 } }
const back = { ...out, id: backId, price: 250000, departs_at: '2027-06-22T12:00:00+07:00', arrives_at: '2027-06-22T18:00:00+07:00', route: { ...out.route, from_stop: 'sapa', to_stop: 'hanoi', from_name: 'Sa Pa', to_name: 'Hà Nội', pickup: 'Văn phòng Sa Pa', dropoff: 'Bến xe Mỹ Đình' } }
async function setup(page, brokenReturn = false) {
  const mock = await mockBackend(page, { role: 'customer' })
  let ticket = null, fail = brokenReturn
  const calls = []
  await page.route('**/rest/v1/rpc/bus_*', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1), body = route.request().postDataJSON()
    calls.push({ name, body })
    let json = []
    if (name === 'bus_search') {
      if (body.p_from === 'sapa' && fail) return route.fulfill({ status: 503, json: { message: 'network-unavailable' } })
      json = [body.p_from === 'sapa' ? back : out]
    }
    if (name === 'bus_trip_detail') json = body.p_trip === backId ? back : out
    if (name === 'bus_reserve') json = ticket = { id: ticketId, trip: body.p_trip === backId ? back : out, seats: body.p_seats, passenger_name: body.p_name, phone: body.p_phone, total_price: body.p_expected_total, status: 'confirmed', payment_method: body.p_method, payment_status: 'unpaid', payment_code: 'FT1234567890' }
    if (name === 'bus_ticket') json = ticket
    if (name === 'bus_refund_quote') json = { cancellable: true, unpaid: true, refund: 0 }
    if (name === 'bus_cancel_ticket') json = ticket = { ...ticket, status: 'cancelled' }
    return route.fulfill({ json })
  })
  return { ...mock, calls, recover: () => { fail = false } }
}

test('bus round trip searches both directions and keeps the journey through seats and ticket', async ({ page }) => {
  const mock = await setup(page)
  await page.goto('/tickets?type=bus&from=hanoi&to=sapa&date=2027-06-20&people=2')
  await expect(page.getByRole('radio', { name: 'Một chiều', exact: true })).toBeChecked()
  await expect(page.getByLabel('Ngày về', { exact: true })).toHaveCount(0)
  await page.getByRole('radio', { name: 'Khứ hồi', exact: true }).check()
  await expect(page.getByLabel('Ngày về', { exact: true })).toHaveAttribute('min', '2027-06-20')
  await page.getByLabel('Ngày về', { exact: true }).fill('2027-06-22')
  await page.getByRole('button', { name: 'Tìm chuyến', exact: true }).click()
  const outbound = page.getByRole('region', { name: 'Lượt đi', exact: true })
  const inbound = page.getByRole('region', { name: 'Lượt về', exact: true })
  await expect(outbound.getByTestId('bus-departure')).toHaveCount(1)
  await expect(inbound.getByTestId('bus-departure')).toHaveCount(1)
  await expect(page.getByRole('complementary', { name: 'Thông tin tìm vé' })).toContainText('900.000')
  expect(mock.calls.some(c => c.name === 'bus_search' && c.body.p_from === 'sapa' && c.body.p_to === 'hanoi' && c.body.p_date === '2027-06-22')).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: `test-results/bus-round-trip-${page.viewportSize().width}.png`, fullPage: true })
  await outbound.getByRole('link', { name: 'Chọn ghế', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Danh sách chuyến', exact: true })).toHaveAttribute('href', /back=2027-06-22/)
  await page.getByRole('button', { name: 'Ghế A1', exact: true }).click()
  await page.getByRole('button', { name: 'Ghế A2', exact: true }).click()
  await page.getByLabel('Họ tên người đi', { exact: true }).fill('Demo khứ hồi')
  await page.getByLabel('Số điện thoại', { exact: true }).fill('0900000000')
  await page.getByRole('radio', { name: /Trả nhà xe khi lên xe/ }).check()
  await page.getByRole('button', { name: 'Giữ ghế', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Vé lượt đi trong hành trình khứ hồi', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tìm chuyến về', exact: true })).toHaveAttribute('href', '/tickets?type=bus&from=sapa&to=hanoi&date=2027-06-22&people=2')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Xem lại cả hai lượt', exact: true })).toHaveAttribute('href', /back=2027-06-22/)
  await page.getByRole('button', { name: 'Huỷ vé', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận huỷ', exact: true }).click()
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  await expect(page.getByRole('link', { name: 'Tìm chuyến về', exact: true })).toHaveCount(0)
  expect(mock.calls.filter(c => c.name === 'bus_reserve')).toHaveLength(1)
  mock.assertNoErrors()
})

test('return-search errors keep outbound results and switching to one-way removes return search', async ({ page }) => {
  const mock = await setup(page, true)
  await page.goto('/tickets?type=bus&from=hanoi&to=sapa&date=2027-06-20&back=2027-06-22&people=2')
  const outbound = page.getByRole('region', { name: 'Lượt đi', exact: true }), inbound = page.getByRole('region', { name: 'Lượt về', exact: true })
  await expect(outbound.getByRole('link', { name: 'Chọn ghế', exact: true })).toBeVisible()
  await expect(inbound.getByRole('heading', { name: 'Chưa tải được danh sách chuyến.', exact: true })).toBeVisible()
  mock.recover()
  await inbound.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(inbound.getByRole('link', { name: 'Chọn ghế', exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Một chiều', exact: true }).check()
  await page.getByRole('button', { name: 'Tìm chuyến', exact: true }).click()
  await expect(page).not.toHaveURL(/back=/)
  await expect(page.getByLabel('Ngày về', { exact: true })).toHaveCount(0)
  await expect(page.getByTestId('bus-return-results')).toHaveCount(0)
  mock.assertNoErrors()
})
