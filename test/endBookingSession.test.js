import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionDrafts } from '../src/lib/sessionDrafts.js'
import { discardBookingSession } from '../src/lib/endBookingSession.js'
import { rememberTransport, recallTransport, clearTransportSession } from '../src/lib/transportSession.js'

test('ending an activity clears only its owner booking drafts, preserving refund and other account data', () => {
  const store = createSessionDrafts()
  for (const key of ['alice/planner:step', 'alice/bus-selection:route:leg', 'alice/hotel:room:guestName', 'alice/trip-cart:items', 'alice/__resume']) store.write(key, 'draft')
  store.write('alice/trip-order:paid:refund', { bank: 'saved refund account' })
  store.write('bob/planner:step', 4)
  store.write('alice/other:settings', 'keep')
  let cleared = 0
  discardBookingSession('alice', store, () => cleared++)
  assert.equal(cleared, 1)
  assert.deepEqual(store.entries('alice/').map(([key]) => key).sort(), ['alice/other:settings', 'alice/trip-order:paid:refund'])
  assert.equal(store.read('bob/planner:step'), 4)
})

test('uncertain booking requests block reset atomically, including standalone flight and round-trip requests', () => {
  for (const name of ['trip-cart:pending', 'flight-search:route:pendingRequest', 'bus-roundtrip:route:pending']) {
    const store = createSessionDrafts()
    store.write('alice/planner:step', 4)
    store.write('alice/' + name, { key: 'original-request' })
    assert.throws(() => discardBookingSession('alice', store, () => assert.fail('must not clear transport')), /pending-booking/)
    assert.equal(store.read('alice/planner:step'), 4)
    assert.equal(store.read('alice/' + name).key, 'original-request')
  }
})

test('ending an activity clears remembered transport searches as well as draft storage', () => {
  rememberTransport('bus', { from: 'hanoi', to: 'sapa', people: 2 })
  rememberTransport('flight', { from: 'HAN', to: 'DAD' })
  clearTransportSession()
  assert.deepEqual(recallTransport('bus'), {})
  assert.deepEqual(recallTransport('flight'), {})
})
