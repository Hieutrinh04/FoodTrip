import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('admin attention lists late bus payments with the right outcome and no room-matching action', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  await page.route('**/rest/v1/rpc/is_admin', route => route.fulfill({ json: true }))
  const queries = []
  const rows = [
    { id: 801, provider: 'sepay', bus_ticket_id: '60000000-0000-4000-8000-000000000001', payment_code: 'FT1234567890', amount: 200000, content: 'QA bus late payment', outcome: 'seats-gone' },
    { id: 802, provider: 'sepay', bus_ticket_id: '60000000-0000-4000-8000-000000000002', payment_code: 'FT1234567891', amount: 200000, content: 'QA direct ticket payment', outcome: 'pay-operator' },
    { id: 803, provider: 'sepay', bus_ticket_id: '60000000-0000-4000-8000-000000000003', payment_code: 'FT1234567892', amount: 100000, content: 'QA partial bus payment', outcome: 'underpaid' },
    { id: 805, provider:'sepay', bus_roundtrip_id:'60000000-0000-4000-8000-000000000005',payment_code:'FT1234567895',amount:450000,content:'QA grouped bus payment',outcome:'underpaid'},
    { id: 804, provider: 'sepay', booking_id: 'room-1', payment_code: null, amount: 100000, content: 'QA unknown room payment', outcome: 'no-booking' },
  ]
  await page.route('**/rest/v1/payment_transactions*', route => {
    queries.push(new URL(route.request().url()))
    return route.fulfill({ json: rows, headers: { 'content-range': '0-4/5' } })
  })
  await page.goto('/admin?tab=payments')
  await expect(page.getByText('Hết ghế · Cần đối chiếu hoàn tiền', { exact: true })).toBeVisible()
  await expect(page.getByText('Tiền đến cho vé trả nhà xe', { exact: true })).toBeVisible()
  const busRows = page.locator('tr').filter({ hasText: /QA (bus late|direct ticket|partial bus)/ })
  await expect(busRows).toHaveCount(3)
  await expect(busRows.getByRole('button', { name: 'Gán vào đơn', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Gán vào đơn', exact: true })).toHaveCount(1)
  await expect(page.locator('tr').filter({hasText:'QA grouped bus payment'})).toContainText('Vé xe khứ hồi')
  expect(queries.at(-1).searchParams.get('select')).toContain('bus_roundtrip_id')
  const query = queries.at(-1)
  expect(query.searchParams.get('provider')).toBe('eq.sepay')
  expect(query.searchParams.get('outcome')).toContain('seats-gone')
  expect(query.searchParams.get('outcome')).toContain('pay-operator')
  expect(query.searchParams.get('select')).toContain('bus_ticket_id')
  expect(query.searchParams.get('select')).toContain('provider')
  mock.assertNoErrors()
})
