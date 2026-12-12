import { test } from 'node:test'
import assert from 'node:assert/strict'
import { labelIndexes, linear, niceStep, niceTicks, shares, shortVnd } from '../src/lib/chartScale.js'

test('ticks start at zero and end on a round value at or above the maximum', () => {
  assert.deepEqual(niceTicks(0), [0, 1])
  assert.deepEqual(niceTicks(7), [0, 2, 4, 6, 8])
  assert.deepEqual(niceTicks(10), [0, 5, 10])
  assert.deepEqual(niceTicks(3_400_000), [0, 1_000_000, 2_000_000, 3_000_000, 4_000_000])
  for (const max of [1, 3, 9, 13, 99, 101, 2_750_000]) {
    const ticks = niceTicks(max)
    assert.equal(ticks[0], 0)
    assert.ok(ticks.at(-1) >= max, `${max} → ${ticks}`)
    assert.ok(ticks.length <= 7)
  }
  assert.equal(niceStep(0.3), 0.5)
})

test('a linear scale maps the domain and survives an empty one', () => {
  const y = linear([0, 100], [200, 0])
  assert.equal(y(0), 200)
  assert.equal(y(50), 100)
  assert.equal(linear([5, 5], [0, 10])(5), 0)
})

test('x labels never crowd: first and last always, at most the cap', () => {
  assert.deepEqual(labelIndexes(5), [0, 1, 2, 3, 4])
  const many = labelIndexes(14, 6)
  assert.equal(many[0], 0)
  assert.equal(many.at(-1), 13)
  assert.ok(many.length <= 6)
  assert.deepEqual(labelIndexes(0), [])
})

test('shares add up to exactly 100 and keep zero parts at zero', () => {
  assert.deepEqual(shares([1, 1, 1]), [34, 33, 33])
  assert.equal(shares([3, 5, 0, 9]).reduce((a, b) => a + b), 100)
  assert.equal(shares([3, 5, 0, 9])[2], 0)
  assert.deepEqual(shares([0, 0]), [0, 0])
})

test('short money reads like a Vietnamese dashboard', () => {
  assert.equal(shortVnd(850_000), '850k')
  assert.equal(shortVnd(1_250_000), '1,3tr')
  assert.equal(shortVnd(2_000_000_000), '2tỷ')
  assert.equal(shortVnd(0), '0')
})

test('last months: in order, gaps shown as zero, older months left out', async () => {
  const { lastMonths } = await import('../src/lib/chartScale.js')
  const items = [{ m: '2026-12', v: 3 }, { m: '2026-12', v: 2 }, { m: '2026-10', v: 4 }, { m: '2026-01', v: 99 }]
  const out = lastMonths(items, (i) => i.m, (i) => i.v, 3, new Date('2026-12-15T00:00:00Z'))
  assert.deepEqual(out, [{ month: '2026-10', value: 4 }, { month: '2026-11', value: 0 }, { month: '2026-12', value: 5 }])
  assert.equal(lastMonths([], () => '', () => 0, 6, new Date('2027-02-01T00:00:00Z'))[0].month, '2026-09')
})
