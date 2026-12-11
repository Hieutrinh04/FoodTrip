import { chromium, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Only normal Demo accounts; one real QR is inspected but never paid.
const args=process.argv.slice(2), value=name=>args.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3)
assert.ok(args.includes('--run') && value('project') && value('credentials'),'Explicit --run --project=<ref> --credentials=<private JSON> required')
const env=loadEnv('production',process.cwd(),'VITE_')
assert.equal(new URL(env.VITE_SUPABASE_URL).hostname,`${value('project')}.supabase.co`)
const credentials=JSON.parse((await readFile(value('credentials'),'utf8')).replace(/^\uFEFF/,'')).rows
const makeClient=()=>createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY||env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
async function signIn(index) {
  const c=makeClient(), credential=credentials[index]
  assert.match(credential.email,/^bus-demo-\d{2}@foodtrip\.example\.test$/)
  const result=await c.auth.signInWithPassword({email:credential.email,password:credential.password})
  assert.ok(!result.error && result.data.user.user_metadata.foodtrip_bus_demo,'Demo sign-in failed')
  return {c,session:result.data.session}
}
const {c:client,session}=await signIn(1), {c:owner}=await signIn(0), {c:stranger}=await signIn(2)
const rpc=async(c,name,args={})=>{const r=await c.rpc(name,args);if(r.error)throw new Error(`${name}: ${r.error.message}`);return r.data}
const cancel=async(c,id,reason)=>{const q=await rpc(c,'bus_roundtrip_refund_quote',{p_order:id});return rpc(c,'bus_cancel_roundtrip_checked',{p_order:id,p_reason:reason,p_bank:null,p_account:null,p_holder:null,p_quote_token:q.quote_token})}
const day=n=>new Date(Date.now()+7*3600e3+n*86400e3).toISOString().slice(0,10)
const browser=await chromium.launch({headless:true}), base='http://127.0.0.1:4187', created=new Set(), report=[],cleanup=[]
try {
  const ops=await rpc(owner,'bus_my_operators'), op=ops.find(o=>!o.is_simulated && o.status==='approved')
  assert.ok(op,'Normal Demo owner unavailable')
  for (const width of [375,1366]) {
    const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'})
    await context.addInitScript(({base,session,key})=>{if(location.origin===base){localStorage.setItem(key,JSON.stringify(session));localStorage.setItem('foodtrip-lang','vi')}},{base,session,key:`sb-${value('project')}-auth-token`})
    const page=await context.newPage(), errors=[], row={width}
    page.on('pageerror',()=>errors.push('pageerror'))
    page.on('response',async r=>{if(r.ok() && r.url().endsWith('/rpc/bus_reserve_roundtrip')){const g=await r.json();if(g.id)created.add(g.id)}})
    try {
      await page.goto(`${base}/tickets?type=bus&from=hanoi&to=sapa&date=${day(4)}&back=${day(6)}&people=2&operator=${op.id}`)
      for(const leg of ['Lượt đi','Lượt về']) await page.getByRole('region',{name:leg,exact:true}).getByRole('button',{name:'Chọn chuyến',exact:true}).first().click({timeout:30000})
      await page.getByRole('link',{name:'Chọn ghế hai lượt',exact:true}).click()
      for(const leg of ['Ghế lượt đi','Ghế lượt về']) {
        const region=page.getByRole('region',{name:leg,exact:true})
        const seats=region.getByRole('button',{name:/^Ghế [^,]+$/}).and(region.locator('button:enabled'))
        await seats.nth(0).click();await seats.nth(1).click()
      }
      await page.getByLabel('Họ tên người đi',{exact:true}).fill('Demo live roundtrip')
      await page.getByLabel('Số điện thoại',{exact:true}).fill('0900000000')
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      await page.screenshot({path:`test-results/bus-roundtrip-seats-live-${width}.png`,fullPage:true})
      const response=page.waitForResponse(r=>r.ok() && r.url().endsWith('/rpc/bus_reserve_roundtrip'))
      await page.getByRole('button',{name:'Giữ ghế và thanh toán chung',exact:true}).click()
      const held=await(await response).json();created.add(held.id)
      await expect(page.getByRole('heading',{name:'Một mã QR cho cả hai lượt',exact:true})).toBeVisible({timeout:30000})
      await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(1)
      const payment=await client.functions.invoke('sepay-create-payment',{body:{busRoundtripId:held.id}})
      assert.ok(!payment.error && payment.data.status==='ok')
      assert.equal(payment.data.amount,held.tickets.reduce((n,k)=>n+k.total_price,0))
      assert.equal(payment.data.content,held.payment_code)
      for(const k of held.tickets){
        const child=await client.functions.invoke('sepay-create-payment',{body:{busTicketId:k.id}})
        assert.equal(child.data.status,'roundtrip-only')
        const manifest=await rpc(owner,'bus_trip_manifest',{p_trip:k.trip.id})
        assert.ok(manifest.some(t=>t.id===k.id && t.status==='held'))
      }
      const forbidden=await stranger.rpc('bus_roundtrip_ticket',{p_order:held.id})
      assert.ok(forbidden.error,'Another customer cannot read order')
      await page.reload()
      await expect(page.getByRole('heading',{name:'Một mã QR cho cả hai lượt',exact:true})).toBeVisible({timeout:30000})
      await page.screenshot({path:`test-results/bus-roundtrip-qr-live-${width}.png`,fullPage:true})
      await page.getByRole('button',{name:'Huỷ đơn khứ hồi',exact:true}).click()
      await page.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
      await expect(page.getByTestId('bus-roundtrip-order')).toContainText('Đã huỷ',{timeout:30000})
      const cancelled=await rpc(client,'bus_roundtrip_ticket',{p_order:held.id})
      assert.ok(cancelled.tickets.every(k=>k.status==='cancelled' && k.payment_status==='unpaid'))
      for(const k of cancelled.tickets){
        const detail=await rpc(client,'bus_trip_detail',{p_trip:k.trip.id})
        assert.ok(k.seats.every(s=>!detail.taken.includes(s)))
      }
      await page.goto(`${base}/bookings#bus`)
      await expect(page.locator(`#bus a[href="/bus/roundtrip/ticket/${held.id}"]`)).toHaveCount(1,{timeout:30000})
      for(const k of held.tickets) await expect(page.locator(`#bus a[href="/bus/ticket/${k.id}"]`)).toHaveCount(0)
      assert.equal(errors.length,0)
      row.twoSeatMaps=true;row.oneRealQr=true;row.childQrBlocked=true;row.privateOrder=true;row.twoManifests=true;row.persistedAfterReload=true;row.cancelledAndSeatsReleased=true;row.oneHistoryEntry=true
    } catch(error) {row.failed=true;row.error=error.message.split('\n')[0];process.exitCode=1}
    finally {await context.close()}
    report.push(row);console.log(JSON.stringify(row))
  }
  // Two customers racing for the same pair must produce exactly one order.
  const previous=await rpc(client,'bus_roundtrip_ticket',{p_order:[...created].at(-1)})
  const [a,b]=previous.tickets
  const reserveArgs={p_out:a.trip.id,p_back:b.trip.id,p_out_seats:a.seats,p_back_seats:b.seats,p_name:'Demo concurrent roundtrip',p_phone:'0900000000',p_out_total:a.total_price,p_back_total:b.total_price}
  const racers=[client,stranger]
  const attempts=await Promise.all(racers.map(c=>c.rpc('bus_reserve_roundtrip',{...reserveArgs,p_key:crypto.randomUUID()})))
  const winners=attempts.map((r,i)=>({r,c:racers[i]})).filter(x=>!x.r.error)
  assert.equal(winners.length,1,'Exactly one concurrent reservation wins both legs')
  const winner=winners[0]
  try {
    assert.ok(winner.r.data.tickets.every(k=>k.status==='held' && k.seats.length===2))
    assert.match(attempts.find(r=>r.error).error.message,/seat-taken/)
    const snapshot=await rpc(winner.c,'bus_roundtrip_ticket',{p_order:winner.r.data.id})
    // Privacy and manifests were verified above; release this race's seats immediately.
    assert.equal(snapshot.tickets.length,2)
    report.push({concurrentReservation:true,ordersCreated:winners.length,bothLegsAtomic:true})
  } finally {
    const cancelled=await cancel(winner.c,winner.r.data.id,'Demo concurrency audit cleanup')
    assert.equal(cancelled.status,'cancelled')
    cleanup.push({id:cancelled.id,cancelled:true})
  }

} finally {
  for(const id of created) {
    try {
      let g=await rpc(client,'bus_roundtrip_ticket',{p_order:id})
      if(g.tickets.some(k=>k.status==='held')) g=await cancel(client,id,'Demo live audit cleanup')
      cleanup.push({id,cancelled:g.status==='cancelled'})
      if(g.status!=='cancelled')process.exitCode=1
    } catch {cleanup.push({id,cancelled:false});process.exitCode=1}
  }
  await browser.close()
  await writeFile('test-results/bus-roundtrip-live.json',JSON.stringify({report,cleanup},null,2))
}
