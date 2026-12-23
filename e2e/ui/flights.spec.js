import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { AIRPORTS } from '../../src/lib/gettingThere.js'
import { flightSeatLabel, lastDemoFlightDate } from '../../src/lib/flights.js'

const id = '70000000-0000-4000-8000-000000000001'
const out = { id: '70000000-0000-4000-8000-000000000002', origin: 'SGN', destination: 'DAD', departs_at: '2027-02-09T07:30:00+07:00', arrives_at: '2027-02-09T09:10:00+07:00', price: 1000000, seats_left: 72, is_demo: true, airline: 'FoodTrip Air Demo', number: 'FTD-0730' }
const back = { ...out, id: '70000000-0000-4000-8000-000000000003', origin: 'DAD', destination: 'SGN', departs_at: '2027-02-11T07:30:00+07:00', arrives_at: '2027-02-11T09:10:00+07:00' }

test('all airport options and four far-future Demo flights remain selectable',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}),calls=[]
  const date=lastDemoFlightDate()
  await page.route('**/rpc/flight_demo_search',r=>{
    const body=r.request().postDataJSON();calls.push(body)
    return r.fulfill({json:['07:30','13:00','19:30','23:45'].map((hour,i)=>({...out,id:`flight-${i}`,origin:body.p_from,destination:body.p_to,departs_at:`${body.p_date}T${hour}:00+07:00`,arrives_at:new Date(Date.parse(`${body.p_date}T${hour}:00+07:00`)+100*60000).toISOString()}))})
  })
  await page.goto(`/tickets?type=flight&from=cah&to=din&date=${date}&people=2`)
  for(const name of ['Sân bay đi','Sân bay đến'])await expect(page.getByRole('combobox',{name,exact:true}).locator('option')).toHaveCount(AIRPORTS.length)
  await expect(page.getByRole('combobox',{name:'Sân bay đi',exact:true})).toHaveValue('CAH')
  await expect(page.getByRole('combobox',{name:'Sân bay đến',exact:true})).toHaveValue('DIN')
  await expect(page.getByLabel('Ngày đi',{exact:true})).toHaveAttribute('max',date)
  await expect(page.getByRole('region',{name:'Chọn lượt đi'}).getByRole('button',{name:'Chọn chuyến',exact:true})).toHaveCount(4)
  await expect(page.getByRole('heading',{level:1,name:'Tìm chuyến bay'})).toBeVisible()
  await page.screenshot({path:`test-results/layout-flight-${page.viewportSize().width}.png`, animations:'disabled'})
  expect(calls[0]).toEqual({p_from:'CAH',p_to:'DIN',p_date:date})
  await page.getByRole('region',{name:'Chọn lượt đi'}).getByRole('button',{name:'Chọn chuyến',exact:true}).last().click()
  await expect(page.getByText("22 sân bay mô phỏng. Đặt trước tối đa 365 ngày. Giá và giờ bay minh hoạ.",{exact:true})).toBeVisible()
  await page.getByRole('combobox',{name:'Sân bay đến',exact:true}).selectOption('CAH')
  await expect(page.getByRole('alert')).toContainText('Chọn hai sân bay khác nhau')
  await expect(page.getByRole('button',{name:'Tìm chuyến bay',exact:true})).toBeDisabled()
  await page.getByRole('combobox',{name:'Sân bay đến',exact:true}).selectOption('DIN')
  await page.getByRole('navigation',{name:'Loại vé'}).getByRole('link',{name:'Xe khách',exact:true}).click()
  await expect(page).toHaveURL(/from=ca-mau&to=dien-bien-phu/)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})
async function setup(page, { role = 'customer', broken = false, lost = false, lookupBroken = false } = {}) {
  const mock = await mockBackend(page, { role })
  let ticket = null, fail = broken, mapFails=false,lookupFails=lookupBroken
  const occupied=new Map()
  const calls = []
  await page.route('**/rest/v1/rpc/flight_demo_*', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1), body = route.request().postDataJSON()
    calls.push({ name, body })
    if (fail && name === 'flight_demo_search') return route.fulfill({ status: 503, json: { message: 'network-unavailable' } })
    let data = null
    if (name === 'flight_demo_search') data = [body.p_from === 'SGN' ? out : back]
    if(name==='flight_demo_seatmap'){
      if(mapFails)return route.fulfill({status:503,json:{message:'offline'}})
      data={...(body.p_flight===out.id?out:back),taken:occupied.get(body.p_flight)??[]}
    }
    if(name==='flight_demo_for_request'){if(lookupFails)return route.fulfill({status:503,json:{message:'offline'}});data=ticket}
    if (name === 'flight_demo_reserve_seats') {
      expect(body.p_total).toBe((body.p_back ? 2000000 : 1000000) * body.p_names.length)
      ticket = { id, status: 'held', state_token:'held-v1', payment_status: 'unpaid', total_price: body.p_total, passengers: body.p_names, phone: body.p_phone, hold_until: new Date(Date.now() + 900000).toISOString(), is_demo: true, legs: [out, ...(body.p_back ? [back] : [])].map((f,index) => ({ ...f, seats: (index?body.p_back_seats:body.p_out_seats).map(flightSeatLabel) })) }
      data = ticket
      if(lost)return route.abort('failed')
    }
    if (name === 'flight_demo_ticket') data = ticket
    if (name === 'flight_demo_my_tickets') data = ticket ? [ticket] : []
    if (name === 'flight_demo_confirm') data = ticket = { ...ticket, status: 'confirmed', state_token:'paid-v1', payment_status: 'paid', hold_until: null }
    if (name === 'flight_demo_cancel_checked') data = ticket = { ...ticket, status: 'cancelled', state_token:'cancelled-v1', payment_status: ticket.payment_status === 'paid' ? 'refunded' : 'unpaid', refund_amount: ticket.payment_status === 'paid' ? ticket.total_price : 0 }
    return route.fulfill({ json: data })
  })
  return { ...mock, calls, recover: () => { fail = false;mapFails=false },take:(id,seats)=>occupied.set(id,seats),breakMap:()=>{mapFails=true},recoverLookup:()=>{lookupFails=false} }
}

