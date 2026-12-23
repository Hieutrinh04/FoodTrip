import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

for (const lang of ['vi','en']) test(`booking lists keep dates, seats, amounts and actions readable (${lang})`, async ({page}) => {
  const vi = lang === 'vi'
  const mock = await mockBackend(page, {role:'customer', lang, theme:vi?'light':'dark'})
  if (!vi && page.viewportSize().width === 375) await page.setViewportSize({width:320, height:800})
  const depart = '2028-01-01T23:15:00Z'
  const back = '2028-01-05T03:00:00Z'
  const hotel = {
    id: 'hotel1', hotel_name: 'Sơn Trà Sea View Hotel', hotel_address: 'Võ Nguyên Giáp, Sơn Trà, Đà Nẵng',
    room_name: 'Superior giường đôi', payment_status: 'pending', payment_method: 'online', fulfillment_status: 'awaiting',
    total_price: 2400000, check_in: '2028-01-02', check_out: '2028-01-05', nights: 3,
  }
  const tour = {
    id: 'tour1', tour_id:'test', title:'Đạp xe làng rau Trà Quế và thúng chai Bảy Mẫu',
    operator_name: 'Hội An Lantern Trails', starts_at: depart, seats: 2, total_price: 1560000,
    meeting_point: 'Bãi xe Hội An, 2 Lê Lợi', status:'confirmed', payment_status:'paid',
  }
  const bus = {
    id: 'bus1', status:'confirmed', total_price:960000, seats:['A1','A2'],
    trip: {route:{from_name:'TP. Hồ Chí Minh',to_name:'Hội An'}, operator:{name:'Phố Biển'}, departs_at:depart},
  }
  const flight = {
    id:'flight1',status:'confirmed',total_price:4100000,transfer_total:4100,
    legs:[
      {id:'out',origin:'SGN',destination:'DAD',departs_at:depart,seats:['1A','1B'],number:'FTD-0615'},
      {id:'back',origin:'DAD',destination:'SGN',departs_at:back,seats:['6F','6E'],number:'FTD-1000'},
    ],
  }
  await page.route('**/rest/v1/bookings?*', r => r.fulfill({json:[hotel, {...hotel,id:'hotel2',hotel_name:'An Bàng Garden Homestay',payment_status:'paid',fulfillment_status:'confirmed'}]}))
  for (const [rpc,json] of Object.entries({
    tour_my_reservations:[tour,{...tour,id:'tour2',title:'Phố cổ Hội An về đêm',status:'requested',payment_status:'unpaid'}],
    bus_my_tickets:[bus], bus_my_roundtrips:[{id:'round',status:'confirmed',total_price:1920000,tickets:[bus,{...bus,id:'bus2',seats:['B9','B10'],trip:{...bus.trip,departs_at:back}}]}],
    flight_demo_my_tickets:[flight,{...flight,id:'flight2',legs:[flight.legs[0]],status:'cancelled',payment_status:'refunded',refund_amount:4100,payment_mode:'bank_demo'}],
  })) await page.route('**/rpc/'+rpc, r=>r.fulfill({json}))
  await page.goto('/bookings')
  await expect(page.locator('#hotels a[href="/pay/hotel1"]')).toBeVisible()
  await expect(page.locator('#hotels')).toContainText('02/01/2028 → 05/01/2028')
  await expect(page.locator('#bus a[href*="roundtrip"]')).toContainText('B9, B10')
  await expect(page.locator('#flights')).toContainText('6F, 6E')
  await expect(page.locator('#tours')).toContainText(tour.title)
  await expect(page.locator('nav a[href$="#journey"]')).toHaveAttribute('aria-current','location')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({path:test.info().outputPath('overview.png'), animations:'disabled'})
  for (const id of ['hotels','tours','bus','flights']) {
    const section = page.locator('#'+id)
    await expect(section.getByText(vi ? 'Giá dịch vụ' : 'Service price',{exact:true})).toHaveCount(2)
    if (id !== 'hotels') await expect(section).toContainText('06:15 · 02/01/2028')
    expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    if (vi) await section.screenshot({path:test.info().outputPath(id+'.png'), animations:'disabled'})
  }
  await page.locator('nav a[href$="#flights"]').click()
  await expect(page.locator('nav a[href$="#flights"]')).toHaveAttribute('aria-current','location')
  if (!vi) await page.locator('#flights').screenshot({path:test.info().outputPath('flights-dark.png'),animations:'disabled'})
  mock.assertNoErrors()
})
