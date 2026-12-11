import { test } from 'node:test'
import assert from 'node:assert/strict'
import { busJourneyParams, busJourneySearch, readBusJourney } from '../src/lib/busJourney.js'

const journey = { from: 'hanoi', to: 'sapa', date: '2027-06-20', back: '2027-06-22' }
const trip = { route: { from_stop: 'hanoi', to_stop: 'sapa' }, departs_at: '2027-06-20T10:00:00+07:00' }
test('round-trip context matches the actual route and local departure date', () => {
  const params = new URLSearchParams(busJourneyParams(journey, 'out'))
  assert.deepEqual(readBusJourney(params, trip), { ...journey, direction: 'out' })
  assert.equal(readBusJourney(params, { ...trip, route: { from_stop: 'sapa', to_stop: 'hanoi' } }), null)
  assert.equal(readBusJourney(params, { ...trip, departs_at: '2027-06-21T10:00:00+07:00' }), null)
  params.set('jback','2027-02-30')
  assert.equal(readBusJourney(params, trip), null)
  params.set('jback','2027-06-19')
  assert.equal(readBusJourney(params, trip), null)
})
test('links restore both legs or search the remaining leg only, without external navigation', () => {
  const out = { ...journey, direction: 'out' }
  assert.equal(busJourneySearch(out,2,null,true), '/tickets?type=bus&from=sapa&to=hanoi&date=2027-06-22&people=2')
  assert.equal(busJourneySearch({ ...journey, direction:'back' },2,null,true), '/tickets?type=bus&from=hanoi&to=sapa&date=2027-06-20&people=2')
  assert.equal(busJourneySearch(out,2,'operator-id'), '/tickets?type=bus&from=hanoi&to=sapa&date=2027-06-20&back=2027-06-22&people=2&operator=operator-id')
})
