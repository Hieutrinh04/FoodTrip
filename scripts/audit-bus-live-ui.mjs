import { chromium, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// A local production preview talking to the real backend. No route mocks,
// bank transfers or payment-status edits. Uses separate existing Demo users.
const args = process.argv.slice(2)
const option = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
assert.ok(args.includes('--run') && option('project'), 'Explicit --run --project=<ref> --credentials=<private JSON> required')
const env = loadEnv('production', process.cwd(), 'VITE_')
assert.equal(new URL(env.VITE_SUPABASE_URL).hostname, `${option('project')}.supabase.co`)
const credentials = JSON.parse((await readFile(option('credentials'), 'utf8')).replace(/^\uFEFF/, '')).rows
const base = 'http://127.0.0.1:4187'
const key = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY
const authKey = 'sb-' + option('project') + '-auth-token'
const clients = [], sessions = [], reports = [], created = new Set()
const rpc = async (client, name, args = {}) => {
  const r = await client.rpc(name, args)
  if (r.error) throw new Error(`${name}: ${r.error.code}`)
  return r.data
}
const cancel = id => rpc(clients[1], 'bus_cancel_ticket', { p_ticket: id, p_reason: 'Demo browser audit completed; no transfer', p_bank: null, p_account: null, p_holder: null })
let browser
try {
  for (const credential of credentials.slice(0, 2)) {
    assert.match(credential.email, /^bus-demo-\d{2}@foodtrip\.example\.test$/)
    const client = createClient(env.VITE_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
    clients.push(client)
    const result = await client.auth.signInWithPassword({ email: credential.email, password: credential.password })
    assert.ok(!result.error && result.data.user.user_metadata.foodtrip_bus_demo, 'Demo login failed')
    sessions.push(result.data.session)
  }
  assert.notEqual(sessions[0].user.id, sessions[1].user.id)
  const operator = credentials[0].operator_id
  const op = (await rpc(clients[0], 'bus_my_operators')).find(o => o.id === operator)
  assert.ok(op?.role === 'owner' && !op.is_simulated && op.name.includes('Demo'))
  const day = new Date(Date.now() + 7 * 3600e3 + 2 * 86400e3).toISOString().slice(0, 10)
  const trips = await rpc(clients[1], 'bus_search', { p_from: 'hanoi', p_to: 'sapa', p_date: day })
  const trip = trips.find(t => t.operator.id === operator && t.seats_left > 2)
  assert.ok(trip, 'No suitable Demo trip')
  browser = await chromium.launch({ headless: true })
  for (const width of [375, 1366]) {
    const contexts = [], row = { width }, errors = []
    try {
      for (const session of sessions) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
        await context.addInitScript(({ session, authKey, base }) => {
          if (location.origin === base) { localStorage.setItem(authKey, JSON.stringify(session)); localStorage.setItem('foodtrip-lang', 'vi') }
        }, { session, authKey, base })
        contexts.push(context)
      }
      const ownerPage = await contexts[0].newPage(), customerPage = await contexts[1].newPage()
      for (const page of [ownerPage, customerPage]) page.on('pageerror', () => errors.push('pageerror'))
      // Track successful writes immediately, including when subsequent UI assertions fail.
      customerPage.on('response', async response => {
        if (new URL(response.url()).pathname.endsWith('/rpc/bus_reserve') && response.ok()) {
          const result = await response.json(); if (result?.id) created.add(result.id)
        }
      })
      await customerPage.goto(`${base}/bus/trip/${trip.id}`)
      const seatButtons = customerPage.getByRole('heading', { name: 'Chọn ghế', exact: true }).locator('..').locator('button[aria-pressed="false"]:not([disabled])')
      await seatButtons.first().waitFor({ timeout: 30000 })
      const seat = await seatButtons.first().textContent()
      await seatButtons.first().click()
      await customerPage.getByLabel('Họ tên người đi', { exact: true }).fill('FoodTrip Demo browser audit')
      await customerPage.getByLabel('Số điện thoại', { exact: true }).fill('0900000000')
      await customerPage.getByRole('radio', { name: /Thanh toán ngay/ }).check()
      const reservation = customerPage.waitForResponse(r => new URL(r.url()).pathname.endsWith('/rpc/bus_reserve') && r.ok())
      await customerPage.getByRole('button', { name: 'Giữ ghế', exact: true }).click()
      const held = await (await reservation).json(); created.add(held.id)
      await customerPage.waitForURL(/\/bus\/ticket\//, { timeout: 30000 })
      await expect(customerPage.getByRole('img', { name: /VietQR/ })).toBeVisible({ timeout: 30000 })
      row.realQrShown = true
      const overview = await rpc(clients[0], 'bus_operator_overview', { p_operator: operator })
      const index = overview.trips.findIndex(t => t.id === trip.id)
      assert.ok(index >= 0)
      await ownerPage.goto(`${base}/partner/bus?operator=${operator}`)
      const openManifest = ownerPage.getByRole('button', { name: 'Danh sách khách', exact: true }).nth(index)
      await openManifest.click({ timeout: 30000 })
      const dialog = ownerPage.getByRole('dialog', { name: 'Danh sách khách' })
      await expect(dialog).toContainText(held.payment_code, { timeout: 30000 })
      row.separateOwnerSeesHeldTicket = true
      await customerPage.getByRole('button', { name: 'Huỷ vé', exact: true }).click()
      await expect(customerPage.getByRole('button', { name: 'Xác nhận huỷ', exact: true })).toBeEnabled({ timeout: 15000 })
      await customerPage.getByRole('button', { name: 'Xác nhận huỷ', exact: true }).click()
      await expect(customerPage.getByTestId('bus-ticket')).toContainText('Đã huỷ', { timeout: 15000 })
      // Do not manually refresh the owner's page: the live polling must catch up.
      await expect(dialog).not.toContainText(held.payment_code, { timeout: 25000 })
      row.ownerAutomaticallySeesCancellation = true
      const final = await rpc(clients[1], 'bus_ticket', { p_ticket: held.id })
      assert.equal(final.status, 'cancelled'); assert.equal(final.payment_status, 'unpaid')
      const detail = await rpc(clients[1], 'bus_trip_detail', { p_trip: trip.id })
      assert.ok(!detail.taken.includes(seat))
      await customerPage.locator('a[href="/bookings#bus"]').click()
      await expect(customerPage.locator(`#bus a[href="/bus/ticket/${held.id}"]`)).toContainText('Đã huỷ', { timeout: 15000 })
      row.historyAndInventorySynced = true
      row.horizontalOverflow = await customerPage.evaluate(() => document.documentElement.scrollWidth > innerWidth)
      assert.equal(row.horizontalOverflow, false)
      assert.equal(errors.length, 0)
      row.javascriptErrors = errors.length
    } catch (error) { row.failed = true; row.error = error.message.split('\n')[0]; process.exitCode = 1 }
    finally { await Promise.allSettled(contexts.map(c => c.close())) }
    reports.push(row); console.log(JSON.stringify(row))
  }
} finally {
  const cleanup = []
  for (const id of created) {
    try {
      const saved = await rpc(clients[1], 'bus_ticket', { p_ticket: id })
      if (['held', 'confirmed'].includes(saved.status)) await cancel(id)
      assert.equal((await rpc(clients[1], 'bus_ticket', { p_ticket: id })).status, 'cancelled')
      cleanup.push({ ticket: id, cancelled: true })
    } catch { cleanup.push({ ticket: id, cancelled: false }); process.exitCode = 1 }
  }
  await browser?.close()
  await Promise.allSettled(clients.map(c => c.auth.signOut({ scope: 'local' })))
  await writeFile('test-results/bus-server-browser-audit.json', JSON.stringify({ project: option('project'), reports, createdTickets: created.size, cleanup, cleaned: cleanup.every(r => r.cancelled), finishedAt: new Date().toISOString() }, null, 2))
}
