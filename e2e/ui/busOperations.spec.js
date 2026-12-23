import { openSection } from '../fixtures/portal.js'
import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const opId = '50000000-0000-4000-8000-000000000001'
const tripId = '50000000-0000-4000-8000-000000000002'
const ticketId = '50000000-0000-4000-8000-000000000003'

async function setup(page) {
  const mock = await mockBackend(page, { role: 'customer' })
  let broken = '', paid = false, gross = 100000, staff = []
  let release = null, hold = false
  let operatorRole = 'owner'
  const calls = []
  const payment = { online: true, direct: true }
  const trip = { id: tripId, departs_at: '2027-06-20T07:00:00+07:00', price: 200000, sold: 1, seat_count: 30, status: 'open', vehicle: { name: 'Demo Coach' }, route: { from_name: 'Hà Nội', to_name: 'Sa Pa' } }
  await page.route('**/rest/v1/rpc/bus_*', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    const body = route.request().postDataJSON()
    calls.push({ name, body })
    if (name === broken) return route.fulfill({ status: 503, json: { message: 'network-unavailable' } })
    let data = []
    if (name === 'bus_my_operators') data = [{ id: opId, name: 'Demo Bus', status: 'approved', role: operatorRole, commission_pct: 10, payment: { ...payment } }]
    if (name === 'bus_operator_overview') data = { vehicles: [], routes: [], trips: [trip] }
    if (name === 'bus_trip_manifest') data = [{ id: ticketId, seats: ['01'], passenger_name: 'Khách kiểm thử có tên dài trên điện thoại', phone: '0900000000', total_price: 200000, payment_code: 'FT12345678901234567890', status: paid ? 'boarded' : 'confirmed', payment_method: 'direct', payment_status: paid ? 'paid' : 'unpaid' }]
    if (name === 'bus_mark_ticket') { if (hold) await new Promise(resolve => { release = resolve }); paid = true }
    if (name === 'bus_operator_statement') data = { unsettled: { count: 1, gross, paid_online: gross, commission: 10000, net: gross - 10000 }, settlements: [] }
    if (name === 'bus_team') data = staff
    if (name === 'bus_set_payment_options') {
      if (hold) await new Promise(resolve => { release = resolve })
      payment.online = body.p_online; payment.direct = body.p_direct
    }
    return route.fulfill({ json: data })
  })
  return { ...mock, calls, fail: name => { broken = name }, recover: () => { broken = '' }, setRole: value => { operatorRole = value }, setGross: value => { gross = value }, setStaff: value => { staff = value }, hold: () => { hold = true }, pending: () => !!release, release: () => { hold = false; release?.() } }
}

test('settlement errors have retry, preserve prior totals and refresh on focus', async ({ page }) => {
  const mock = await setup(page)
  mock.fail('bus_operator_statement')
  await page.goto('/partner/bus')
  await openSection(page, 'Thanh toán & đối soát')
  await expect(page.getByRole('alert')).toContainText('Chưa cập nhật được đối soát')
  mock.recover()
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.locator('dl > div').filter({ hasText: 'Doanh thu' })).toContainText('100.000')
  mock.fail('bus_operator_statement')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('alert')).toContainText('Chưa cập nhật được đối soát')
  await expect(page.locator('dl > div').filter({ hasText: 'Doanh thu' })).toContainText('100.000')
  mock.recover(); mock.setGross(300000)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.locator('dl > div').filter({ hasText: 'Doanh thu' })).toContainText('300.000')
  await expect(page.getByRole('alert')).toHaveCount(0)
  mock.assertNoErrors()
})

test('staff errors are not mistaken for an empty list and focus refreshes membership', async ({ page }) => {
  const mock = await setup(page)
  mock.fail('bus_team')
  await page.goto('/partner/bus')
  await openSection(page, 'Nhân viên')
  await expect(page.getByRole('alert')).toContainText('Chưa cập nhật được nhân viên')
  await expect(page.getByText('Chưa có nhân viên.', { exact: true })).toHaveCount(0)
  mock.recover()
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByText('Chưa có nhân viên.', { exact: true })).toBeVisible()
  mock.setStaff([{ user_id: 'staff', email: 'staff@example.test', role: 'staff' }])
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('staff@example.test', { exact: true })).toBeVisible()
  await expect(page.getByText('nhân viên', {exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Gỡ staff@example.test'})).toBeVisible()
  mock.assertNoErrors()
})

test('a failed overview refresh keeps the operator form and entered payout information', async ({ page }) => {
  const mock = await setup(page)
  await page.goto('/partner/bus')
  await openSection(page, 'Thanh toán & đối soát')
  await page.getByLabel('Ngân hàng', { exact: true }).fill('TEST BANK')
  mock.fail('bus_operator_overview')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Ngân hàng', { exact: true })).toHaveValue('TEST BANK')
  mock.recover()
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByLabel('Ngân hàng', { exact: true })).toHaveValue('TEST BANK')
  mock.assertNoErrors()
})

