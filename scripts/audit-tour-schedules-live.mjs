import {chromium,expect} from '@playwright/test'
import {createClient} from '@supabase/supabase-js'
import {loadEnv} from 'vite'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const args=process.argv.slice(2),value=name=>args.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3)
assert.ok(args.includes('--run')&&value('project')&&value('credentials'),'Explicit --run --project --credentials required')
const env=loadEnv('production',process.cwd(),'VITE_')
assert.equal(new URL(env.VITE_SUPABASE_URL).hostname,`${value('project')}.supabase.co`)
const credentials=JSON.parse((await readFile(value('credentials'),'utf8')).replace(/^\uFEFF/,'')).rows[1]
assert.match(credentials.email,/^bus-demo-\d{2}@foodtrip\.example\.test$/)
const client=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY||env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
const auth=await client.auth.signInWithPassword({email:credentials.email,password:credentials.password})
assert.ok(!auth.error&&auth.data.user.user_metadata.foodtrip_bus_demo)
const rpc=async(name,args={})=>{const r=await client.rpc(name,args);if(r.error)throw new Error(name+': '+r.error.message);return r.data}
const directory=await rpc('tour_directory'),date=new Date(Date.now()+45*86400000).toISOString().slice(0,10)
assert.equal(directory.length,57);assert.ok(directory.every(t=>t.has_departures))
assert.ok((await rpc('tour_catalog_for_dates',{p_from:date,p_to:date})).length>0)
const report={toursWithDates:directory.length,farFutureInventory:true,browsers:[]},created=new Set(),browser=await chromium.launch({headless:true})
const cancel=id=>rpc('tour_set_reservation',{p_booking:id,p_status:'cancelled',p_note:'Demo automatic schedule audit cleanup'})
try{
 for(const [i,width] of [375,1366].entries()){
  const tour=directory[i],detail=await rpc('tour_detail',{p_tour:tour.tour_id}),first=detail.departures.find(d=>d.available>=2)
  assert.ok(first)
  assert.ok(detail.payment && first.payment,'Full tour detail must carry current payment options')
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'})
  await context.addInitScript(({key,session})=>{if(location.origin==='http://127.0.0.1:4187'){localStorage.setItem(key,JSON.stringify(session));localStorage.setItem('foodtrip-lang','vi')}},{key:`sb-${value('project')}-auth-token`,session:auth.data.session})
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',async r=>{if(r.ok()&&r.url().endsWith('/rpc/tour_reserve_party_with_payment')){const id=await r.json();if(typeof id==='string')created.add(id)}})
  try{
   await page.goto(`http://127.0.0.1:4187/tour/${tour.tour_id}`)
   await expect(page.getByRole('heading',{name:tour.title,exact:true})).toBeVisible({timeout:30000})
   await page.getByRole('button',{name:'Chọn chuyến này',exact:true}).and(page.locator(':visible')).first().click()
   await page.getByLabel('Họ tên người đặt',{exact:true}).fill('Demo automatic tour')
   await page.getByLabel('Số điện thoại',{exact:true}).fill('0900000000')
   const response=page.waitForResponse(r=>r.ok()&&r.url().endsWith('/rpc/tour_reserve_party_with_payment'))
   await page.getByRole('button',{name:'Gửi yêu cầu giữ chỗ',exact:true}).click()
   const id=await(await response).json();created.add(id)
   await expect(page.getByText('Đã gửi yêu cầu — chờ đơn vị xác nhận.',{exact:true})).toBeVisible()
   const booking=(await rpc('tour_my_reservations')).find(b=>b.id===id)
   assert.ok(booking&&booking.status==='requested')
   const pendingPayment=await client.functions.invoke('sepay-create-payment',{body:{reservationId:id}})
   assert.ok(!pendingPayment.error);assert.equal(pendingPayment.data.status,'not-confirmed');assert.ok(!pendingPayment.data.qrUrl)
   const before=first.available
   assert.equal((await rpc('tour_detail',{p_tour:tour.tour_id})).departures.find(d=>d.id===first.id).available,before-2)
   await cancel(id)
   const cancelledPayment=await client.functions.invoke('sepay-create-payment',{body:{reservationId:id}})
   assert.ok(!cancelledPayment.error);assert.equal(cancelledPayment.data.status,'cancelled');assert.ok(!cancelledPayment.data.qrUrl)
   assert.equal((await rpc('tour_detail',{p_tour:tour.tour_id})).departures.find(d=>d.id===first.id).available,before)
   assert.equal(errors.length,0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   await page.screenshot({path:`test-results/tour-auto-live-${width}.png`,fullPage:true})
   report.browsers.push({width,datesVisible:true,reservationPersisted:true,seatsHeldAndReleased:true,paymentEligibilityVerified:true,jsErrors:0})
  }finally{await context.close()}
 }
}finally{
 for(const id of created){const booking=(await rpc('tour_my_reservations')).find(b=>b.id===id);if(booking&&['requested','confirmed'].includes(booking.status))await cancel(id)}
 await browser.close()
 await writeFile('test-results/tour-auto-live.json',JSON.stringify(report,null,2))
}
console.log(JSON.stringify(report))
