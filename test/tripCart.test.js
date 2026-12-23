import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mergeTripCart} from '../src/lib/tripCart.js'
test('changing a date or destination replaces the edited item rather than charging both',()=>{
 const old=[{id:'a',kind:'hotel',identity:'hotel:old'},{id:'b',kind:'flight',identity:'flight:keep'}]
 const next=mergeTripCart(old,[{id:'c',kind:'hotel',identity:'hotel:new'}],'a')
 assert.deepEqual(next.map(i=>i.id),['b','c'])
 assert.deepEqual(mergeTripCart(old,[{id:'d',kind:'bus',identity:'bus:new'}],'a').map(i=>i.id),['a','b','d'])
})
test('editing a bus round trip replaces the pair, without dropping other services',()=>{
 const items=[{id:'a',kind:'bus',bundle:'pair',identity:'out'},{id:'b',kind:'bus',bundle:'pair',identity:'back'},{id:'c',kind:'tour',identity:'tour'}]
 assert.deepEqual(mergeTripCart(items,[{id:'x',kind:'bus',bundle:'new',identity:'new-out'},{id:'y',kind:'bus',bundle:'new',identity:'new-back'}],'a').map(i=>i.id),['c','x','y'])
 assert.throws(()=>mergeTripCart(Array.from({length:20},(_,id)=>({id,identity:String(id)})),[{id:21,identity:'21'}]),/20 dịch vụ/)
})

test('changing a route replaces the whole old pair while keeping unrelated transport',()=>{
 const old=[{kind:'bus',identity:'out',routes:['A>B'],bundle:'ab'},{kind:'bus',identity:'back',routes:['B>A'],bundle:'ab'},{kind:'flight',identity:'flight',routes:['A>B']}]
 const next=mergeTripCart(old,[{kind:'bus',identity:'new',routes:['A>B']}])
 assert.deepEqual(next.map(row=>row.identity),['flight','new'])
})
