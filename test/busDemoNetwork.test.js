import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_BUS_COMPANIES } from '../scripts/bus-demo-network.mjs'
import { GROUND_STOPS } from '../src/lib/gettingThere.js'
import { PRESETS, layoutProblem } from '../src/lib/busLayout.js'

test('demo partners have distinct accounts and searchable routes with usable seat maps', () => {
  assert.equal(DEMO_BUS_COMPANIES.length, 12)
  assert.equal(new Set(DEMO_BUS_COMPANIES.map((c) => c.email)).size, 12)
  assert.equal(new Set(DEMO_BUS_COMPANIES.map((c) => c.name)).size, 12)
  const stops = new Set(GROUND_STOPS.map((s) => s.slug))
  for (const c of DEMO_BUS_COMPANIES) {
    assert.match(c.accountName, /Demo/)
    assert.match(c.name, /Demo/)
    assert.equal(layoutProblem(PRESETS[c.preset].layout()), null)
    assert.equal(c.routes.length, 2)
    for (const r of c.routes) {
      assert.ok(stops.has(r.from) && stops.has(r.to))
      assert.notEqual(r.from, r.to)
      assert.ok(r.price >= 10000 && r.price <= 10000000)
      assert.ok(r.minutes >= 30 && r.minutes <= 600)
    }
  }
})
