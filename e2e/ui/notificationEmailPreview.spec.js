import {test,expect} from '@playwright/test'
import {notificationEmailPayload} from '../../supabase/functions/_shared/notificationEmail.ts'
import {mockBackend} from '../fixtures/backend.js'

test('tour refund email fits mobile/desktop and links the exact booking',async({page})=>{
  const payload=notificationEmailPayload({id:'qa',user_id:'qa',email_claim_token:'qa',kind:'tour.refunded',title:'Đã hoàn tiền tour Đà Nẵng',body:'Demo khách tour · Mã FTQA123 · 100.000đ. Khoản hoàn đã hoàn tất.',link:'/bookings?tourReservation=qa#tours',created_at:'2026-12-11T05:00:00Z'},'guest@foodtrip.vn',{key:'fixture',from:'FoodTrip <thongbao@foodtrip.vn>',site:'https://foodtrip.vn'})
  await page.setContent(payload.html)
  await expect(page.getByRole('heading',{name:'Đã hoàn tiền tour Đà Nẵng'})).toBeVisible()
  await expect(page.getByRole('link',{name:'Xem đơn trên FoodTrip'})).toHaveAttribute('href','https://foodtrip.vn/bookings?tourReservation=qa#tours')
  await expect(page.getByText(/Sự kiện lúc/)).toContainText('12:00:00')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  await page.screenshot({path:`test-results/tour-email-preview-${page.viewportSize().width}.png`,fullPage:true})
})

test('flight round-trip refund email shows Demo and both seat maps on mobile and desktop',async({page})=>{
  const payload=notificationEmailPayload({id:'qa',user_id:'qa',email_claim_token:'qa',kind:'flight_demo.refunded',title:'Đã huỷ vé và hoàn tiền máy bay Demo',body:'FTD-12345678 · Đã hoàn tiền Demo. Ghế cả hai lượt đã được trả lại.',link:'/flights/ticket/qa',created_at:'2026-12-11T05:00:00Z'},'guest@foodtrip.vn',{key:'fixture',from:'FoodTrip <thongbao@foodtrip.vn>',site:'https://foodtrip.vn'},
    {reference:'FTD-12345678',passenger_count:2,status:'cancelled',payment_status:'refunded',total_price:6000000,refund_amount:6000000,legs:[
      {origin:'SGN',destination:'HPH',number:'FT101',departs_at:'2026-12-20T00:30:00Z',arrives_at:'2026-12-20T02:30:00Z',seats:['12F','12E']},
      {origin:'HPH',destination:'SGN',number:'FT102',departs_at:'2026-12-22T06:00:00Z',arrives_at:'2026-12-22T08:00:00Z',seats:['2B','2A']}]})
  await page.setContent(payload.html)
  await expect(page.getByRole('heading')).toContainText('[DEMO]')
  await expect(page.getByText(/không phải vé hàng không thật/)).toBeVisible()
  await expect(page.getByText(/Ghế theo thứ tự hành khách: 12F, 12E/)).toContainText('2B, 2A')
  await expect(page.getByRole('link',{name:"Xem vé mô phỏng trên FoodTrip"})).toHaveAttribute('href','https://foodtrip.vn/flights/ticket/qa')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  await page.screenshot({path:`test-results/flight-email-preview-${page.viewportSize().width}.png`,fullPage:true})
})

test('admin sees unconfigured email and queue totals without claiming inbox delivery',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'})
  await page.route('**/rpc/is_admin',r=>r.fulfill({json:true}))
  await page.route('**/functions/v1/system-readiness',r=>r.fulfill({json:{checked_at:new Date().toISOString(),mock_payments:false,live_rooms:true,published_tours:57,bookable_properties:1,upcoming_tour_departures:2222,upcoming_bus_trips:3832,bus_operators:15,payment_modes:{hotel_small_transfer:true,flight_demo_bank:true},jobs:[],notification_emails:{pending:12,accepted:3,failed:1,skipped:4},configuration:{notification_email:false,email_missing:['RESEND_API_KEY','EMAIL_FROM','SITE_URL']}}}))
  await page.goto('/admin?tab=system')
  await expect(page.getByText('Chế độ vận hành và tiền thử',{exact:true})).toBeVisible()
  await expect(page.getByText(/QR có thể chuyển tiền thật dù dịch vụ là mô phỏng/)).toBeVisible()
  await expect(page.getByText(/3832 chuyến từ 15 nhà xe/)).toBeVisible()
  await expect(page.getByText('Email trong 7 ngày qua',{exact:true})).toBeVisible()
  await expect(page.getByText(/Email chưa bật/)).toContainText('RESEND_API_KEY, EMAIL_FROM, SITE_URL')
  await expect(page.getByText('Nhà cung cấp đã nhận',{exact:true})).toBeVisible()
  await expect(page.getByText(/không đồng nghĩa email đã tới hộp thư/)).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})
