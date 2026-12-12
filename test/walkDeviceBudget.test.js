import { test } from 'node:test'
import assert from 'node:assert/strict'
import { constrainedWalkDevice } from '../src/lib/walkDeviceBudget.js'

test('low CPU or memory hints choose the conservative walk budget; unknown hints do not', () => {
  assert.equal(constrainedWalkDevice({ hardwareConcurrency: 2 }), true)
  assert.equal(constrainedWalkDevice({ hardwareConcurrency: 8, deviceMemory: 4 }), true)
  assert.equal(constrainedWalkDevice({ hardwareConcurrency: 8, deviceMemory: 8 }), false)
  for (const value of [undefined, 0, -1, NaN, '2']) assert.equal(constrainedWalkDevice({ hardwareConcurrency: value }), false)
  assert.equal(constrainedWalkDevice(), false)
})