test('payment options cannot race while saving and reflect the accepted server state', async ({ page }) => {
  const mock = await setup(page)
  await page.goto('/partner/bus')
  await openSection(page, 'Thanh toán & đối soát')
  mock.hold()
  const online = page.getByRole('checkbox', { name: /Trả trước qua FoodTrip/ })
  const direct = page.getByRole('checkbox', { name: /Trả nhà xe khi lên xe/ })
  await online.click()
  try {
    await expect.poll(mock.pending).toBe(true)
    await expect(online).toBeDisabled()
    await expect(direct).toBeDisabled()
    expect(mock.calls.filter(c => c.name === 'bus_set_payment_options')).toHaveLength(1)
    mock.release()
    await expect(online).toBeEnabled()
    await expect(online).not.toBeChecked()
    await expect(direct).toBeChecked()
  } finally { mock.release() }
  mock.assertNoErrors()
})

test('passenger check-in prevents double submission, records collection and fits the screen', async ({ page }) => {
  const mock = await setup(page)
  await page.goto('/partner/bus')
  await page.getByRole('button', { name: 'Danh sách khách', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Danh sách khách' })
  await expect(dialog.getByTestId('manifest-ticket')).toContainText('Cần thu')
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await expect(dialog.getByRole('button', { name: 'Đóng', exact: true })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('button', { name: 'Vắng', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Đóng', exact: true })).toBeFocused()
  await page.screenshot({ path: `test-results/bus-manifest-${page.viewportSize().width}.png` })
  mock.hold()
  await dialog.getByRole('button', { name: 'Đã thu tiền · Lên xe', exact: true }).click()
  try {
    await expect.poll(mock.pending).toBe(true)
    await expect(dialog.getByRole('button', { name: 'Vắng', exact: true })).toBeDisabled()
    mock.release()
    await expect(dialog.getByTestId('manifest-ticket')).toContainText('Đã thu trực tiếp')
    await expect(dialog.getByTestId('manifest-ticket')).not.toContainText('Cần thu')
    await expect(dialog.getByTestId('manifest-ticket')).toContainText('Đã lên xe')
    expect(mock.calls.filter(c => c.name === 'bus_mark_ticket')).toHaveLength(1)
  } finally { mock.release() }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Danh sách khách', exact: true })).toBeFocused()
  mock.assertNoErrors()
})

test('an owner changed to staff leaves the financial screen on the next refresh', async ({ page }) => {
  const mock = await setup(page)
  await page.goto('/partner/bus')
  await openSection(page, 'Thanh toán & đối soát')
  await expect(page.getByLabel('Ngân hàng', { exact: true })).toBeVisible()
  mock.setRole('staff')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.locator('select[aria-controls="portal-content"] option[value="money"]')).toHaveCount(0)
  await expect(page.getByLabel('Ngân hàng', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Danh sách khách', exact: true })).toBeVisible()
  mock.assertNoErrors()
})

test('operator section survives reload and staff cannot open restricted links', async ({page}, info) => {
  const mock = await setup(page)
  if (page.viewportSize().width < 640) await page.setViewportSize({width:320,height:850})
  await page.goto('/partner/bus?operator=' + opId)
  await openSection(page, 'Thanh toán & đối soát')
  await expect(page).toHaveURL(/tab=money/)
  mock.setGross(1234567890)
  await page.reload()
  await expect(page.locator('dl > div').filter({hasText:'Doanh thu'})).toContainText('1.234.567.890')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({path:info.outputPath('settlement.png'),fullPage:true})
  mock.setRole('staff')
  await page.reload()
  await expect(page.locator('#portal-content')).toHaveAttribute('aria-label','Lịch chạy & khách')
  await expect(page.locator('select[aria-controls="portal-content"] option')).toHaveCount(1)
  await expect(page.getByLabel('Ngân hàng', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Danh sách khách',exact:true})).toBeVisible()
  await page.screenshot({path:info.outputPath('staff.png')})
  mock.assertNoErrors()
})

test('coach editor fits six columns',async ({page},info)=>{
  if (page.viewportSize().width < 640) await page.setViewportSize({width:320,height:840})
  const mock = await setup(page)
  await page.goto('/partner/bus?tab=vehicles')
  await page.getByRole('button',{name:/Ghế ngồi 29 chỗ/}).click()
  await page.getByLabel('Cột',{exact:true}).fill('6')
  const deck = page.getByTestId('deck-0')
  await expect(deck.getByRole('button')).toHaveCount(42)
  expect(await deck.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({path:info.outputPath('coach.png'),fullPage:true})
  mock.assertNoErrors()
})
