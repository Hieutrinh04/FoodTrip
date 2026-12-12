import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeOffers, offerPayload, offerState } from '../src/lib/offers.js'

const NOW = Date.parse('2026-11-10T03:00:00Z') // 10:00 on 10/11 in Vietnam

test('an offer reads as running, scheduled, ended, paused or hidden', () => {
  const o = { valid_from: '2026-11-01', valid_until: '2026-11-30', status: 'active', admin_hidden: false }
  assert.equal(offerState(o, NOW), 'running')
  assert.equal(offerState({ ...o, valid_from: '2026-11-11' }, NOW), 'scheduled')
  assert.equal(offerState({ ...o, valid_until: '2026-11-09' }, NOW), 'ended')
  assert.equal(offerState({ ...o, valid_until: '2026-11-10' }, NOW), 'running', 'the last day still counts')
  assert.equal(offerState({ ...o, status: 'paused' }, NOW), 'paused')
  assert.equal(offerState({ ...o, admin_hidden: true, status: 'paused' }, NOW), 'hidden')
})

test('the form becomes a row for exactly one partner, or names the wrong field', () => {
  const form = { title: 'Giảm 15% cuối tuần', details: 'Áp dụng cho đặt phòng từ 2 đêm', offer_type: 'discount', city_id: 'hanoi', valid_from: '2026-11-10', valid_until: '2026-12-10' }
  assert.deepEqual(offerPayload(form, { propertyId: 'p1' }, NOW).row, { city_id: 'hanoi', title: 'Giảm 15% cuối tuần', details: 'Áp dụng cho đặt phòng từ 2 đêm', offer_type: 'discount', terms_note: null, valid_from: '2026-11-10', valid_until: '2026-12-10', tour_id: null, property_id: 'p1' })
  assert.equal(offerPayload({ ...form, tour_id: 't1' }, { operatorId: 'o1' }, NOW).row.tour_id, 't1')
  assert.equal(offerPayload({ ...form, tour_id: 't1' }, { propertyId: 'p1' }, NOW).row.tour_id, null, 'a stay offer has no tour')
  assert.equal(offerPayload({ ...form, valid_from: '' }, { propertyId: 'p1' }, NOW).row.valid_from, '2026-11-10', 'starts today by default')
  assert.equal(offerPayload(form, {}, NOW).error, 'target')
  assert.equal(offerPayload(form, { propertyId: 'p1', operatorId: 'o1' }, NOW).error, 'target')
  assert.equal(offerPayload({ ...form, valid_until: '2026-11-01' }, { propertyId: 'p1' }, NOW).error, 'valid_until')
  assert.equal(offerPayload({ ...form, valid_until: '2028-01-01' }, { propertyId: 'p1' }, NOW).error, 'too_long')
  assert.equal(offerPayload({ ...form, offer_type: 'cashback' }, { propertyId: 'p1' }, NOW).error, 'offer_type')
})

test('public offers come from active_offers; unavailable means null, not an empty promise', async () => {
  let asked = null
  const rows = await activeOffers({ cityId: 'hanoi' }, { rpc: async (args) => { asked = args; return { data: [{ id: 'o1' }], error: null } } })
  assert.deepEqual(asked, { p_city: 'hanoi', p_hotel: null, p_tour: null })
  assert.deepEqual(rows, [{ id: 'o1' }])
  assert.equal(await activeOffers({}, { rpc: null }), null)
  assert.equal(await activeOffers({}, { rpc: async () => ({ data: null, error: { code: 'PGRST202' } }) }), null)
})
