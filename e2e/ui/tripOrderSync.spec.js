import {approveItinerary} from '../fixtures/itineraryReview.js'
import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

async function setup(page,{qrFailure=false,paid=false}={}){
 const mock=await mockBackend(page,{role:'customer'}),calls=[]
 const id='91000000-0000-4000-8000-000000000001'
 let errorReads=false,failQr=qrFailure
 let order={id,payment_code:'FT1234567890',state:paid?'paid':'pending',state_token:'initial',received_amount:paid?4000:0,allocated_amount:paid?4000:0,transfer_total:4000,refund_due:0,
  hold_until:new Date(Date.now()+900000).toISOString(),source:[],summary:{services:4,cancelled_services:paid?2:0,refund_pending:paid?2000:0,refunded:0},items:['hotel','tour','bus','flight'].map((kind,i)=>({id:'item-'+i,kind,position:i,ref_id:crypto.randomUUID(),title:'Dịch vụ '+kind,total_price:1000000,transfer_total:1000,args:{},service:{status:paid&&i<2?'cancelled':paid?'confirmed':'held',payment_status:paid?'paid':'unpaid',refund_status:paid&&i<2?'pending':'none',refund_amount:paid&&i<2?1000:0}}))}
 const itinerary={city:{id:'hanoi',name:{vi:'Hà Nội',en:'Hanoi'}},days:[[]],people:2,budget:4000000,transport:'walk',tours:[],hotels:[]}
 order.source=order.items.map(({kind,title,total_price},i)=>({kind,title,total:total_price,...(i===0?{itinerary}:{})}))
 await page.route('**/rpc/trip_order_*',r=>{
  const name=new URL(r.request().url()).pathname.split('/').at(-1),args=r.request().postDataJSON();calls.push({name,args})
  if(name==='trip_order_get'&&errorReads)return r.fulfill({status:503,json:{code:'503',message:'Temporary read failure'}})
  if(name==='trip_order_cancel_checked'){
   if(args.p_token!==order.state_token)return r.fulfill({status:400,json:{code:'22023',message:'trip-order-changed'}})
   order={...order,state:'cancelled',state_token:'cancelled',refund_due:order.received_amount,summary:{...order.summary,cancelled_services:4,refund_pending:order.received_amount},items:order.items.map(i=>({...i,service:{...i.service,status:'cancelled'}}))}
  }
  if(name==='trip_order_refund_account')order={...order,refund_bank:args.p_bank,refund_account:args.p_account,refund_holder:args.p_holder}
  return r.fulfill({json:{...order,server_now:new Date().toISOString()}})
 })
 await page.route('**/functions/v1/sepay-create-payment',r=>failQr?r.fulfill({status:503,json:{error:'Temporary QR failure'}}):r.fulfill({json:{status:'ok',amount:order.transfer_total-order.received_amount,content:order.payment_code,bank:'QA BANK',accountNumber:'123456789',accountName:'QA ACCOUNT',qrUrl:'/media/stays/ft-demo-hoian-1.jpg'}}))
 return {mock,calls,id,setReadError:v=>{errorReads=v},setQrError:v=>{failQr=v},update:changes=>{order={...order,...changes}}}
}
const refresh=page=>page.evaluate(()=>window.dispatchEvent(new Event('foodtrip-bookings-changed')))

test('QR can be retried and is hidden when the latest order read fails',async({page})=>{
 const state=await setup(page,{qrFailure:true})
 await page.goto('/checkout/order/'+state.id)
 const qr=page.getByRole('img',{name:'QR thanh toán chung chuyến đi',exact:true})
 await approveItinerary(page)
 await expect(page.getByText('Chưa mở được QR. Hãy thử tải lại thông tin thanh toán.',{exact:true})).toBeVisible()
 state.setQrError(false)
 await page.getByRole('button',{name:'Cập nhật thanh toán',exact:true}).click()
 await expect(qr).toHaveCount(1)
 state.setReadError(true);await refresh(page)
 await expect(page.getByRole('alert')).toBeVisible()
 await expect(qr).toHaveCount(0)
 state.setReadError(false)
 await page.getByRole('button',{name:'Cập nhật thanh toán',exact:true}).click()
 await expect(qr).toHaveCount(1)
 state.mock.assertNoErrors()
})

