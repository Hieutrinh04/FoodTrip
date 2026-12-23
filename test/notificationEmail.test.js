import test from 'node:test'
import assert from 'node:assert/strict'
import {deliverNotificationEmails,notificationEmailConfig,notificationEmailPayload} from '../supabase/functions/_shared/notificationEmail.ts'

const config={key:'fixture-only',from:'FoodTrip <thongbao@foodtrip.vn>',site:'https://foodtrip.vn'}
const n={id:'73000000-0000-4000-8000-000000000001',user_id:'customer',kind:'tour.refunded',title:'Đã hoàn tiền tour',body:'Tour Đà Nẵng · 100.000đ · Mã FTQA',link:'/bookings?tourReservation=qa#tours',created_at:'2026-12-11T05:00:00Z',email_claim_token:'lease-1'}
const pause=async()=>{}
const flightNotice={...n,kind:'flight_demo.refunded',title:'Đã huỷ vé và hoàn tiền máy bay Demo',link:'/flights/ticket/'+n.id}
const flightContext={reference:'FTD-73000000',passenger_count:2,status:'cancelled',payment_status:'refunded',total_price:6000000,refund_amount:6000000,legs:[
  {origin:'SGN',destination:'HPH',number:'FT101',departs_at:'2026-12-20T00:30:00Z',arrives_at:'2026-12-20T02:30:00Z',seats:['12F','12E']},
  {origin:'HPH',destination:'SGN',number:'FT102',departs_at:'2026-12-22T06:00:00Z',arrives_at:'2026-12-22T08:00:00Z',seats:['2B','2A']}]}
