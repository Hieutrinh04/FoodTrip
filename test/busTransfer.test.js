import test from 'node:test'
import assert from 'node:assert/strict'
import {busTransferBalance} from '../supabase/functions/_shared/busTransfer.ts'
test('stored Demo total drives the QR balance without changing the illustrative fare',()=>{
  assert.deepEqual(busTransferBalance(1920000,1920,[]),{totalAmount:1920,receivedAmount:0,amount:1920,catalogueAmount:1920000,demoTransfer:true})
  assert.equal(busTransferBalance(1920000,1920,[{amount:1000}]).amount,920)
  assert.equal(busTransferBalance(1920000,null,[]).amount,1920000)
  assert.equal(busTransferBalance(1920000,1920,[{amount:1920}]).amount,0)
  for(const amount of [0,-1,1920001,1.5])assert.throws(()=>busTransferBalance(1920000,amount,[]),/invalid-bus-payment-total/)
})
