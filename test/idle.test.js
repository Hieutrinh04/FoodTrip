import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ADMIN_IDLE_MINUTES, idleState } from '../src/lib/idle.js'

test('an admin session warns two minutes before it signs itself out', () => {
  const min = 60e3
  assert.equal(ADMIN_IDLE_MINUTES, 30)
  assert.equal(idleState(10 * min, 0), 'active')
  assert.equal(idleState(27.9 * min, 0), 'active')
  assert.equal(idleState(28 * min, 0), 'warn')
  assert.equal(idleState(30 * min, 0), 'expired')
  assert.equal(idleState(5, 10), 'active', 'a clock that goes back never signs out')
})