function fixture(){
  const writes=[];let saved
  const queue={claim:async()=>[n],recipient:async()=>({email:'guest@foodtrip.vn',verified:true}),
    prepare:async(_n,payload)=>({payload:saved??=payload}),
    finish:async(...args)=>{writes.push(args);return true}}
  return {queue,writes}
}
test('missing configuration never claims or consumes notifications',async()=>{
  let claims=0
  const {queue}=fixture();queue.claim=async()=>{claims++;return [n]}
  const result=await deliverNotificationEmails(queue,{key:'',from:'',site:''},async()=>{throw Error('must not send')},pause)
  assert.equal(result.status,'not-configured');assert.equal(claims,0)
  assert.deepEqual(result.missing,['RESEND_API_KEY','EMAIL_FROM','SITE_URL'])
})
test('configuration rejects test sender and unsafe public links',()=>{
  for(const site of ['http://foodtrip.vn','https://localhost','https://127.0.0.1','https://foodtrip.example.test','https://user:password@foodtrip.vn','https://foodtrip.vn/plan'])assert.ok(notificationEmailConfig({...config,site}).includes('SITE_URL'))
  assert.ok(notificationEmailConfig({...config,from:'FoodTrip <onboarding@resend.dev>'}).includes('EMAIL_FROM'))
  assert.deepEqual(notificationEmailConfig(config),[])
})
test('Vietnamese email escapes content and retains exact private booking path',()=>{
  const p=notificationEmailPayload({...n,title:'Tour <script>',body:'Khách <b> & "test"'},'guest@foodtrip.vn',config)
  assert.match(p.html,/&lt;script&gt;/);assert.doesNotMatch(p.html,/<script>/)
  assert.match(p.html,/&lt;b&gt; &amp; &quot;test&quot;/)
  assert.match(p.html,/tourReservation=qa#tours/);assert.match(p.text,/12:00:00/)
  assert.match(p.text,/trạng thái hiện tại/)
  for(const link of ['//evil.invalid','/\\evil.invalid','https://evil.invalid','javascript:alert(1)'])assert.doesNotMatch(notificationEmailPayload({...n,link},'guest@foodtrip.vn',config).html,/href="https:\/\/evil/)
})
test('successful provider response stores acceptance id, not a claim of inbox delivery',async()=>{
  const {queue,writes}=fixture();let sent
  const result=await deliverNotificationEmails(queue,config,async(url,options)=>{sent={url,options};return Response.json({id:'provider-1'})},pause)
  assert.equal(result.accepted,1);assert.equal(writes[0][1],'sent');assert.equal(writes[0][3],'provider-1')
  assert.equal(sent.options.headers['Idempotency-Key'],`foodtrip-notification/${n.id}`)
  assert.equal(JSON.parse(sent.options.body).to,'guest@foodtrip.vn')
})
test('provider acceptance followed by lost database ack retries the identical payload and key',async()=>{
  const {queue}=fixture();const requests=[];let ack=false
  queue.finish=async()=>ack
  const provider=async(_url,options)=>{requests.push(options);return Response.json({id:'provider-same'})}
  await assert.rejects(deliverNotificationEmails(queue,config,provider,pause),/email-ack-failed/)
  ack=true
  const result=await deliverNotificationEmails(queue,{...config,from:'FoodTrip mới <help@foodtrip.vn>'},provider,pause)
  assert.equal(result.accepted,1);assert.equal(requests[0].body,requests[1].body)
  assert.equal(requests[0].headers['Idempotency-Key'],requests[1].headers['Idempotency-Key'])
})
for(const [status,expected] of [[429,'pending'],[503,'pending'],[409,'pending'],[403,'failed'],[422,'failed']])test(`provider HTTP ${status} has safe ${expected} disposition`,async()=>{
  const {queue,writes}=fixture()
  await deliverNotificationEmails(queue,config,async()=>new Response('private provider response',{status}),pause)
  assert.equal(writes[0][1],expected);assert.equal(writes[0][2],`provider-http-${status}`)
  assert.doesNotMatch(JSON.stringify(writes),/private provider response|fixture-only/)
})
test('network errors and missing provider ids never record a successful send',async()=>{
  for(const provider of [async()=>{throw Error('private timeout detail')},async()=>Response.json({})]){
    const {queue,writes}=fixture();const result=await deliverNotificationEmails(queue,config,provider,pause)
    assert.equal(result.accepted,0);assert.equal(writes[0][1],'pending');assert.equal(writes[0][2],'provider-response-unknown')
  }
})
test('unverified or Demo recipients and stale events never reach provider',async()=>{
  for(const recipient of [{email:'bus-demo-02@foodtrip.example.test',verified:true},{email:'guest@foodtrip.vn',verified:false}]){
    const {queue}=fixture();queue.recipient=async()=>recipient
    assert.equal((await deliverNotificationEmails(queue,config,async()=>{throw Error('must not send')},pause)).skipped,1)
  }
  const {queue}=fixture();queue.prepare=async()=>({skipped:'tour-state-superseded'})
  assert.equal((await deliverNotificationEmails(queue,config,async()=>{throw Error('must not send')},pause)).skipped,1)
})
test('recipient lookup failures retry and changed email cannot reuse a frozen recipient',async()=>{
  const {queue,writes}=fixture();queue.recipient=async()=>{throw Error('lookup unavailable')}
  await deliverNotificationEmails(queue,config,async()=>{throw Error('must not send')},pause)
  assert.equal(writes[0][1],'pending');assert.equal(writes[0][2],'recipient-lookup-failed')
  queue.recipient=async()=>({email:'guest@foodtrip.vn',verified:true})
  queue.prepare=async()=>({payload:{...notificationEmailPayload(n,'old@foodtrip.vn',config)}})
  await deliverNotificationEmails(queue,config,async()=>{throw Error('must not send')},pause)
  assert.equal(writes.at(-1)[1],'failed');assert.equal(writes.at(-1)[2],'recipient-changed')
})

test('flight emails clearly label Demo, current state, refund and both ordered seat snapshots',()=>{
  const p=notificationEmailPayload(flightNotice,'guest@foodtrip.vn',config,flightContext)
  assert.match(p.subject,/^\[DEMO\]/)
  for(const body of [p.html,p.text]){
    for(const expected of ['không phải vé hàng không thật','Không chuyển khoản','FTD-73000000','Đã huỷ và hoàn tiền Demo','Lượt đi: SGN → HPH','Lượt về: HPH → SGN','12F, 12E','2B, 2A','Đã hoàn: 6.000.000đ Demo','07:30:00'])assert.ok(body.includes(expected),expected)
    assert.ok(body.includes('/flights/ticket/'+n.id))
  }
  assert.match(p.html,/Xem vé Demo trên FoodTrip/)
})

test('bank-paid flight email distinguishes actual transfers and pending refunds from virtual funds',()=>{
  const p=notificationEmailPayload({...flightNotice,kind:'flight_demo.refund_pending'},'guest@foodtrip.vn',config,{...flightContext,payment_mode:'bank_demo',transfer_total:6000,refund_amount:6000,payment_status:'paid',refund_status:'pending'})
  assert.match(p.text,/chuyển khoản tiền thật/);assert.match(p.text,/Mức thanh toán thử: 6.000đ/);assert.match(p.text,/Chờ hoàn: 6.000đ/)
  assert.doesNotMatch(p.text,/Không chuyển khoản hoặc quét QR|Đã hoàn:|6.000đ Demo/)
})

test('missing or unavailable flight context retries without provider access',async()=>{
  for(const lookup of [undefined,async()=>{throw Error('private db detail')},async()=>({})]){
    const {queue,writes}=fixture();queue.claim=async()=>[flightNotice];queue.flightContext=lookup
    const result=await deliverNotificationEmails(queue,config,async()=>{assert.fail('must not send')},pause)
    assert.equal(result.failed,1);assert.equal(writes[0][1],'pending');assert.equal(writes[0][2],'flight-context-unavailable')
  }
})

test('superseded flight instructions are skipped before provider access',async()=>{
  const {queue,writes}=fixture();queue.claim=async()=>[flightNotice]
  queue.flightContext=async()=>({skipped:'flight-state-superseded'})
  const result=await deliverNotificationEmails(queue,config,async()=>{assert.fail('must not send')},pause)
  assert.equal(result.skipped,1);assert.equal(writes[0][1],'skipped')
})

test('flight retries freeze both legs and refund context after lost acknowledgement',async()=>{
  const {queue}=fixture();queue.claim=async()=>[flightNotice];let ack=false
  queue.flightContext=async()=>({context:flightContext});queue.finish=async()=>ack
  const requests=[];const provider=async(_url,o)=>{requests.push(o);return Response.json({id:'flight-receipt'})}
  await assert.rejects(deliverNotificationEmails(queue,config,provider,pause),/email-ack-failed/)
  ack=true;queue.flightContext=async()=>({context:{...flightContext,reference:'changed-context'}})
  assert.equal((await deliverNotificationEmails(queue,config,provider,pause)).accepted,1)
  assert.equal(requests[0].body,requests[1].body)
  assert.equal(requests[0].headers['Idempotency-Key'],requests[1].headers['Idempotency-Key'])
  assert.match(JSON.parse(requests[0].body).text,/12F, 12E/)
})

test('paid trip sends one itemised receipt with actual charges to the verified account',async()=>{
  const {queue,writes}=fixture()
  queue.claim=async()=>[{...n,kind:'trip.paid'}]
  queue.tripReceipt=async()=>({order_id:n.id,paid_at:n.created_at,amount:4900,items:[
    {kind:'hotel',name:'Sơn Trà <Hotel>',amount:800},{kind:'flight',name:'FoodTrip Air',amount:4100}]})
  const calls=[]
  await deliverNotificationEmails(queue,config,async(_,options)=>{
    calls.push(JSON.parse(options.body))
    return Response.json({id:'receipt-1'})
  },pause)
  assert.equal(calls.length,1)
  assert.equal(calls[0].to,'guest@foodtrip.vn')
  assert.match(calls[0].text,/800đ[\s\S]*4\.100đ[\s\S]*4\.900đ/)
  assert.match(calls[0].html,/Sơn Trà &lt;Hotel&gt;/)
  assert.ok(calls[0].text.includes('/checkout/order/'+n.id))
  assert.equal(writes[0][1],'sent')
})

test('missing payment details defer a receipt without sending a generic confirmation',async()=>{
  const {queue,writes}=fixture()
  queue.claim=async()=>[{...n,kind:'trip.paid'}]
  await deliverNotificationEmails(queue,config,async()=>assert.fail('no email expected'),pause)
  assert.equal(writes[0][1],'pending')
  assert.equal(writes[0][2],'receipt-unavailable')
})
