import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'

// Explicit opt-in only. Uses existing normal Demo accounts, never modifies
// payment status or sends bank transfers. All reservations are cancelled.
const args = process.argv.slice(2)
const option = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const project = option('project')
assert.ok(args.includes('--run') && /^[a-z]{20}$/.test(project ?? ''), 'Use --run --project=<Supabase project ref> --credentials=<private JSON>')
const env = loadEnv('production', process.cwd(), 'VITE_')
assert.equal(new URL(env.VITE_SUPABASE_URL).hostname, `${project}.supabase.co`, 'Unexpected server; audit stopped')
const credentials = JSON.parse((await readFile(option('credentials'), 'utf8')).replace(/^\uFEFF/, '')).rows
assert.ok(credentials.length >= 3, 'Three existing Demo accounts are required')
const clients = [], reservations = new Map(), checks = []
const report = { project, startedAt: new Date().toISOString(), checks, cleanup: [] }
const key = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY
const rpc = async (client, name, args = {}) => {
  const { data, error } = await client.rpc(name, args)
  if (error) throw new Error(`${name}: ${error.code} ${error.message}`)
  return data
}
async function check(name, fn) {
  try { await fn(); checks.push({ name, passed: true }) }
  catch (error) { checks.push({ name, passed: false, error: error.message.slice(0, 250) }) }
  console.log(`${checks.at(-1).passed ? 'PASS' : 'FAIL'} ${name}`)
}
async function reserve(client, trip, seats, method = 'online', requestKey = crypto.randomUUID()) {
  const { data, error } = await client.rpc('bus_reserve', { p_trip: trip.id, p_seats: seats, p_name: 'FoodTrip Demo live audit', p_phone: '0900000000', p_method: method, p_key: requestKey, p_expected_total: trip.price * seats.length })
  if (data?.id) reservations.set(data.id, { client, trip: trip.id, seats: data.seats })
  return { data, error }
}
const cancel = (client, id) => rpc(client, 'bus_cancel_ticket', { p_ticket: id, p_reason: 'FoodTrip Demo audit completed; no bank transfer', p_bank: null, p_account: null, p_holder: null })
try {
  for (const credential of credentials.slice(0, 3)) {
    assert.match(credential.email, /^bus-demo-\d{2}@foodtrip\.example\.test$/)
    const client = createClient(env.VITE_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
    clients.push(client)
    const login = await client.auth.signInWithPassword({ email: credential.email, password: credential.password })
    assert.ok(!login.error, 'Demo sign-in failed')
    assert.ok(login.data.user.user_metadata.foodtrip_bus_demo, 'Account is not a Demo account')
  }
  const [owner, customer, stranger] = clients
  const operator = (await rpc(owner, 'bus_my_operators')).find(o => o.id === credentials[0].operator_id)
  assert.ok(operator?.role === 'owner' && !operator.is_simulated && operator.name.includes('Demo'))
  const day = new Date(Date.now() + 7 * 3600e3 + 2 * 86400e3).toISOString().slice(0, 10)
  const trips = await rpc(customer, 'bus_search', { p_from: 'hanoi', p_to: 'sapa', p_date: day })
  const found = trips.find(t => t.operator.id === operator.id && t.seats_left >= 5)
  assert.ok(found, 'No suitable Demo departure; no inventory was changed')
  const detail = () => rpc(customer, 'bus_trip_detail', { p_trip: found.id })
  const freeSeats = async () => { const t = await detail(); return t.layout.seats.filter(s => !t.taken.includes(s.code)).map(s => s.code) }
  const manifest = () => rpc(owner, 'bus_trip_manifest', { p_trip: found.id })
  const ticket = id => rpc(customer, 'bus_ticket', { p_ticket: id })
  let held
  await check('online reservation, customer history, operator manifest and seat inventory agree', async () => {
    const seat = (await freeSeats())[0]
    const result = await reserve(customer, found, [seat])
    assert.ok(!result.error, result.error?.message)
    held = result.data
    assert.equal(held.status, 'held'); assert.equal(held.payment_status, 'unpaid')
    assert.ok((await detail()).taken.includes(seat))
    assert.ok((await rpc(customer, 'bus_my_tickets')).some(t => t.id === held.id && t.status === 'held'))
    assert.ok((await manifest()).some(t => t.id === held.id && t.status === 'held'))
    const overview = await rpc(owner, 'bus_operator_overview', { p_operator: operator.id })
    assert.ok(overview.trips.find(t => t.id === found.id).held >= 1)
  })
  assert.ok(held, 'Audit could not create its first ticket')
  await check('real payment endpoint returns matching QR amount and reference without collecting money', async () => {
    const { data, error } = await customer.functions.invoke('sepay-create-payment', { body: { busTicketId: held.id } })
    assert.ok(!error, 'Payment endpoint failed'); assert.equal(data.status, 'ok')
    assert.equal(Number(data.amount), held.total_price); assert.equal(data.content, held.payment_code)
    assert.ok(/^https:\/\//.test(data.qrUrl) && data.accountNumber)
    assert.equal((await ticket(held.id)).payment_status, 'unpaid')
  })
  await check('another customer/operator cannot view, cancel, quote or pay this customer ticket', async () => {
    for (const name of ['bus_ticket', 'bus_refund_quote', 'bus_cancel_ticket']) {
      const args = name === 'bus_cancel_ticket' ? { p_ticket: held.id, p_reason: 'Denied audit probe', p_bank: null, p_account: null, p_holder: null } : { p_ticket: held.id }
      assert.equal((await stranger.rpc(name, args)).error?.code, '42501')
    }
    assert.equal((await stranger.rpc('bus_trip_manifest', { p_trip: found.id })).error?.code, '42501')
    const payment = await stranger.functions.invoke('sepay-create-payment', { body: { busTicketId: held.id } })
    assert.equal(payment.error?.context?.status, 403)
    assert.equal((await customer.rpc('bus_confirm_simulated_payment', { p_ticket: held.id })).error?.message, 'not-simulated-ticket')
    assert.equal((await ticket(held.id)).status, 'held')
  })
  await check('unpaid cancellation releases seats, removes manifest entry and remains in history', async () => {
    const quote = await rpc(customer, 'bus_refund_quote', { p_ticket: held.id })
    assert.ok(quote.cancellable && quote.unpaid); assert.equal(quote.refund, 0)
    const cancelled = await cancel(customer, held.id)
    assert.equal(cancelled.status, 'cancelled'); assert.equal(cancelled.payment_status, 'unpaid')
    assert.ok(!(await detail()).taken.includes(held.seats[0]))
    assert.ok(!(await manifest()).some(t => t.id === held.id))
    assert.ok((await rpc(customer, 'bus_my_tickets')).some(t => t.id === held.id && t.status === 'cancelled'))
  })
  await check('concurrent retries with the same request key return one ticket without errors', async () => {
    const seat = (await freeSeats())[0], idempotencyKey = crypto.randomUUID()
    const results = await Promise.all(Array.from({ length: 4 }, () => reserve(customer, found, [seat], 'direct', idempotencyKey)))
    assert.equal(results.filter(r => r.error).length, 0, 'A concurrent retry failed: ' + results.filter(r => r.error).map(r => r.error.code).join(','))
    assert.equal(new Set(results.map(r => r.data.id)).size, 1)
    const id = results[0].data.id
    assert.equal((await manifest()).filter(t => t.id === id).length, 1)
    await cancel(customer, id)
    const replay = await reserve(customer, found, [seat], 'direct', idempotencyKey)
    assert.equal(replay.data.status, 'cancelled'); assert.ok(!(await detail()).taken.includes(seat))
  })
  await check('two customers racing for a seat yield exactly one reservation', async () => {
    const seat = (await freeSeats())[0]
    const results = await Promise.all([reserve(customer, found, [seat]), reserve(stranger, found, [seat])])
    assert.equal(results.filter(r => r.data?.id).length, 1)
    assert.equal(results.filter(r => r.error?.message === 'seat-taken').length, 1)
  })
  await check('public seat details contain no passenger names or phone numbers', async () => {
    const publicClient = createClient(env.VITE_SUPABASE_URL, key, { auth: { persistSession: false } })
    const text = JSON.stringify(await rpc(publicClient, 'bus_trip_detail', { p_trip: found.id }))
    assert.ok(!/FoodTrip Demo live audit|0900000000|passenger_name/.test(text))
  })
} catch (error) {
  checks.push({ name: 'audit setup', passed: false, error: error.message.slice(0, 250) })
} finally {
  for (const [id, row] of reservations) {
    try {
      const saved = await rpc(row.client, 'bus_ticket', { p_ticket: id })
      if (['held', 'confirmed'].includes(saved.status)) await cancel(row.client, id)
      const final = await rpc(row.client, 'bus_ticket', { p_ticket: id })
      const trip = await rpc(row.client, 'bus_trip_detail', { p_trip: row.trip })
      assert.equal(final.status, 'cancelled')
      // A seat may already be held by a different audit reservation here;
      // global ticket-to-seat integrity is checked separately in SQL.
      report.cleanup.push({ ticket: id, cancelled: true, tripReadable: !!trip.id })
    } catch { report.cleanup.push({ ticket: id, cancelled: false }); process.exitCode = 1 }
  }
  await Promise.allSettled(clients.map(c => c.auth.signOut({ scope: 'local' })))
  report.finishedAt = new Date().toISOString()
  await mkdir('test-results', { recursive: true })
  await writeFile('test-results/bus-server-audit.json', JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ passed: checks.filter(c => c.passed).length, failed: checks.filter(c => !c.passed).length, reservations: report.cleanup.length, allCancelled: report.cleanup.every(r => r.cancelled) }))
  if (checks.some(c => !c.passed)) process.exitCode = 1
}
