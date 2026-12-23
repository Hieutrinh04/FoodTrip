import {approveItinerary} from '../fixtures/itineraryReview.js'
import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const outId = '80000000-0000-4000-8000-000000000001'
const backId = '80000000-0000-4000-8000-000000000002'
const ticketId = '80000000-0000-4000-8000-000000000003'
const operator = { id: '80000000-0000-4000-8000-000000000004', name: 'Demo Round Trip' }
const layout = { decks: 1, rows: 1, cols: 2, seats: [{ code: 'A1', deck: 0, row: 0, col: 0 }, { code: 'A2', deck: 0, row: 0, col: 1 }] }
const out = { id: outId, price: 200000, seats_left: 2, bookable: true, taken: [], layout, operator, vehicle: { name: 'Demo Coach', kind: 'limousine' }, payment: { online: true, direct: true }, departs_at: '2027-06-20T10:00:00+07:00', arrives_at: '2027-06-20T16:00:00+07:00', route: { from_stop: 'hanoi', to_stop: 'sapa', from_name: 'Hà Nội', to_name: 'Sa Pa', pickup: 'Bến xe Mỹ Đình', dropoff: 'Văn phòng Sa Pa', duration_minutes: 360, free_cancel_hours: 24 } }
const back = { ...out, id: backId, price: 250000, departs_at: '2027-06-22T12:00:00+07:00', arrives_at: '2027-06-22T18:00:00+07:00', route: { ...out.route, from_stop: 'sapa', to_stop: 'hanoi', from_name: 'Sa Pa', to_name: 'Hà Nội', pickup: 'Văn phòng Sa Pa', dropoff: 'Bến xe Mỹ Đình' } }
async function setup(page, brokenReturn = false, options = {}) {
  const mock = await mockBackend(page, { role: 'customer' })
  let ticket = null, group = null, fail = brokenReturn
  const calls = []
  let lost=Boolean(options.lost), lookupFails=Boolean(options.lookupFails)
  await page.route('**/rest/v1/rpc/bus_*', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1), body = route.request().postDataJSON()
    calls.push({ name, body })
    let json = []
    if (name === 'bus_search') {
      if (body.p_from === 'sapa' && fail) return route.fulfill({ status: 503, json: { message: 'network-unavailable' } })
      json = body.p_from === 'sapa' ? [{...back,...(options.earlyReturn?{departs_at:body.p_date+'T08:00:00+07:00'}:{})}] : Array.from({length:options.outCount??1},(_,i)=>({...out,id:i===0?outId:'80000000-0000-4000-8000-00000000001'+i,...(options.earlyReturn?{arrives_at:'2027-06-22T09:00:00+07:00'}:{})}))
    }
    if (name === 'bus_trip_detail') json = { ...(body.p_trip === backId ? back : out), taken:group ? ['A1','A2'] : [] }
    if (name === 'bus_reserve') json = ticket = { id: ticketId, trip: body.p_trip === backId ? back : out, seats: body.p_seats, passenger_name: body.p_name, phone: body.p_phone, total_price: body.p_expected_total, status: 'confirmed', payment_method: body.p_method, payment_status: 'unpaid', payment_code: 'FT1234567890' }
    if (name === 'bus_reserve_roundtrip') json = group = group ?? { id:ticketId, payment_code:'FTGROUP00001', total_price:900000, status:'held', payment_status:'unpaid', hold_until:new Date(Date.now()+900000).toISOString(), tickets:[out,back].map((trip,i)=>({id: `${ticketId}-${i}`,roundtrip_id:ticketId,trip,seats:i===0?body.p_out_seats:body.p_back_seats,passenger_name:body.p_name,phone:body.p_phone,total_price:trip.price*2,status:'held',payment_status:'unpaid'})) }
    if(name==='bus_reserve_roundtrip' && lost){lost=false;return route.abort('failed')}
    if(name==='bus_roundtrip_for_request') {if(lookupFails){lookupFails=false;return route.abort('failed')}json=group}
    if(name==='bus_cancel_roundtrip_checked' && body.p_quote_token!==(group.payment_status==='paid'?'paid-quote':'unpaid-quote'))return route.fulfill({status:400,json:{message:'quote-changed',code:'22023'}})
    if (name === 'bus_roundtrip_ticket') json = group
    if (name === 'bus_my_roundtrips') json = group ? [group] : []
    if (name === 'bus_my_tickets') json = group?.tickets ?? []
    if (name === 'bus_roundtrip_refund_quote') json = {quote_token:group.payment_status==='paid'?'paid-quote':'unpaid-quote',cancellable:true,ticket_ids:group.tickets.map(k=>k.id),refund:group.payment_status==='paid'?900000:0}
    if (name === 'bus_cancel_roundtrip_checked') json = group = {...group,status:'cancelled',payment_status:'refund_pending',refund_amount:900000,refund_account_set:true,tickets:group.tickets.map(k=>({...k,status:'cancelled',payment_status:'refund_pending',refund_amount:k.total_price}))}
    if (name === 'bus_roundtrip_refund_account') json=group={...group,refund_account_set:true}
    if (name === 'bus_ticket') json = ticket
    if (name === 'bus_refund_quote') json = { quote_token: 'quote-v1', cancellable: true, unpaid: true, refund: 0 }
    if (name === 'bus_cancel_ticket_checked') json = ticket = { ...ticket, status: 'cancelled' }
    return route.fulfill({ json })
  })
  await page.route('**/functions/v1/sepay-create-payment', route => route.fulfill({json:{status:'ok',amount:900000,content:'FTGROUP00001',bank:'QA',accountNumber:'0123456789',qrUrl:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"/>'}}))
  return { ...mock, calls, pay:()=>{ group={...group,status:'confirmed',payment_status:'paid',hold_until:null,tickets:group.tickets.map(k=>({...k,status:'confirmed',payment_status:'paid'}))} }, recover: () => { fail = false } }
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
  await expect(inbound).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Thông tin tìm vé' })).toContainText('900.000')
  expect(mock.calls.some(c => c.name === 'bus_search' && c.body.p_from === 'sapa' && c.body.p_to === 'hanoi' && c.body.p_date === '2027-06-22')).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: `test-results/bus-round-trip-${page.viewportSize().width}.png`, fullPage: true })
  await outbound.getByRole('button', { name:'Chọn chuyến',exact:true }).click()
  await expect(inbound.getByTestId('bus-departure')).toHaveCount(1)
  await expect(page.locator('#bus-leg-back')).toBeFocused()
  await inbound.getByRole('button', { name:'Chọn chuyến',exact:true }).click()
  await expect(page.locator('#bus-selection-next')).toBeFocused()
  await page.screenshot({path:`test-results/bus-guided-next-${page.viewportSize().width}.png`,fullPage:true})
  await page.getByRole('link',{name:'Chọn ghế hai lượt',exact:true}).click()
  const outSeats=page.getByRole('region',{name:'Ghế lượt đi',exact:true}), backSeats=page.getByRole('region',{name:'Ghế lượt về',exact:true})
  const hold=page.getByRole('button',{name:'Giữ ghế và thanh toán chung',exact:true})
  for(const code of ['A1','A2']) await outSeats.getByRole('button',{name:`Ghế ${code}`,exact:true}).click()
  await expect(hold).toBeDisabled()
  await page.getByRole('button',{name:'Tiếp tục: Chọn ghế lượt về',exact:true}).click()
  await expect(page.locator('#bus-roundtrip-seats-back')).toBeFocused()
  for(const code of ['A1','A2']) await backSeats.getByRole('button',{name:`Ghế ${code}`,exact:true}).click()
  await page.getByRole('button',{name:'Tiếp tục: Thông tin hành khách',exact:true}).click()
  await expect(page.locator('#bus-roundtrip-passengers')).toBeFocused()
  await page.getByLabel('Họ tên người đi',{exact:true}).fill('Demo khứ hồi')
  await page.getByLabel('Số điện thoại',{exact:true}).fill('0900000000')
  await hold.click()
  await approveItinerary(page)
  await expect(page.getByRole('heading',{name:'Một mã QR cho cả hai lượt',exact:true})).toBeVisible()
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(1)
  await expect(page.getByRole('article',{name:'Vé lượt đi'})).toContainText('A1, A2')
  await expect(page.getByRole('article',{name:'Vé lượt về'})).toContainText('A1, A2')
  expect(mock.calls.filter(c=>c.name==='bus_reserve_roundtrip')).toHaveLength(1)
  expect(mock.calls.filter(c=>c.name==='bus_reserve')).toHaveLength(0)
  mock.pay()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Đã thanh toán chung cho hai lượt',{exact:true})).toBeVisible()
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Đã thanh toán chung cho hai lượt',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Huỷ đơn khứ hồi',exact:true}).click()
  await expect(page.getByText(/Tổng tiền hoàn: 900.000/)).toBeVisible()
  await page.getByLabel('Ngân hàng',{exact:true}).fill('QA BANK')
  await page.getByLabel('Số tài khoản',{exact:true}).fill('0123456789')
  await page.getByLabel('Chủ tài khoản',{exact:true}).fill('DEMO QA')
  await page.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
  await expect(page.getByTestId('bus-roundtrip-order')).toContainText('FoodTrip đang hoàn 900.000')
  await page.getByRole('button',{name:'Thay đổi tài khoản nhận hoàn',exact:true}).click()
  await page.getByLabel('Ngân hàng',{exact:true}).fill('NEW QA BANK')
  await page.getByLabel('Số tài khoản',{exact:true}).fill('1234567890')
  await page.getByLabel('Chủ tài khoản',{exact:true}).fill('NEW DEMO QA')
  await page.getByRole('button',{name:'Lưu tài khoản',exact:true}).click()
  await expect(page.getByRole('button',{name:'Thay đổi tài khoản nhận hoàn',exact:true})).toBeVisible()
  expect(mock.calls.find(c=>c.name==='bus_roundtrip_refund_account').body).toMatchObject({p_order:ticketId,p_bank:'NEW QA BANK',p_account:'1234567890',p_holder:'NEW DEMO QA'})
  await page.goto('/bookings#bus')
  await expect(page.locator('#bus a[href*="roundtrip/ticket"]')).toHaveCount(1)
  await expect(page.locator('#bus a[href*="/bus/ticket/"]')).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})

