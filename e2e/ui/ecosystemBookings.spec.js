import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test('hotel history refreshes after bank changes and preserves last known data offline',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'})
  let payment='pending',offline=false,reads=0
  await page.route('**/rest/v1/bookings?*',route=>{
    reads++
    if(offline)return route.fulfill({status:503,json:{message:'temporarily unavailable'}})
    return route.fulfill({json:[{id:'93000000-0000-4000-8000-000000000001',hotel_name:'Khách sạn đồng bộ',hotel_address:'Đà Nẵng',room_name:'Phòng thử',payment_status:payment,payment_method:'online',fulfillment_status:'awaiting',total_price:1920000,transfer_total:1920,nights:1,check_in:'2027-06-20',check_out:'2027-06-21'}]})
  })
  await page.route('**/rpc/tour_my_reservations',r=>r.fulfill({json:[]}))
  await page.goto('/bookings')
  const card=page.locator('div.rounded-xl').filter({has:page.getByText('Khách sạn đồng bộ',{exact:true})}).last()
  await expect(card.getByRole('link',{name:'Thanh toán',exact:true})).toBeVisible()
  const nav=page.getByRole('navigation',{name:'Dịch vụ trong chuyến đi'})
  for(const [name,id] of [['Khách sạn','hotels'],['Tour','tours'],['Vé xe','bus'],['Vé máy bay','flights']]){
    await nav.getByRole('link',{name,exact:true}).click()
    await expect(page.locator('#'+id)).toBeAttached()
    await expect(page).toHaveURL(new RegExp('#'+id+'$'))
  }
  payment='paid'
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(card.getByText('Đã thanh toán',{exact:true})).toBeVisible()
  await expect(card.getByRole('link',{name:'Thanh toán',exact:true})).toHaveCount(0)
  offline=true
  const before=reads
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await expect.poll(()=>reads).toBeGreaterThan(before)
  await expect(page.getByRole('alert').filter({hasText:'Chưa tải được đặt phòng'})).toBeVisible()
  await expect(card.getByText('Đã thanh toán',{exact:true})).toBeVisible()
  offline=false
  payment='refunded'
  await page.getByRole('button',{name:'Thử lại',exact:true}).click()
  await expect(card.getByText('Đã hoàn tiền',{exact:true})).toBeVisible()
  await expect(page.getByRole('alert').filter({hasText:'Chưa tải được đặt phòng'})).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})
