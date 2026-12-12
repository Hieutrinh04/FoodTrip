import test from 'node:test'
import assert from 'node:assert/strict'
import {flightServerNow} from '../src/lib/flights.js'

test('hold clock follows the server even when laptop or phone time is wrong',()=>{
  const server=Date.parse('2026-12-11T12:00:00Z')
  for(const skew of [-3600000,3600000]){
    const received=server+skew
    const ticket={server_now:new Date(server).toISOString(),client_received_at:received}
    assert.equal(flightServerNow(ticket,received+120000),server+120000)
    assert.equal(flightServerNow(ticket,received-10000),server,'backward local clock does not subtract server time')
  }
})
test('legacy ticket data uses local time until a server timestamp is available',()=>{
  assert.equal(flightServerNow({},123456),123456)
  assert.equal(flightServerNow({server_now:'bad',client_received_at:123},456),456)
})
