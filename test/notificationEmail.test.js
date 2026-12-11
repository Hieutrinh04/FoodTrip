import test from 'node:test'
import assert from 'node:assert/strict'
import {deliverNotificationEmails,notificationEmailConfig,notificationEmailPayload} from '../supabase/functions/_shared/notificationEmail.ts'

const config={key:'fixture-only',from:'FoodTrip <thongbao@foodtrip.vn>',site:'https://foodtrip.vn'}
const n={id:'73000000-0000-4000-8000-000000000001',user_id:'customer',kind:'tour.refunded',title:'Đã hoàn tiền tour',body:'Tour Đà Nẵng · 100.000đ · Mã FTQA',link:'/bookings?tourReservation=qa#tours',created_at:'2026-12-11T05:00:00Z',email_claim_token:'lease-1'}
const pause=async()=>{}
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
