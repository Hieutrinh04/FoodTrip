import test from 'node:test'
import assert from 'node:assert/strict'
import {journeyWarnings,journeyDay} from '../src/lib/journeyTimeline.js'
const event=(id,kind,start,end)=>({id,kind,title:id,starts_at:`2027-01-01T${start}:00+07:00`,ends_at:`2027-01-01T${end}:00+07:00`})
test('stays do not conflict with daytime activities; overlapping rooms and transports do',()=>{
  const events=[event('hotel','hotel','00:00','23:00'),event('tour','tour','09:00','11:00'),event('bus','bus','10:00','12:00'),event('other-room','hotel','00:00','23:00')]
  const result=journeyWarnings(events)
  assert.deepEqual(result.get('hotel').map(w=>w.id),['other-room'])
  assert.deepEqual(result.get('tour').map(w=>w.id),['bus'])
  assert.equal(result.get('bus')[0].kind,'overlap')
})
test('adjacent transport only warns of a short transfer, without false overlap',()=>{
  const result=journeyWarnings([event('bus','bus','09:00','10:00'),event('tour','tour','10:00','11:00'),event('flight','flight','12:30','14:00')])
  assert.deepEqual(result.get('bus').map(w=>w.kind),['transfer'])
  assert.deepEqual(result.get('flight'),[])
})
test('invalid dates do not generate conflicts and grouping uses Vietnam days',()=>{
  assert.deepEqual(journeyWarnings([{id:'bad',starts_at:'bad',ends_at:'bad'}]).get('bad'),[])
  assert.equal(journeyDay('2026-12-12T19:00:00Z'),'2026-12-13')
})
