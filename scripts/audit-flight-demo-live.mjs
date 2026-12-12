import { chromium, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// A local production preview with hosted Demo-flight RPCs. No real payment.
const args = process.argv.slice(2)
const value = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3)
assert.ok(args.includes('--run') && value('project') && value('credentials'), 'Explicit --run --project=<ref> --credentials=<private JSON> required')
const env = loadEnv('production', process.cwd(), 'VITE_')
assert.equal(new URL(env.VITE_SUPABASE_URL).hostname, `${value('project')}.supabase.co`)
const credential = JSON.parse((await readFile(value('credentials'), 'utf8')).replace(/^\uFEFF/, '')).rows[1]
assert.match(credential.email, /^bus-demo-\d{2}@foodtrip\.example\.test$/)
const client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const result = await client.auth.signInWithPassword({ email: credential.email, password: credential.password })
assert.ok(!result.error && result.data.user.user_metadata.foodtrip_bus_demo, 'Demo sign-in failed')
const session = result.data.session, base = 'http://127.0.0.1:4187', authKey = `sb-${value('project')}-auth-token`
const rpc = async (name, args = {}) => { const r = await client.rpc(name, args); if (r.error) throw new Error(`${name}: ${r.error.code}`); return r.data }
const day = offset => new Date(Date.now() + 7 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10)
const origin=value('from')||'SGN',destination=value('to')||'DAD',advance=Number(value('days')??3)
assert.match(origin,/^[A-Z]{3}$/);assert.match(destination,/^[A-Z]{3}$/)
assert.ok(origin!==destination&&Number.isInteger(advance)&&advance>=1&&advance<=363)
const browser = await chromium.launch({ headless: true })
const report = [], created = new Set(), cleanup = []
try {
  for (const width of [375, 1366]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    await context.addInitScript(({ base, authKey, session }) => { if (location.origin === base) { localStorage.setItem(authKey, JSON.stringify(session)); localStorage.setItem('foodtrip-lang', 'vi') } }, { base, authKey, session })
    const page = await context.newPage(), row = { width,origin,destination,daysAhead:advance }, errors = [], payments = []
    page.on('pageerror', () => errors.push('pageerror'))
    page.on('request', request => { if (request.url().includes('/functions/v1/sepay-')) payments.push('bank-payment-call') })
    page.on('response', async response => { if (response.ok() && response.url().endsWith('/rpc/flight_demo_reserve_seats')) { const ticket = await response.json(); if (ticket?.id) created.add(ticket.id) } })
    try {
      await page.goto(`${base}/tickets?type=flight&from=${origin}&to=${destination}&date=${day(advance)}&back=${day(advance+2)}&people=2`)
      await expect(page.getByTestId('flight-demo-notice')).toBeVisible()
      await page.getByRole('region', { name: 'Chọn lượt đi' }).getByRole('button', { name: 'Chọn chuyến', exact: true }).first().click({ timeout: 30000 })
      await page.getByRole('region', { name: 'Chọn lượt về' }).getByRole('button', { name: 'Chọn chuyến', exact: true }).first().click()
      for(const [leg,seats] of [['Ghế lượt đi',['1F','1A']],['Ghế lượt về',['3A','3B']]])for(const seat of seats)await page.getByRole('region',{name:leg,exact:true}).getByRole('button',{name:`Ghế ${seat}`,exact:true}).click()
      await page.screenshot({path:`test-results/flight-selected-seats-${width}.png`,fullPage:true})
      await page.getByRole('region',{name:'Ghế lượt đi',exact:true}).screenshot({path:`test-results/flight-seatmap-${width}.png`})
      await page.getByLabel('Họ tên hành khách 1', { exact: true }).fill('Demo live flight An')
      await page.getByLabel('Họ tên hành khách 2', { exact: true }).fill('Demo live flight Binh')
      await page.getByLabel('Số điện thoại liên hệ', { exact: true }).fill('0900000000')
      const response = page.waitForResponse(r => r.ok() && r.url().endsWith('/rpc/flight_demo_reserve_seats'))
      await page.getByRole('button', { name: 'Giữ chỗ Demo', exact: true }).click()
      const held = await (await response).json(); created.add(held.id)
      await page.waitForURL(/\/flights\/ticket\//)
      await expect(page.getByTestId('flight-ticket')).toContainText('Đang giữ chỗ', { timeout: 20000 })
      const saved = await rpc('flight_demo_ticket', { p_ticket: held.id })
      assert.equal(saved.legs.length, 2); assert.ok(saved.legs.every(l => l.seats.length === 2))
      assert.deepEqual(saved.legs.map(l=>l.seats),[['1F','1A'],['3A','3B']])
      row.selectedSeatsPersisted = true
      row.roundTripPersisted = true
      assert.deepEqual((await rpc('flight_demo_notifications',{p_ticket:held.id})).map(n=>n.kind),['flight_demo.held'])
      await page.getByRole('button', { name: 'Xác nhận thanh toán Demo', exact: true }).click()
      await expect(page.getByTestId('flight-ticket')).toContainText('Đã xác nhận Demo', { timeout: 20000 })
      assert.equal((await rpc('flight_demo_ticket', { p_ticket: held.id })).payment_status, 'paid')
      await page.reload()
      await expect(page.getByTestId('flight-ticket')).toContainText('Đã xác nhận Demo', { timeout: 20000 })
      row.demoPaymentPersistedAfterReload = true
      await expect(page.getByRole('region',{name:'Thông báo của vé'}).getByRole('heading',{name:'Đã xác nhận thanh toán vé máy bay Demo',exact:true})).toBeVisible()
      await page.getByRole('button', { name: 'Huỷ vé Demo', exact: true }).click()
      await page.getByRole('button', { name: 'Xác nhận huỷ Demo', exact: true }).click()
      await expect(page.getByTestId('flight-ticket')).toContainText('Đã hoàn', { timeout: 20000 })
      const cancelled = await rpc('flight_demo_ticket', { p_ticket: held.id })
      assert.equal(cancelled.payment_status, 'refunded'); assert.equal(cancelled.refund_amount, held.total_price)
      assert.ok((await rpc('flight_demo_my_tickets')).some(t => t.id === held.id && t.status === 'cancelled'))
      row.cancellationAndFullDemoRefundPersisted = true
      assert.deepEqual((await rpc('flight_demo_notifications',{p_ticket:held.id})).map(n=>n.kind),['flight_demo.held','flight_demo.paid','flight_demo.refunded'])
      const activity=page.getByRole('region',{name:'Thông báo của vé'})
      await expect(activity.getByRole('heading',{name:'Đã huỷ vé và hoàn tiền máy bay Demo',exact:true})).toBeVisible()
      await activity.screenshot({path:`test-results/flight-notifications-live-${width}.png`})
      await page.getByRole('button',{name:/^Thông báo/}).click()
      const menu=page.getByRole('menu',{name:'Danh sách thông báo'})
      await menu.getByRole('button',{name:'Máy bay',exact:true}).click()
      const notices=menu.getByRole('menuitem').filter({hasText:'FTD-'+held.id.slice(0,8).toUpperCase()})
      await expect(notices).toHaveCount(3)
      await notices.filter({hasText:'Đã huỷ vé và hoàn tiền máy bay Demo'}).click()
      await expect(page).toHaveURL(new RegExp('/flights/ticket/'+held.id))
      row.notificationsAndTicketHistory=true

      assert.equal(errors.length, 0); assert.equal(payments.length, 0)
      row.bankPaymentCalls = payments.length; row.javascriptErrors = errors.length
      row.horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
      assert.equal(row.horizontalOverflow, false)
    } catch (error) { row.failed = true; row.error = error.message.split('\n')[0]; process.exitCode = 1 }
    finally { await context.close() }
    report.push(row); console.log(JSON.stringify(row))
  }
} finally {
  for (const id of created) {
    try {
      let ticket = await rpc('flight_demo_ticket', { p_ticket: id })
      if (['held','confirmed'].includes(ticket.status)) ticket = await rpc('flight_demo_cancel', { p_ticket: id })
      cleanup.push({ id, cancelled: ticket.status === 'cancelled' })
      if (ticket.status !== 'cancelled') process.exitCode = 1
    } catch { cleanup.push({ id, cancelled: false }); process.exitCode = 1 }
  }
  await browser.close(); await client.auth.signOut({ scope: 'local' })
  await writeFile('test-results/flight-demo-live.json', JSON.stringify({ report, cleanup, finishedAt: new Date().toISOString() }, null, 2))
}
