import {chromium,expect} from '@playwright/test'
import {createClient} from '@supabase/supabase-js'
import {loadEnv} from 'vite'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const args=process.argv.slice(2),value=name=>args.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3)
assert.ok(args.includes('--run')&&value('project')&&value('credentials'),'Explicit --run --project --credentials required')
const env=loadEnv('production',process.cwd(),'VITE_'),base='http://127.0.0.1:4187'
assert.equal(new URL(env.VITE_SUPABASE_URL).hostname,`${value('project')}.supabase.co`)
const credentials=JSON.parse((await readFile(value('credentials'),'utf8')).replace(/^\uFEFF/,'')).rows
const client=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY||env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
assert.match(credentials[1].email,/^bus-demo-\d{2}@foodtrip\.example\.test$/)
const auth=await client.auth.signInWithPassword({email:credentials[1].email,password:credentials[1].password})
assert.ok(!auth.error&&auth.data.user.user_metadata.foodtrip_bus_demo)
const rpc=async(name,params)=>{const r=await client.rpc(name,params);if(r.error)throw Error(name+': '+r.error.message);return r.data}
const cancel=async id=>{const q=await rpc('bus_roundtrip_refund_quote',{p_order:id});return rpc('bus_cancel_roundtrip_checked',{p_order:id,p_reason:'Demo coverage audit cleanup',p_quote_token:q.quote_token,p_bank:null,p_account:null,p_holder:null})}
const day=n=>new Date(Date.now()+7*3600e3+n*86400e3).toISOString().slice(0,10)
const browser=await chromium.launch({headless:true}),created=new Set(),report=[]
try{
  for(const width of [375,1366]){
    const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'})
    await context.addInitScript(({base,session,key})=>{if(location.origin===base){localStorage.setItem(key,JSON.stringify(session));localStorage.setItem('foodtrip-lang','vi')}},{base,session:auth.data.session,key:`sb-${value('project')}-auth-token`})
    const page=await context.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',async r=>{if(r.ok()&&r.url().endsWith('/rpc/bus_reserve_roundtrip')){const k=await r.json();if(k.id)created.add(k.id)}})
    try{
      await page.goto(`${base}/tickets?type=bus&from=ho-chi-minh-city&to=hai-phong&date=${day(2)}&back=${day(6)}&people=2`)
      await expect(page.getByTestId('bus-departure').nth(13)).toBeAttached({timeout:30000})
      for(const leg of ['Lượt đi','Lượt về'])await page.getByRole('region',{name:leg,exact:true}).getByRole('button',{name:'Chọn chuyến',exact:true}).first().click()
      await page.screenshot({path:`test-results/bus-coverage-search-${width}.png`,fullPage:true})
      await page.getByRole('link',{name:'Chọn ghế hai lượt',exact:true}).click()
      for(const leg of ['Ghế lượt đi','Ghế lượt về']){
        const region=page.getByRole('region',{name:leg,exact:true}),seats=region.getByRole('button',{name:/^Ghế [^,]+$/}).and(region.locator('button:enabled'))
        await seats.nth(0).click();await seats.nth(1).click()
      }
      await page.getByLabel('Họ tên người đi',{exact:true}).fill('Demo coverage browser')
      await page.getByLabel('Số điện thoại',{exact:true}).fill('0900000000')
      const response=page.waitForResponse(r=>r.ok()&&r.url().endsWith('/rpc/bus_reserve_roundtrip'))
      await page.getByRole('button',{name:'Giữ ghế và thanh toán chung',exact:true}).click()
      const held=await(await response).json();created.add(held.id)
      await expect(page.getByRole('heading',{name:'Một mã QR cho cả hai lượt',exact:true})).toBeVisible({timeout:30000})
      await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(1)
      await cancel(held.id)
      const cancelled=await rpc('bus_roundtrip_ticket',{p_order:held.id})
      assert.ok(cancelled.tickets.every(k=>k.status==='cancelled'&&k.payment_status==='unpaid'))
      for(const k of cancelled.tickets){const trip=await rpc('bus_trip_detail',{p_trip:k.trip.id});assert.ok(k.seats.every(s=>!trip.taken.includes(s)))}
      assert.equal(errors.length,0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      report.push({width,departures:8,twoSeatMaps:true,persistedRoundtrip:true,oneQr:true,cancelledAndSeatsReleased:true,jsErrors:0})
    }finally{await context.close()}
  }
}finally{
  for(const id of created){const k=await rpc('bus_roundtrip_ticket',{p_order:id});if(k.status!=='cancelled')await cancel(id)}
  await browser.close();await writeFile('test-results/bus-coverage-live.json',JSON.stringify(report,null,2))
}
console.log(JSON.stringify(report))
