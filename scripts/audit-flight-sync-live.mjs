import {chromium,expect} from '@playwright/test'
import {createClient} from '@supabase/supabase-js'
import {loadEnv} from 'vite'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const args=process.argv.slice(2),value=n=>args.find(a=>a.startsWith(`--${n}=`))?.slice(n.length+3)
assert.ok(args.includes('--run')&&value('project')&&value('credentials'),'Explicit --run --project --credentials required')
const env=loadEnv('production',process.cwd(),'VITE_'),base='http://127.0.0.1:4187'
assert.equal(new URL(env.VITE_SUPABASE_URL).hostname,`${value('project')}.supabase.co`)
const credentials=JSON.parse((await readFile(value('credentials'),'utf8')).replace(/^\uFEFF/,'')).rows
const login=async i=>{
  const c=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY||env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
  assert.match(credentials[i].email,/^bus-demo-\d{2}@foodtrip\.example\.test$/)
  const a=await c.auth.signInWithPassword({email:credentials[i].email,password:credentials[i].password})
  assert.ok(!a.error&&a.data.user.user_metadata.foodtrip_bus_demo);return {c,session:a.data.session}
}
const a=await login(1),b=await login(2),created=new Map(),report={}
const rpc=async(c,name,params)=>{const r=await c.rpc(name,params);if(r.error)throw Error(name+': '+r.error.code);return r.data}
const cancel=async(c,id)=>{const k=await rpc(c,'flight_demo_ticket',{p_ticket:id});if(['held','confirmed'].includes(k.status))return rpc(c,'flight_demo_cancel_checked',{p_ticket:id,p_token:k.state_token});return k}
const day=n=>new Date(Date.now()+7*3600e3+n*86400e3).toISOString().slice(0,10)
const out=(await rpc(a.c,'flight_demo_search',{p_from:'CAH',p_to:'DIN',p_date:day(250)}))[0]
const back=(await rpc(a.c,'flight_demo_search',{p_from:'DIN',p_to:'CAH',p_date:day(252)}))[0]
const selectSeats=async(f,preferred)=>{const m=await rpc(a.c,'flight_demo_seatmap',{p_flight:f.id});return preferred.every(s=>!m.taken.includes(s))?preferred:Array.from({length:72},(_,i)=>i+1).filter(s=>!m.taken.includes(s)).slice(0,2)}
const outSeats=await selectSeats(out,[6,1]),backSeats=await selectSeats(back,[13,14])
const payload=()=>({p_out:out.id,p_back:back.id,p_names:['Demo device sync An','Demo device sync Binh'],p_phone:'0900000000',p_key:crypto.randomUUID(),p_total:(out.price+back.price)*2,p_out_seats:outSeats,p_back_seats:backSeats})
const browser=await chromium.launch({headless:true}),pages=[],errors=[],bankCalls=[]
try{
  const race=await Promise.all([a.c,b.c].map(c=>c.rpc('flight_demo_reserve_seats',payload())))
  race.forEach((r,i)=>{if(r.data?.id)created.set(r.data.id,[a.c,b.c][i])})
  assert.equal(race.filter(r=>r.data?.id).length,1)
  assert.ok(race.find(r=>r.error)?.error.message.includes('seat-taken'))
  for(const [id,c] of created)await cancel(c,id)
  report.sameSeatRaceSingleWinner=true

  const request=payload(),retried=await Promise.all([a.c,a.c].map(c=>c.rpc('flight_demo_reserve_seats',request)))
  retried.forEach(r=>{if(r.data?.id)created.set(r.data.id,a.c)})
  assert.ok(retried.every(r=>!r.error));assert.equal(retried[0].data.id,retried[1].data.id)
  const held=retried[0].data
  assert.equal(await rpc(b.c,'flight_demo_for_request',{p_key:request.p_key}),null)
  report.concurrentRetryOneBooking=true;report.privateRecovery=true
  for(const width of [375,1366]){
    const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'})
    await ctx.addInitScript(({base,session,key})=>{if(location.origin===base){localStorage.setItem(key,JSON.stringify(session));localStorage.setItem('foodtrip-lang','vi')}},{base,session:a.session,key:`sb-${value('project')}-auth-token`})
    const page=await ctx.newPage();pages.push(page)
    page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/functions/v1/sepay-'))bankCalls.push(true)})
    await page.goto(`${base}/flights/ticket/${held.id}`)
    await expect(page.getByRole('button',{name:'Xác nhận thanh toán Demo',exact:true})).toBeEnabled({timeout:30000})
  }
  const [phone,laptop]=pages
  await phone.bringToFront();await phone.getByRole('button',{name:'Huỷ vé Demo',exact:true}).click()
  await laptop.bringToFront();await laptop.getByRole('button',{name:'Xác nhận thanh toán Demo',exact:true}).click()
  await expect(laptop.getByTestId('flight-ticket')).toContainText('Đã xác nhận Demo')
  const stale=await a.c.rpc('flight_demo_cancel_checked',{p_ticket:held.id,p_token:held.state_token})
  assert.ok(stale.error?.message.includes('flight-booking-changed'))
  await phone.bringToFront();await phone.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(phone.getByTestId('flight-ticket')).toContainText('Đã xác nhận Demo',{timeout:20000})
  await expect(phone.getByRole('button',{name:'Xác nhận huỷ Demo',exact:true})).toHaveCount(0)
  await phone.getByRole('button',{name:'Huỷ vé Demo',exact:true}).click()
  await phone.getByRole('button',{name:'Xác nhận huỷ Demo',exact:true}).click()
  await expect(phone.getByTestId('flight-ticket')).toContainText('Đã hoàn')
  await laptop.bringToFront();await laptop.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(laptop.getByTestId('flight-ticket')).toContainText('Đã hoàn',{timeout:20000})
  const cancelled=await rpc(a.c,'flight_demo_ticket',{p_ticket:held.id})
  assert.equal(cancelled.refund_amount,held.total_price)
  for(const page of pages){
    await page.bringToFront();await page.goto(`${base}/bookings#flights`)
    const entry=page.locator(`#flights a[href="/flights/ticket/${held.id}"]`)
    await expect(entry).toHaveCount(1,{timeout:30000});await expect(entry).toContainText('Đã hoàn tiền Demo')
    for(const leg of held.legs)await expect(entry).toContainText(leg.seats.join(', '))
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  }
  report.crossDevicePaymentAndRefund=true;report.staleCancellationRejected=true;report.historyHasBothSeatSets=true

  const paymentRace=await rpc(a.c,'flight_demo_reserve_seats',payload());created.set(paymentRace.id,a.c)
  await Promise.all([a.c.rpc('flight_demo_confirm',{p_ticket:paymentRace.id}),a.c.rpc('flight_demo_cancel_checked',{p_ticket:paymentRace.id,p_token:paymentRace.state_token})])
  let final=await rpc(a.c,'flight_demo_ticket',{p_ticket:paymentRace.id})
  assert.ok(['confirmed','cancelled'].includes(final.status));final=await cancel(a.c,final.id)
  assert.equal(final.status,'cancelled');assert.ok(final.payment_status==='unpaid'||(final.payment_status==='refunded'&&final.refund_amount===final.total_price))
  assert.equal((await rpc(a.c,'flight_demo_confirm',{p_ticket:final.id})).status,'cancelled')
  for(const [flight,seats] of [[out,outSeats],[back,backSeats]]){
    const map=await rpc(a.c,'flight_demo_seatmap',{p_flight:flight.id})
    assert.ok(seats.every(s=>!map.taken.includes(s)))
  }
  report.paymentCancellationRaceCanonical=true;assert.equal(errors.length,0);assert.equal(bankCalls.length,0)
  report.javascriptErrors=0;report.bankPaymentCalls=0
}finally{
  for(const [id,c] of created){const k=await cancel(c,id);assert.ok(['cancelled','expired'].includes(k.status))}
  await browser.close();await writeFile('test-results/flight-sync-live.json',JSON.stringify(report,null,2))
}
console.log(JSON.stringify(report))
