import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { CSP, SECURITY_HEADERS } from '../scripts/securityHeaders.mjs'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('the CSP allows no inline or foreign script, no plugins, and no framing of FoodTrip', () => {
  const directives = Object.fromEntries(CSP.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]))
  assert.deepEqual(directives['script-src'], ["'self'"])
  assert.deepEqual(directives['object-src'], ["'none'"])
  assert.deepEqual(directives['frame-ancestors'], ["'none'"])
  assert.ok(!CSP.includes("'unsafe-eval'"))
  assert.ok(directives['connect-src'].some((o) => o.endsWith('.supabase.co')), 'the database is reachable')
  assert.ok(directives['connect-src'].some((o) => o.startsWith('wss://')), 'realtime is reachable')
})

test('vercel.json and public/_headers carry exactly the same security headers', async () => {
  const vercel = JSON.parse(await read('vercel.json'))
  const rule = vercel.headers.find((r) => r.source === '/(.*)')
  assert.ok(rule, 'vercel.json has the catch-all header rule — run npm run headers')
  assert.deepEqual(Object.fromEntries(rule.headers.map((h) => [h.key, h.value])), SECURITY_HEADERS)

  const file = await read('public/_headers')
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) assert.ok(file.includes(`  ${key}: ${value}`), `public/_headers has ${key} — run npm run headers`)
})

test('the important headers are all there', () => {
  for (const key of ['Content-Security-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy']) {
    assert.ok(SECURITY_HEADERS[key], key)
  }
  assert.match(SECURITY_HEADERS['Strict-Transport-Security'], /max-age=31536000/)
})