test('return-search errors keep outbound results and switching to one-way removes return search', async ({ page }) => {
  const mock = await setup(page, true)
  await page.goto('/tickets?type=bus&from=hanoi&to=sapa&date=2027-06-20&back=2027-06-22&people=2')
  const outbound = page.getByRole('region', { name: 'Lượt đi', exact: true }), inbound = page.getByRole('region', { name: 'Lượt về', exact: true })
  await expect(outbound.getByRole('button', { name: 'Chọn chuyến', exact: true })).toBeVisible()
  await outbound.getByRole('button',{name:'Chọn chuyến',exact:true}).click()
  await expect(inbound.getByRole('heading', { name: 'Chưa tải được danh sách chuyến.', exact: true })).toBeVisible()
  mock.recover()
  await inbound.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(inbound.getByRole('button', { name: 'Chọn chuyến', exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Một chiều', exact: true }).check()
  await page.getByRole('button', { name: 'Tìm chuyến', exact: true }).click()
  await expect(page).not.toHaveURL(/back=/)
  await expect(page.getByLabel('Ngày về', { exact: true })).toHaveCount(0)
  await expect(page.getByTestId('bus-return-results')).toHaveCount(0)
  mock.assertNoErrors()
})

async function selectBoth(page) {
  await page.goto(`/bus/roundtrip?out=${outId}&back=${backId}&people=2`)
  for(const leg of ['Ghế lượt đi','Ghế lượt về']) for(const seat of ['A1','A2']) await page.getByRole('region',{name:leg,exact:true}).getByRole('button',{name:`Ghế ${seat}`,exact:true}).click()
  await page.getByLabel('Họ tên người đi',{exact:true}).fill('Demo reconnect')
  await page.getByLabel('Số điện thoại',{exact:true}).fill('0900000000')
  await page.getByRole('button',{name:'Giữ ghế và thanh toán chung',exact:true}).click()
}
for(const lookupFails of [false,true]) test(`lost reservation response recovers the original order (lookup failure: ${lookupFails})`,async({page})=>{
  const mock=await setup(page,false,{lost:true,lookupFails})
  await selectBoth(page)
  if(lookupFails){
    await expect(page.getByRole('button',{name:'Kiểm tra và tiếp tục đơn',exact:true})).toBeVisible()
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await expect(page.getByLabel('Họ tên người đi',{exact:true})).toBeDisabled()
    await page.getByRole('button',{name:'Kiểm tra và tiếp tục đơn',exact:true}).click()
  }
  await expect(page.getByTestId('bus-roundtrip-order')).toBeVisible()
  const reserves=mock.calls.filter(c=>c.name==='bus_reserve_roundtrip')
  expect(reserves).toHaveLength(lookupFails?2:1)
  if(lookupFails)expect(reserves[0].body).toEqual(reserves[1].body)
  mock.assertNoErrors()
})
test('payment racing cancellation requires reviewing the paid refund and preserves the draft',async({page})=>{
  const mock=await setup(page)
  await selectBoth(page)
  await page.getByRole('button',{name:'Huỷ đơn khứ hồi',exact:true}).click()
  await expect(page.getByText(/Tổng tiền hoàn: 0đ/)).toBeVisible()
  await page.getByLabel('Lý do (không bắt buộc)',{exact:true}).fill('Demo giữ lý do')
  mock.pay()
  await page.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
  await expect(page.getByText(/Điều kiện huỷ hoặc số tiền hoàn vừa thay đổi/)).toBeVisible()
  await expect(page.getByText(/Tổng tiền hoàn: 900.000/)).toBeVisible()
  await expect(page.getByLabel('Lý do (không bắt buộc)',{exact:true})).toHaveValue('Demo giữ lý do')
  await page.getByLabel('Ngân hàng',{exact:true}).fill('QA BANK')
  await page.getByLabel('Số tài khoản',{exact:true}).fill('0123456789')
  await page.getByLabel('Chủ tài khoản',{exact:true}).fill('DEMO QA')
  await page.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
  await expect(page.getByTestId('bus-roundtrip-order')).toContainText('FoodTrip đang hoàn 900.000')
  const cancels=mock.calls.filter(c=>c.name==='bus_cancel_roundtrip_checked')
  expect(cancels.map(c=>c.body.p_quote_token)).toEqual(['unpaid-quote','paid-quote'])
  mock.assertNoErrors()
})


test('several outbound results lead straight to return and stale search cannot book',async({page})=>{
 const mock=await setup(page,false,{outCount:4})
 await page.goto('/tickets?type=bus&from=hanoi&to=sapa&date=2027-06-20&back=2027-06-22&people=2')
 await expect(page.getByTestId('bus-departure')).toHaveCount(4)
 await page.getByRole('button',{name:'Chọn chuyến',exact:true}).first().click()
 await expect(page.locator('#bus-leg-back')).toBeFocused()
 await expect(page.getByTestId('bus-results')).toHaveCount(0)
 await page.getByRole('button',{name:'Chọn chuyến',exact:true}).click()
 await expect(page.getByRole('link',{name:'Chọn ghế hai lượt',exact:true})).toBeVisible()
 await page.getByLabel('Ngày về',{exact:true}).fill('2027-06-23')
 await expect(page.getByRole('link',{name:'Chọn ghế hai lượt',exact:true})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Cập nhật tìm kiếm để chọn',exact:true})).toBeDisabled()
 await page.getByRole('button',{name:'Cập nhật tìm kiếm',exact:true}).click()
 await expect(page.locator('#bus-leg-back')).toBeVisible()
 await expect(page.getByRole('region',{name:'Lựa chọn khứ hồi'})).toContainText("mô phỏng Round Trip")
 await page.getByRole('button',{name:'Đổi chuyến đi',exact:true}).click()
 await expect(page.getByRole('button',{name:'Đã chọn',exact:true})).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
 mock.assertNoErrors()
})

test('overnight arrival explains blocked returns and preserves outbound after changing return date',async({page})=>{
 const mock=await setup(page,false,{earlyReturn:true})
 await page.goto('/tickets?type=bus&from=hanoi&to=sapa&date=2027-06-20&back=2027-06-22&people=2')
 await page.getByRole('button',{name:'Chọn chuyến',exact:true}).click()
 await expect(page.getByRole('button',{name:'Không thể ghép',exact:true})).toBeDisabled()
 await page.getByRole('button',{name:'Đổi ngày về',exact:true}).click()
 await expect(page.getByLabel('Ngày về',{exact:true})).toBeFocused()
 await page.getByLabel('Ngày về',{exact:true}).fill('2027-06-23')
 await page.getByRole('button',{name:'Cập nhật tìm kiếm',exact:true}).click()
 await expect(page.getByRole('region',{name:'Lượt về',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Chọn chuyến',exact:true}).click()
 await expect(page.getByRole('link',{name:'Chọn ghế hai lượt',exact:true})).toBeVisible()
 mock.assertNoErrors()
})
