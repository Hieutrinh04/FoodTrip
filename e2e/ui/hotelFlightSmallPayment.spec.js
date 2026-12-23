import {approveItinerary, withCompletedItinerary} from '../fixtures/itineraryReview.js'
import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test('bank flight Demo uses the small QR and waits for an actual refund acknowledgement',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}),id='92000000-0000-4000-8000-000000000001'
  let status='held',payment='unpaid',received=0,refund='none'
  const ticket=()=>({id,payment_mode:'bank_demo',payment_code:'FT123456789A',status,payment_status:payment,total_price:1920000,transfer_total:1920,bank_received:received,refund_status:refund,refund_amount:refund==='none'?0:1920,hold_until:new Date(Date.now()+900000).toISOString(),server_now:new Date().toISOString(),state_token:`${status}:${received}:${refund}`,passengers:['Demo bank guest'],phone:'0900000000',legs:[{id:'qa-leg',origin:'SGN',destination:'HPH',number:'FTD-0730',departs_at:'2027-06-20T00:30:00Z',arrives_at:'2027-06-20T02:30:00Z',seats:['12F']}]})
  await page.route('**/rpc/flight_demo_*',r=>{
    const name=new URL(r.request().url()).pathname.split('/').at(-1)
    if(name==='flight_demo_notifications')return r.fulfill({json:[]})
    if(name==='flight_demo_cancel_bank'){
      expect(r.request().postDataJSON()).toMatchObject({p_ticket:id,p_token:ticket().state_token,p_account:'0123456789'})
      status='cancelled';refund='pending'
    }
    return r.fulfill({json:ticket()})
  })
  await page.route('**/functions/v1/sepay-create-payment',r=>r.fulfill({json:{status:'ok',amount:1920-received,totalAmount:1920,catalogueAmount:1920000,demoTransfer:true,content:'FT123456789A',bank:'QA BANK',accountNumber:'0123456789',accountName:'DEMO QA',qrUrl:'https://example.test/qr.png'}}))
  await withCompletedItinerary(page)
  await page.goto('/flights/ticket/'+id)
  await expect(page.getByTestId('flight-demo-notice')).toContainText('chuyển khoản tiền thật')
  await expect(page.getByRole('button',{name:"Xác nhận thanh toán mô phỏng",exact:true})).toHaveCount(0)
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  await approveItinerary(page)
  await expect(page.getByRole('img',{name:/VietQR 1.920đ/})).toBeVisible()
  received=1000;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('img',{name:/VietQR 920đ/})).toBeVisible()
  received=1920;status='confirmed';payment='paid';await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  await page.getByRole('button',{name:"Huỷ vé",exact:true}).click()
  for(const [label,value] of [['Ngân hàng','QA BANK'],['Số tài khoản','0123456789'],['Chủ tài khoản','DEMO QA']])await page.getByLabel(label,{exact:true}).fill(value)
  await page.getByRole('button',{name:"Xác nhận huỷ mô phỏng",exact:true}).click()
  await expect(page.getByRole('status').filter({hasText:/Đang chờ hoàn/})).toContainText('1.920')
  await expect(page.getByText(/Đã ghi nhận hoàn/)).toHaveCount(0)
  refund='completed';payment='refunded';await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByText(/Đã ghi nhận hoàn 1.920/)).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  await page.screenshot({path:`test-results/flight-bank-small-${page.viewportSize().width}.png`,fullPage:true})
  mock.assertNoErrors()
})

test('hotel Demo pays only the small remaining balance and voucher shows actual paid amount',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}),id='92000000-0000-4000-8000-000000000002'
  let status='pending',received=0
  const booking=()=>({id,hotel_name:'Khách sạn thử',room_name:'Phòng Demo',total_price:1920000,transfer_total:1920,price_per_night:1920000,payment_method:'online',payment_status:status,payment_code:'FT123456789B',created_at:new Date().toISOString(),check_in:'2027-06-20',check_out:'2027-06-21',nights:1,guests:1,guest_name:'Demo guest',fulfillment_status:'awaiting'})
  const summary=()=>({id,hotelName:'Khách sạn thử',roomName:'Phòng Demo',checkIn:'2027-06-20',checkOut:'2027-06-21',nights:1,guests:1,holdUntil:new Date(Date.now()+1800000).toISOString(),catalogueAmount:1920000,transferTotal:1920})
  await page.route('**/rest/v1/bookings*',r=>r.fulfill({json:booking()}))
  await page.route('**/functions/v1/sepay-create-payment',r=>r.fulfill({json:{status:status==='pending'?'ok':status,amount:1920-received,totalAmount:1920,catalogueAmount:1920000,demoTransfer:true,booking:summary(),content:'FT123456789B',bank:'QA BANK',accountNumber:'0123456789',qrUrl:'https://example.test/qr.png'}}))
  await withCompletedItinerary(page)
  await page.goto('/pay/'+id)
  await expect(page.getByRole('note')).toContainText('1.920.000đ')
  await approveItinerary(page)
  await expect(page.getByRole('img',{name:/VietQR 1.920đ/})).toBeVisible()
  received=1000;await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('img',{name:/VietQR 920đ/})).toBeVisible()
  status='paid';await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('heading',{name:'Đã nhận thanh toán!',exact:true})).toBeVisible()
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  await expect(page.locator('dd').filter({hasText:'1.920đ'})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  await page.screenshot({path:`test-results/hotel-small-${page.viewportSize().width}.png`,fullPage:true})
  mock.assertNoErrors()
})