test('cancellation rechecks incoming money and saves the refund account on the same order',async({page})=>{
 const state=await setup(page)
 await page.goto('/checkout/order/'+state.id)
 await page.getByRole('button',{name:'Huỷ đơn chung chưa thanh toán',exact:true}).click()
 const confirm=page.getByRole('button',{name:'Xác nhận huỷ đơn chung',exact:true})
 await expect(confirm).toBeEnabled()
 state.update({received_amount:500,state_token:'new-balance'});await refresh(page)
 await expect(confirm).toBeDisabled()
 await expect(page.getByText('Đơn đã thay đổi. Đóng bước này và kiểm tra lại số tiền.',{exact:true})).toBeVisible()
 expect(state.calls.filter(c=>c.name==='trip_order_cancel_checked')).toHaveLength(0)
 await page.getByRole('button',{name:'Giữ đơn',exact:true}).click()
 await page.getByRole('button',{name:'Huỷ đơn chung chưa thanh toán',exact:true}).click()
 await confirm.click()
 await expect(page.getByRole('heading',{name:'Đã huỷ · Chờ hoàn tiền',exact:true})).toBeVisible()
 expect(state.calls.filter(c=>c.name==='trip_order_cancel_checked')[0].args.p_token).toBe('new-balance')
 await expect(page.getByRole('img',{name:'QR thanh toán chung chuyến đi'})).toHaveCount(0)
 await page.getByLabel('Ngân hàng nhận hoàn',{exact:true}).fill('BIDV')
 await page.getByLabel('Số tài khoản nhận hoàn',{exact:true}).fill('123456789')
 await page.getByLabel('Tên chủ tài khoản',{exact:true}).fill('KHACH HOAN TIEN')
 await page.reload()
 await expect(page.getByLabel('Số tài khoản nhận hoàn',{exact:true})).toHaveValue('123456789')
 await page.getByRole('button',{name:'Lưu tài khoản hoàn tiền',exact:true}).click()
 await expect(page.getByRole('status').filter({hasText:'Đã lưu tài khoản nhận hoàn.'})).toBeVisible()
 expect(state.calls.find(c=>c.name==='trip_order_refund_account').args).toMatchObject({p_order:state.id,p_account:'123456789'})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 state.mock.assertNoErrors()
})

test('refund updates from another service refresh the combined summary without another payment',async({page})=>{
 const state=await setup(page,{paid:true})
 await page.goto('/checkout/order/'+state.id)
 const summary=page.getByRole('region',{name:'Tổng hợp huỷ hoàn',exact:true})
 await expect(summary).toContainText('Tiền chờ hoàn: 2.000đ')
 state.update({state_token:'refunded',summary:{services:4,cancelled_services:2,refund_pending:0,refunded:2000}});await refresh(page)
 await expect(summary).toContainText('Tiền chờ hoàn: 0đ')
 await expect(summary).toContainText('Đã ghi nhận hoàn: 2.000đ')
 await expect(page.getByRole('img',{name:'QR thanh toán chung chuyến đi'})).toHaveCount(0)
 expect(state.calls.every(c=>c.name==='trip_order_get')).toBe(true)
 state.mock.assertNoErrors()
})

test('receipt status distinguishes queued mail from provider acceptance',async({page})=>{
 const state=await setup(page,{paid:true})
 const savedId='92000000-0000-4000-8000-000000000001'
 state.update({receipt_email_status:'pending',saved_itinerary_id:savedId})
 await page.goto('/checkout/order/'+state.id)
 await expect(page.getByText(/Biên nhận đang chờ gửi/)).toBeVisible()
 await expect(page.getByRole('link',{name:'Xem lịch trình đã lưu'})).toHaveAttribute('href','/trips?open='+savedId)
 state.update({receipt_email_status:'sent'})
 await refresh(page)
 await expect(page.getByText(/Biên nhận đã được chuyển/)).toBeVisible()
 await expect(page.getByText(/Biên nhận đang chờ gửi/)).toHaveCount(0)
 state.mock.assertNoErrors()
})

test('waiting tour explains blocked payment until the operator confirms',async({page})=>{
 const state=await setup(page)
 const item={id:'tour',kind:'tour',title:'Tour Tràng An',total_price:400000,service:{status:'requested',payment_status:'unpaid'}}
 const source=[{...item,itinerary:{city:{id:'hanoi',name:{vi:'Hà Nội',en:'Hanoi'}},days:[[]],people:2,budget:1000000,transport:'walk',tours:[],hotels:[]}}]
 state.update({state:'awaiting_confirmation',items:[item],transfer_total:0,hold_until:null,source})
 await page.goto('/checkout/order/'+state.id)
 const prepare=page.getByRole('button',{name:'Kiểm tra chỗ & mở thanh toán chung'})
 await expect(prepare).toHaveCount(0)
 await page.getByRole('button',{name:'Kiểm tra xác nhận tour'}).click()
 await expect(page.getByText(/Đã kiểm tra. Vẫn đang chờ/)).toBeVisible()
 expect(state.calls.filter(c=>c.name==='trip_order_prepare')).toHaveLength(0)
 state.update({items:[{...item,service:{status:'confirmed',payment_status:'unpaid'}}]})
 await refresh(page)
 await expect(prepare).toBeEnabled()
 await page.route('**/rpc/trip_order_prepare',route=>{
  const next={id:state.id,state:'pending',transfer_total:400000,received_amount:0,
   hold_until:new Date(Date.now()+900000).toISOString(),items:[{...item,service:{status:'confirmed',payment_status:'unpaid'}}],source}
  state.update(next)
  return route.fulfill({json:next})
 })
 await prepare.click()
 await expect(page.getByRole('heading',{name:'Chờ thanh toán chung'})).toBeVisible()
 await approveItinerary(page)
 await expect(page.getByRole('img',{name:'QR thanh toán chung chuyến đi'})).toBeVisible()
 state.mock.assertNoErrors()
})

