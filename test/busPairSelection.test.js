import test from 'node:test'
import assert from 'node:assert/strict'
import {busPairProblem,busPairMessage} from '../src/lib/busPairSelection.js'
const out={payment:{online:true},operator:{is_simulated:true},seats_left:2,arrives_at:'2026-12-15T01:00:00+07:00'}
const back={...out,departs_at:'2026-12-15T06:00:00+07:00'}
test('round-trip pairing compares arrival across midnight and rejects equal or earlier return',()=>{
 assert.equal(busPairProblem(out,back,2),null)
 for(const departs_at of ['2026-12-14T23:00:00+07:00',out.arrives_at,'invalid'])assert.equal(busPairProblem(out,{...back,departs_at},2),'return-too-early')
})
test('round-trip pairing requires both departures, matching mode, online payment and sufficient seats',()=>{
 assert.equal(busPairProblem(out,null,2),'choose-both')
 assert.equal(busPairProblem(out,{...back,payment:{online:false}},2),'online-required')
 assert.equal(busPairProblem(out,{...back,operator:{is_simulated:false}},2),'mode-mismatch')
 assert.equal(busPairProblem(out,{...back,seats_left:1},2),'not-enough-seats')
 assert.match(busPairMessage('return-too-early'),/đổi ngày về/)
})
