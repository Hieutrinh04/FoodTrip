import {approveItinerary, withCompletedItinerary} from '../fixtures/itineraryReview.js'
import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

const id='72000000-0000-4000-8000-000000000001'
const tour={id,title:'Tour đồng bộ',startsAt:new Date(Date.now()+6*86400000).toISOString(),seats:2}
const payment={status:'ok',amount:400000,content:'FTTOUR000001',bank:'QA BANK',accountNumber:'0123456789',qrUrl:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',tour}
for(const [status,title] of [['cancelled','Đơn tour đã huỷ'],['operator-collects','Thanh toán trực tiếp cho đơn vị tour'],['refund-pending','Đang chờ hoàn tiền tour'],['departure-started','Chuyến đã khởi hành — liên hệ nhà tour để đối chiếu']])test(`QR is removed when eligibility changes to ${status}`,async({page})=>{
  const mock=await mockBackend(page,{role:'customer'});let current=payment
  await page.route('**/functions/v1/sepay-create-payment',r=>r.fulfill({json:current}))
  await withCompletedItinerary(page)
  await page.goto(`/pay/tour/${id}`)
  await approveItinerary(page)
  await expect(page.getByRole('img',{name:/VietQR/})).toBeVisible()
  current={status,tour}
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByText(title,{exact:true})).toBeVisible()
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  mock.assertNoErrors()
})
test('payment reads recover from errors and refresh requested, paid and refunded states',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'});let state='not-confirmed',broken=false
  await page.route('**/functions/v1/sepay-create-payment',r=>broken?r.fulfill({status:503,json:{error:'offline'}}):r.fulfill({json:state==='ok'?payment:{status:state,tour}}))
  await withCompletedItinerary(page)
  await page.goto(`/pay/tour/${id}`)
  await expect(page.getByText('Đơn vị tour chưa xác nhận chỗ',{exact:true})).toBeVisible()
  state='ok';await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await approveItinerary(page)
  await expect(page.getByRole('img',{name:/VietQR/})).toBeVisible()
  broken=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Chưa tải được thông tin thanh toán.',{exact:true})).toBeVisible()
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  broken=false;state='paid';await page.getByRole('button',{name:'Thử lại',exact:true}).click()
  await expect(page.getByText('Đã nhận thanh toán tour!',{exact:true})).toBeVisible()
  state='refund-pending';await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Đang chờ hoàn tiền tour',{exact:true})).toBeVisible()
  state='refunded';await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Tiền tour đã được hoàn',{exact:true})).toBeVisible()
  mock.assertNoErrors()
})
test('tour history keeps saved rows on refresh errors and follows operator changes',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'});let broken=false,row={id,title:tour.title,tour_id:id,operator_name:'Nhà tour đồng bộ',meeting_point:'Điểm hẹn',starts_at:tour.startsAt,ends_at:tour.startsAt,status:'requested',payment_status:'unpaid',seats:2,total_price:400000,tour_snapshot:{}}
  await page.route('**/rpc/tour_my_reservations',r=>broken?r.fulfill({status:503,json:{message:'offline'}}):r.fulfill({json:[row]}))
  await page.goto('/bookings#tours')
  const card=page.locator('#tours article').filter({hasText:tour.title})
  await expect(card).toContainText('Chờ đối tác xác nhận')
  broken=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.locator('#tours [role="alert"]')).toBeVisible()
  await expect(card).toBeVisible()
  broken=false;row={...row,status:'confirmed',payment_status:'paid'}
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(card).toContainText('Đã xác nhận chỗ')
  await expect(card).toContainText('Đã thanh toán')
  row={...row,status:'cancelled',payment_status:'unpaid',refund_status:'pending',refund_amount:100000}
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(card).toContainText('Tiền hoàn: 100.000đ')
  await expect(card.getByRole('button',{name:'Lưu tài khoản',exact:true})).toBeVisible()
  row={...row,payment_status:'refunded',refund_status:'completed'}
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(card).toContainText('Đã hủy')
  await expect(card).toContainText('Đã hoàn tiền')
  await expect(card).toContainText('Tiền hoàn: 100.000đ')
  await expect(card.getByRole('button',{name:'Lưu tài khoản',exact:true})).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})

test('partial-payment refresh asks only for the remaining amount',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'});let data=payment
  await page.route('**/functions/v1/sepay-create-payment',r=>r.fulfill({json:data}))
  await withCompletedItinerary(page)
  await page.goto(`/pay/tour/${id}`)
  await approveItinerary(page)
  await expect(page.getByRole('img',{name:/VietQR 400.000/})).toBeVisible()
  data={...payment,amount:300000,receivedAmount:100000,totalAmount:400000}
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await approveItinerary(page)
  await expect(page.getByText('Đã nhận 100.000đ. Còn cần thanh toán 300.000đ.',{exact:true})).toBeVisible()
  await expect(page.getByRole('img',{name:/VietQR 300.000/})).toBeVisible()
  mock.assertNoErrors()
})