test('hotel changes from a room hold to confirmed after payment',async({page})=>{
 const state=await setup(page)
 const hotel={id:'stay',kind:'hotel',title:'Khách sạn',total_price:380000,transfer_total:380}
 state.update({items:[{...hotel,service:{status:'awaiting',payment_status:'pending'}}],transfer_total:380})
 await page.goto('/checkout/order/'+state.id)
 await expect(page.getByText(/Trạng thái: Đang giữ chỗ/)).toBeVisible()
 state.update({state:'paid',received_amount:380,state_token:'paid',items:[{...hotel,service:{status:'confirmed',payment_status:'paid'}}]})
 await refresh(page)
 await expect(page.getByText(/Trạng thái: Đã xác nhận · Đã thanh toán/)).toBeVisible()
 state.mock.assertNoErrors()
})

test('virtual-only tickets confirm without a bank QR or a receipt promise',async({page})=>{
 const state=await setup(page)
 state.update({state:'paid',transfer_total:0,items:['bus','flight'].map(kind=>({kind,id:kind,ref_id:crypto.randomUUID(),title:kind,total_price:500000,transfer_total:0,service:{status:'confirmed',payment_status:'paid'}}))})
 await page.goto('/checkout/order/'+state.id)
 await expect(page.getByRole('heading',{name:'Đã xác nhận vé mô phỏng'})).toBeVisible()
 await expect(page.getByText(/Đã xác nhận · Vé mô phỏng · Không thu tiền/)).toHaveCount(2)
 await expect(page.getByRole('img',{name:'QR thanh toán chung chuyến đi'})).toHaveCount(0)
 state.mock.assertNoErrors()
})

