import {approveItinerary,withCompletedItinerary} from '../fixtures/itineraryReview.js'
import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

for(const roundtrip of [false,true])test(`Demo small transfer shows actual balance and refund (${roundtrip?'roundtrip':'single'})`,async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}),id='91000000-0000-4000-8000-000000000001'
  const trip={id:'demo-trip',departs_at:'2027-06-20T07:00:00+07:00',arrives_at:'2027-06-20T13:00:00+07:00',operator:{id:'demo-op',name:'Nhà xe Demo'},vehicle:{name:'Demo coach'},route:{from_name:'Hà Nội',to_name:'Sa Pa',pickup:'Bến xe Demo',dropoff:'Văn phòng Demo'}}
  let status='held',payment='unpaid',received=0
  const ticket=()=>({id,status,payment_status:payment,payment_method:'online',total_price:roundtrip?960000:1920000,transfer_total:roundtrip?960:1920,hold_until:new Date(Date.now()+900000).toISOString(),seats:['A1'],phone:'0900000000',passenger_name:'Demo traveller',payment_code:'FTSMALL00001',trip,refund_amount:payment==='refund_pending'||payment==='refunded'?(roundtrip?960:1920):0,refund_account_set:true})
  const order=()=>({...ticket(),total_price:1920000,transfer_total:1920,refund_amount:payment==='refund_pending'||payment==='refunded'?1920:0,tickets:[ticket(),{...ticket(),id:'back-ticket',trip:{...trip,departs_at:'2027-06-22T07:00:00+07:00',route:{...trip.route,from_name:'Sa Pa',to_name:'Hà Nội'}}}]})
  await page.route('**/rpc/bus_*',r=>{
    const name=new URL(r.request().url()).pathname.split('/').at(-1)
    if(name==='bus_ticket')return r.fulfill({json:ticket()})
    if(name==='bus_roundtrip_ticket')return r.fulfill({json:order()})
    if(name.endsWith('refund_quote'))return r.fulfill({json:{cancellable:true,refund:1920,quote_token:'small-quote',ticket_ids:[id,'back-ticket']}})
    if(name==='bus_cancel_ticket_checked'||name==='bus_cancel_roundtrip_checked'){
      expect(r.request().postDataJSON().p_quote_token).toBe('small-quote')
      status='cancelled';payment='refund_pending';return r.fulfill({json:roundtrip?order():ticket()})
    }
    return r.fulfill({json:[]})
  })
  await page.route('**/functions/v1/sepay-create-payment',r=>r.fulfill({json:{status:'ok',amount:1920-received,totalAmount:1920,receivedAmount:received,catalogueAmount:1920000,demoTransfer:true,content:'FTSMALL00001',bank:'QA BANK',accountNumber:'0123456789',accountName:'DEMO QA',qrUrl:'https://example.test/small-qr.png'}}))
  await withCompletedItinerary(page)
  await page.goto(roundtrip?'/bus/roundtrip/ticket/'+id:'/bus/ticket/'+id)
  await approveItinerary(page)
  await expect(page.getByRole('note')).toContainText('Giá minh hoạ 1.920.000đ')
  await expect(page.getByRole('note')).toContainText('chỉ 1.920đ')
  await expect(page.getByRole('img',{name:/VietQR 1.920đ/})).toBeVisible()
  received=1000
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('img',{name:/VietQR 920đ/})).toBeVisible()
  status='confirmed';payment='paid'
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  await page.getByRole('button',{name:roundtrip?'Huỷ đơn khứ hồi':'Huỷ vé',exact:true}).click()
  await page.getByLabel('Ngân hàng',{exact:true}).fill('QA BANK')
  await page.getByLabel('Số tài khoản',{exact:true}).fill('0123456789')
  await page.getByLabel('Chủ tài khoản',{exact:true}).fill('DEMO QA')
  await page.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
  await expect(page.getByText(/đang hoàn.*1.920/i).first()).toBeVisible()
  payment='refunded'
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByText(/Đã hoàn.*1.920/i).first()).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  await page.screenshot({path:`test-results/bus-small-transfer-${roundtrip?'roundtrip':'single'}-${page.viewportSize().width}.png`,fullPage:true})
  mock.assertNoErrors()
})
