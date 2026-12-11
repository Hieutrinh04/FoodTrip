import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const id = '70000000-0000-4000-8000-000000000001'
const out = { id: '70000000-0000-4000-8000-000000000002', origin: 'SGN', destination: 'DAD', departs_at: '2027-02-09T07:30:00+07:00', arrives_at: '2027-02-09T09:10:00+07:00', price: 1000000, seats_left: 72, is_demo: true, airline: 'FoodTrip Air Demo', number: 'FTD-0730' }
const back = { ...out, id: '70000000-0000-4000-8000-000000000003', origin: 'DAD', destination: 'SGN', departs_at: '2027-02-11T07:30:00+07:00', arrives_at: '2027-02-11T09:10:00+07:00' }
async function setup(page, { role = 'customer', broken = false } = {}) {
  const mock = await mockBackend(page, { role })
  let ticket = null, fail = broken
  const calls = []
  await page.route('**/rest/v1/rpc/flight_demo_*', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1), body = route.request().postDataJSON()
    calls.push({ name, body })
    if (fail && name === 'flight_demo_search') return route.fulfill({ status: 503, json: { message: 'network-unavailable' } })
    let data = null
    if (name === 'flight_demo_search') data = [body.p_from === 'SGN' ? out : back]
    if (name === 'flight_demo_reserve') {
      expect(body.p_total).toBe((body.p_back ? 2000000 : 1000000) * body.p_names.length)
      ticket = { id, status: 'held', payment_status: 'unpaid', total_price: body.p_total, passengers: body.p_names, phone: body.p_phone, hold_until: new Date(Date.now() + 900000).toISOString(), is_demo: true, legs: [out, ...(body.p_back ? [back] : [])].map(f => ({ ...f, seats: body.p_names.map((_, i) => `1${'ABCDEF'[i]}`) })) }
      data = ticket
    }
    if (name === 'flight_demo_ticket') data = ticket
    if (name === 'flight_demo_my_tickets') data = ticket ? [ticket] : []
    if (name === 'flight_demo_confirm') data = ticket = { ...ticket, status: 'confirmed', payment_status: 'paid', hold_until: null }
    if (name === 'flight_demo_cancel') data = ticket = { ...ticket, status: 'cancelled', payment_status: ticket.payment_status === 'paid' ? 'refunded' : 'unpaid', refund_amount: ticket.payment_status === 'paid' ? ticket.total_price : 0 }
    return route.fulfill({ json: data })
  })
  return { ...mock, calls, recover: () => { fail = false } }
}

test('round-trip Demo flight: choose, hold, confirm, reload, history and refund stay on FoodTrip', async ({ page }) => {
  const mock = await setup(page)
  await page.goto('/flights?from=SGN&to=DAD&date=2027-02-09&back=2027-02-11&people=2')
  await expect(page.getByTestId('flight-demo-notice')).toContainText('không thu tiền ngân hàng')
  await page.getByRole('region', { name: 'Chọn lượt đi' }).getByRole('button', { name: 'Chọn chuyến', exact: true }).click()
  await page.getByRole('region', { name: 'Chọn lượt về' }).getByRole('button', { name: 'Chọn chuyến', exact: true }).click()
  await page.getByLabel('Họ tên hành khách 1', { exact: true }).fill('Demo Nguyen An')
  await page.getByLabel('Họ tên hành khách 2', { exact: true }).fill('Demo Tran Binh')
  await page.getByLabel('Số điện thoại liên hệ', { exact: true }).fill('0900000000')
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.screenshot({ path: `test-results/native-flights-${page.viewportSize().width}.png`, fullPage: true })
  await page.getByRole('button', { name: 'Giữ chỗ Demo', exact: true }).click()
  await page.waitForURL(/\/flights\/ticket\//)
  await expect(page.getByTestId('flight-ticket')).toContainText('1A')
  await expect(page.getByTestId('flight-ticket')).toContainText('Lượt về')
  await page.getByRole('button', { name: 'Xác nhận thanh toán Demo', exact: true }).click()
  await expect(page.getByTestId('flight-ticket')).toContainText('Đã xác nhận Demo')
  await page.reload()
  await expect(page.getByTestId('flight-ticket')).toContainText('Đã xác nhận Demo')
  await page.getByRole('link', { name: 'Vé máy bay của tôi', exact: true }).click()
  await expect(page.locator(`#flights a[href="/flights/ticket/${id}"]`)).toContainText('Đã xác nhận Demo')
  await page.locator(`#flights a[href="/flights/ticket/${id}"]`).click()
  await page.getByRole('button', { name: 'Huỷ vé Demo', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận huỷ Demo', exact: true }).click()
  await expect(page.getByTestId('flight-ticket')).toContainText('Đã hoàn 4.000.000₫ Demo')
  expect(mock.calls.filter(c => c.name === 'flight_demo_reserve')).toHaveLength(1)
  expect(mock.requests.some(r => r.path.includes('/functions/v1/sepay-create-payment'))).toBe(false)
  mock.assertNoErrors()
})

test('Demo search error retries inside FoodTrip without external booking links', async ({ page }) => {
  const mock = await setup(page, { broken: true })
  await page.goto('/flights?from=SGN&to=DAD&date=2027-02-09&people=1')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('main a[href^="https:"]')).toHaveCount(0)
  mock.recover()
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Chọn chuyến', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Chọn chuyến', exact: true }).click()
  await page.getByLabel('Họ tên hành khách 1', { exact: true }).fill('Demo An')
  await page.getByLabel('Số điện thoại liên hệ', { exact: true }).fill('0900000000')
  await page.getByRole('button', { name: 'Giữ chỗ Demo', exact: true }).click()
  await expect(page.getByTestId('flight-ticket')).toContainText('Đang giữ chỗ')
  await page.getByRole('button', { name: 'Huỷ vé Demo', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận huỷ Demo', exact: true }).click()
  await expect(page.getByTestId('flight-ticket')).toContainText('Đã huỷ')
  await expect(page.getByTestId('flight-ticket')).not.toContainText('Đã hoàn')
  mock.assertNoErrors()
})