test('partial transfer hides a stale QR and only displays the exact remaining balance',async({page})=>{
 const state=await setup(page)
 state.update({state_token:'partial',received_amount:1500})
 let amount=4000
 await page.route('**/functions/v1/sepay-create-payment',r=>r.fulfill({json:{status:'ok',amount,content:'FT1234567890',bank:'QA',qrUrl:'/media/stays/ft-demo-hoian-1.jpg'}}))
 await page.goto('/checkout/order/'+state.id)
 await approveItinerary(page)
 const qr=page.getByRole('img',{name:'QR thanh toán chung chuyến đi'})
 await expect(page.getByText('Còn cần chuyển: 2.500đ',{exact:true})).toBeVisible()
 await expect(page.getByText(/Chưa mở được QR/)).toBeVisible()
 await expect(qr).toHaveCount(0)
 amount=2500
 await page.getByRole('button',{name:'Cập nhật thanh toán'}).click()
 await expect(qr).toBeVisible()
 await page.getByRole('button',{name:'Huỷ đơn chung chưa thanh toán'}).click()
 await expect(qr).toHaveCount(0)
 state.update({state:'expired',state_token:'expired',refund_due:1500,summary:{cancelled_services:4,services:4,refund_pending:1500,refunded:0}})
 await refresh(page)
 await expect(page.getByRole('heading',{name:'Hết thời gian giữ chỗ · Chờ hoàn tiền'})).toBeVisible()
 await expect(page.getByRole('button',{name:'Xác nhận huỷ đơn chung'})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Huỷ đơn chung chưa thanh toán'})).toHaveCount(0)
 state.mock.assertNoErrors()
})

test('grouped room blocks standalone payment and cancellation without blocking other rooms',async({page})=>{
 await mockBackend(page,{role:'customer'})
 const id=crypto.randomUUID(),other=crypto.randomUUID(),order=crypto.randomUUID()
 const room={hotel_name:'QA Hotel',room_name:'Standard',check_in:'2030-01-01',check_out:'2030-01-02',nights:1,total_price:800000,payment_method:'online',payment_status:'pending',fulfillment_status:'awaiting'}
 await page.route('**/rest/v1/bookings*',r=>r.fulfill({json:[{...room,id},{...room,id:other}]}))
 await page.route('**/rpc/my_trip_links',r=>r.fulfill({json:[{kind:'hotel',ref_id:id,order_id:order,state:'pending'}]}))
 await page.goto('/bookings?hotelBooking='+id+'#hotels')
 const card=page.locator('#hotel-'+id)
 await expect(card.locator('a[href="/checkout/order/'+order+'"]')).toBeVisible()
 await expect(card.locator('a[href^="/pay/"],button')).toHaveCount(0)
 await expect(page.locator('a[href="/pay/'+other+'"]')).toBeVisible()
})

test('saved itinerary shows the updated combined refund after another page changes it',async({page})=>{
 await mockBackend(page,{role:'customer'})
 const id=crypto.randomUUID(),order=crypto.randomUUID()
 let done=false
 await page.route('**/rest/v1/itineraries*',r=>r.fulfill({json:[{id,city_id:'hanoi',start_date:'2030-01-01',duration:1,days:[[]],tours:[],hotels:[],people:2,prefs:[],budget:2000000,transport:'walk',is_public:false}]}))
 await page.route('**/rpc/my_trip_links',r=>r.fulfill({json:r.request().postDataJSON().p_plan===id?[{
  id:order,payment_code:'FTQA123',state:'paid',transfer_total:900,summary:{services:2,cancelled_services:1,refund_pending:done?0:400,refunded:done?400:0},
  items:[{kind:'hotel',title:'QA Room',status:'guest_cancelled',transfer_total:400,refund_status:done?'completed':'pending',refund_amount:400},{kind:'bus',title:'QA Bus',status:'confirmed',transfer_total:500}]
 }]:[]}))
 await page.goto('/trips?open='+id)
 await expect(page.getByRole('heading',{name:/FTQA123.*Chờ hoàn tiền/})).toBeVisible()
 await expect(page.locator('a[href="/checkout/order/'+order+'"]')).toBeVisible()
 done=true
 await refresh(page)
 await expect(page.getByRole('heading',{name:/FTQA123.*Đã ghi nhận hoàn tiền/})).toBeVisible()
})

test('grouped tour and held tickets lead to one order without separate payment',async({page})=>{
 await mockBackend(page,{role:'customer'})
 const order=crypto.randomUUID()
 const links=['tour','bus','flight'].map(kind=>({kind,ref_id:crypto.randomUUID(),order_id:order,state:'pending'}))
 const [tour,bus,flight]=links
 const departs_at='2030-02-01T08:00:00+07:00',arrives_at='2030-02-01T10:00:00+07:00'
 const ticket={status:'held',payment_status:'unpaid',payment_method:'online',total_price:500000,transfer_total:500,hold_until:new Date(Date.now()+900000).toISOString(),server_now:new Date().toISOString(),payment_code:'FTQA001',phone:'0900000000'}
 await page.route('**/rpc/my_trip_links',r=>r.fulfill({json:links.filter(x=>r.request().postDataJSON().p_ref?x.ref_id===r.request().postDataJSON().p_ref:x.kind==='tour')}))
 await page.route('**/rpc/tour_my_reservations',r=>r.fulfill({json:[{...ticket,id:tour.ref_id,title:'QA Tour',status:'confirmed',people:1,starts_at:departs_at,online_payment:true,payment_options:{online:true,direct:true}}]}))
 await page.route('**/rpc/bus_ticket',r=>r.fulfill({json:{...ticket,id:bus.ref_id,seats:['A1'],passenger_name:'QA',trip:{departs_at,arrives_at,operator:{name:'QA Coach'},vehicle:{name:'Bus'},route:{from_name:'Hà Nội',to_name:'Sa Pa'}}}}))
 await page.route('**/rpc/flight_demo_ticket',r=>r.fulfill({json:{...ticket,id:flight.ref_id,payment_mode:'bank_demo',passengers:['QA'],legs:[{id:flight.ref_id,origin:'SGN',destination:'DAD',number:'FTD-0800',departs_at,arrives_at,seats:['1A']}]}}))
 const link=page.locator('a[href="/checkout/order/'+order+'"]')
 for(const path of ['/bookings?tourReservation='+tour.ref_id+'#tours','/bus/ticket/'+bus.ref_id,'/flights/ticket/'+flight.ref_id]){
  await page.goto(path)
  await expect(link).toBeVisible()
  await expect(page.locator('a[href^="/pay/"]')).toHaveCount(0)
  await expect(page.getByRole('button',{name:/^Huỷ (tour|vé)|^Thanh toán/})).toHaveCount(0)
 }
})
