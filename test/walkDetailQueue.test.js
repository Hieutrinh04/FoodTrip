import test from 'node:test'
import assert from 'node:assert/strict'
import {createWalkDetailQueue} from '../src/lib/walkDetailQueue.js'
test('entry and active controls take priority; upgrades coalesce and drain separately',()=>{
  let at=0,ready=false,busy=false,next=null
  const events=[]
  const q=createWalkDetailQueue({ready:()=>ready,busy:()=>busy,now:()=>at,schedule:fn=>{next=fn;return fn},cancel:()=>{next=null},entryMs:1000,cooldownMs:750})
  const tick=t=>{at=t;const fn=next;next=null;fn?.()}
  q.request('a',()=>events.push('obsolete'));q.request('a',()=>events.push('a'));q.request('b',()=>events.push('b'))
  tick(1000);assert.deepEqual(events,[])
  ready=true;tick(1250);tick(2000);assert.deepEqual(events,[])
  busy=true;tick(2500);busy=false;tick(2750);assert.deepEqual(events,[])
  tick(3000);assert.deepEqual(events,['a'])
  tick(3250);assert.deepEqual(events,['a'])
  tick(3750);assert.deepEqual(events,['a','b'])
})
test('unmount and cancelled requests cannot update a retired scene; reset can be replayed',()=>{
  let at=0,next=null
  const calls=[]
  const q=createWalkDetailQueue({ready:()=>true,busy:()=>false,now:()=>at,schedule:fn=>{next=fn;return fn},cancel:()=>{next=null},entryMs:0})
  q.request('old',()=>calls.push('old'));q.cancel('old');assert.equal(next,null)
  q.request('retired',()=>calls.push('retired'));q.reset();assert.equal(next,null)
  q.request('new',()=>calls.push('new'));at=1000;next();assert.deepEqual(calls,['new'])
  q.reset()
})