test('round-trip Demo flight: choose, hold, confirm, reload, history and refund stay on FoodTrip', async ({ page }) => {
  const mock = await chooseRoundTrip(page)
  await page.screenshot({ path: `test-results/native-flights-${page.viewportSize().width}.png`, fullPage: true })
  await page.getByRole('button', { name: "Giữ chỗ", exact: true }).click()
  await page.waitForURL(/\/flights\/ticket\//)
  await expect(page.getByTestId('flight-ticket')).toContainText('1A')
  await expect(page.getByTestId('flight-ticket')).toContainText('Lượt về')
  await page.getByRole('button', { name: "Xác nhận thanh toán mô phỏng", exact: true }).click()
  await expect(page.getByTestId('flight-ticket')).toContainText("Đã xác nhận mô phỏng")
  await page.reload()
  await expect(page.getByTestId('flight-ticket')).toContainText("Đã xác nhận mô phỏng")
  await page.getByRole('link', { name: 'Vé máy bay của tôi', exact: true }).click()
  await expect(page.locator(`#flights a[href="/flights/ticket/${id}"]`)).toContainText("Đã xác nhận mô phỏng")
  await page.locator(`#flights a[href="/flights/ticket/${id}"]`).click()
  await page.getByRole('button', { name: "Huỷ vé", exact: true }).click()
  await page.getByRole('button', { name: "Xác nhận huỷ mô phỏng", exact: true }).click()
  await expect(page.getByTestId('flight-ticket')).toContainText("Đã hoàn 4.000.000₫ mô phỏng")
  expect(mock.calls.filter(c => c.name === 'flight_demo_reserve_seats')).toHaveLength(1)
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
  await page.getByRole('region',{name:'Ghế lượt đi',exact:true}).getByRole('button',{name:'Ghế 1A',exact:true}).click()
  await page.getByLabel('Họ tên hành khách 1', { exact: true }).fill('Demo An')
  await page.getByLabel('Số điện thoại liên hệ', { exact: true }).fill('0900000000')
  await page.getByRole('button', { name: "Giữ chỗ", exact: true }).click()
  await expect(page.getByTestId('flight-ticket')).toContainText('Đang giữ chỗ')
  await page.getByRole('button', { name: "Huỷ vé", exact: true }).click()
  await page.getByRole('button', { name: "Xác nhận huỷ mô phỏng", exact: true }).click()
  await expect(page.getByTestId('flight-ticket')).toContainText('Đã huỷ')
  await expect(page.getByTestId('flight-ticket')).not.toContainText('Đã hoàn')
  mock.assertNoErrors()
})

test('seat collisions and seat-map read failures block checkout until resolved',async({page})=>{
  const mock=await setup(page)
  await page.goto('/flights?from=SGN&to=DAD&date=2027-02-09&people=1')
  await page.getByRole('button',{name:'Chọn chuyến',exact:true}).click()
  const seats=page.getByRole('region',{name:'Ghế lượt đi',exact:true}),submit=page.getByRole('button',{name:"Lưu vé & xem lịch trình",exact:true})
  await expect(submit).toBeDisabled()
  await seats.getByRole('button',{name:'Ghế 1A',exact:true}).click()
  await expect(submit).toBeEnabled()
  mock.take(out.id,[1]);await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(seats.getByRole('alert')).toContainText('Một ghế bạn chọn vừa có người giữ')
  await expect(submit).toBeDisabled()
  await seats.getByRole('button',{name:'Ghế 1A, đã có người, bỏ chọn',exact:true}).click()
  await seats.getByRole('button',{name:'Ghế 1B',exact:true}).click()
  await expect(submit).toBeEnabled()
  mock.breakMap();await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('alert')).toContainText('Chưa cập nhật được sơ đồ ghế')
  await expect(submit).toBeDisabled()
  mock.recover();await page.getByRole('button',{name:'Tải lại ghế',exact:true}).click()
  await expect(seats.getByRole('button',{name:'Ghế 1B',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(submit).toBeEnabled()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})

test('lost seat-reservation response recovers the original booking',async({page})=>{
  const mock=await setup(page,{lost:true})
  await page.goto('/flights?from=SGN&to=DAD&date=2027-02-09&people=1')
  await page.getByRole('button',{name:'Chọn chuyến',exact:true}).click()
  await page.getByRole('region',{name:'Ghế lượt đi',exact:true}).getByRole('button',{name:'Ghế 12F',exact:true}).click()
  await page.getByLabel('Họ tên hành khách 1',{exact:true}).fill('Demo recovered seat')
  await page.getByLabel('Số điện thoại liên hệ',{exact:true}).fill('0900000000')
  await page.getByRole('button',{name:"Giữ chỗ",exact:true}).click()
  await expect(page.getByTestId('flight-ticket')).toContainText('12F')
  expect(mock.calls.filter(c=>c.name==='flight_demo_reserve_seats')).toHaveLength(1)
  expect(mock.calls.filter(c=>c.name==='flight_demo_for_request')).toHaveLength(1)
  mock.assertNoErrors()
})

test('failed response and recovery retry keep the exact original seat request',async({page})=>{
  const mock=await setup(page,{lost:true,lookupBroken:true})
  await page.goto('/flights?from=SGN&to=DAD&date=2027-02-09&people=1')
  await page.getByRole('button',{name:'Chọn chuyến',exact:true}).click()
  await page.getByRole('region',{name:'Ghế lượt đi',exact:true}).getByRole('button',{name:'Ghế 12F',exact:true}).click()
  await page.getByLabel('Họ tên hành khách 1',{exact:true}).fill('Demo uncertain request')
  await page.getByLabel('Số điện thoại liên hệ',{exact:true}).fill('0900000000')
  await page.getByRole('button',{name:"Giữ chỗ",exact:true}).click()
  await expect(page.getByText(/Chưa nhận được kết quả đặt vé/)).toBeVisible()
  await expect(page.getByLabel('Họ tên hành khách 1',{exact:true})).toBeDisabled()
  await expect(page.getByRole('button',{name:'Tìm chuyến bay',exact:true})).toBeDisabled()
  mock.recoverLookup()
  await page.getByRole('button',{name:'Kiểm tra lại yêu cầu đặt vé',exact:true}).click()
  await expect(page.getByTestId('flight-ticket')).toContainText('12F')
  const requests=mock.calls.filter(c=>c.name==='flight_demo_reserve_seats')
  expect(requests).toHaveLength(2);expect(requests[1].body).toEqual(requests[0].body)
  mock.assertNoErrors()
})

async function chooseRoundTrip(page) {
  const mock = await setup(page)
  await page.goto('/flights?from=SGN&to=DAD&date=2027-02-09&back=2027-02-11&people=2')
  await expect(page.getByTestId('flight-demo-notice')).toContainText('không xuất vé hãng')
  await page.getByRole('region', { name: 'Chọn lượt đi' }).getByRole('button', { name: 'Chọn chuyến', exact: true }).click()
  await page.getByRole('region', { name: 'Chọn lượt về' }).getByRole('button', { name: 'Chọn chuyến', exact: true }).click()
  for(const [leg,seats] of [['Ghế lượt đi',['1F','1A']],['Ghế lượt về',['3A','3B']]])for(const seat of seats)await page.getByRole('region',{name:leg,exact:true}).getByRole('button',{name:`Ghế ${seat}`,exact:true}).click()
  await page.getByLabel('Họ tên hành khách 1', { exact: true }).fill('Demo Nguyen An')
  await page.getByLabel('Họ tên hành khách 2', { exact: true }).fill('Demo Tran Binh')
  await page.getByLabel('Số điện thoại liên hệ', { exact: true }).fill('0900000000')
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  return mock
}

test('round-trip seats return to the planner for review before payment',async({page})=>{
  const mock = await chooseRoundTrip(page)
  await page.getByRole('button',{name:'Lưu vé & xem lịch trình',exact:true}).click()
  await expect(page).toHaveURL(/\/plan$/)
  const summary = page.getByRole('region',{name:'Dịch vụ đã chọn'})
  await expect(summary).toContainText('1F')
  await expect(summary).toContainText('3B')
  await page.reload()
  await expect(summary).toContainText('3B')
  await summary.getByRole('button',{name:'Bỏ chọn vé máy bay'}).click()
  await expect(summary).toHaveCount(0)
  expect(mock.calls.filter(c=>c.name==='flight_demo_reserve_seats')).toHaveLength(0)
  mock.assertNoErrors()
})
