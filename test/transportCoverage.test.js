import test from 'node:test'
import assert from 'node:assert/strict'
import {AIRPORTS,GROUND_STOPS} from '../src/lib/gettingThere.js'
import {transportLink} from '../src/lib/transportSession.js'

test('all listed airports retain their endpoints when switching bus/flight tabs',()=>{
  const stops=new Set(GROUND_STOPS.map(s=>s.slug))
  for(let i=0;i<AIRPORTS.length;i++){
    const from=AIRPORTS[i].iata,to=AIRPORTS[(i+1)%AIRPORTS.length].iata
    const bus=new URL(transportLink('bus','flight',{from,to,date:'2027-12-01',back:'2027-12-03',people:2}),'https://foodtrip.invalid').searchParams
    assert.ok(stops.has(bus.get('from')),from+' has a valid ground endpoint')
    assert.ok(stops.has(bus.get('to')),to+' has a valid ground endpoint')
    const flight=new URL(transportLink('flight','bus',Object.fromEntries(bus)),'https://foodtrip.invalid').searchParams
    assert.equal(flight.get('from'),from);assert.equal(flight.get('to'),to)
    assert.equal(flight.get('date'),'2027-12-01');assert.equal(flight.get('back'),'2027-12-03');assert.equal(flight.get('people'),'2')
  }
})
