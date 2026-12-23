import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCENES, LANDMARKS } from '../src/data/landmarks.js'
import { spawnOf } from '../src/lib/walk.js'
import { findWalkRoute } from '../src/lib/walkNavigation.js'
import { fixtures, guideReply, lifeFrame, paddle, pickFixture, withGuide } from '../src/lib/walkLife.js'

for(const [id,base] of Object.entries(SCENES)) test('walk up to each interaction in '+id,()=>{
  const scene=withGuide(base), items=fixtures(id,scene)
  assert.ok(items.some(i=>i.kind==='sit'))
  assert.ok(items.some(i=>i.kind==='talk'))
  for(const item of items){
    const path=findWalkRoute(scene,spawnOf(scene),item.id,45000,{at:item.approach,y:item.y})
    const end=path?.at(-1)
    assert.ok(end && Math.hypot(end.x-item.approach[0],end.z-item.approach[1],end.y-item.y)<.05,item.kind)
  }
})
test('click the guide but not through walls',()=>{
  const scene=SCENES['trang-an'], items=fixtures('trang-an',scene)
  const eye={x:items[0].x,y:1.3,z:26}, dir={x:0,y:0,z:-1}
  assert.equal(pickFixture(eye,dir,scene,items)?.kind,'talk')
  assert.equal(pickFixture(eye,dir,{walls:[[1,25,2,25.1]]},items),null)
})
test('rowing is bounded and exits on the dock even with reduced motion',()=>{
  for(const motion of [true,false]){
    const boat=fixtures('trang-an',SCENES['trang-an']).find(i=>i.kind==='boat')
    const job={...boat,active:true,age:0,blend:0,phase:0,strokes:0,offset:0}
    const ground={x:boat.x,y:.4,z:boat.approach[1]}
    for(let i=0;i<300;i++){
      paddle(job)
      const p=lifeFrame(job,ground,.05,motion)
      assert.ok(p.z>=2.94 && Number.isFinite(p.y))
    }
    assert.equal(job.offset,13)
    job.leaving=true
    let p
    for(let i=0;i<150;i++) if(!(p=lifeFrame(job,ground,.05,motion))) break
    assert.equal(p,null)
    assert.equal(job.offset,0)
  }
})
test('guide replies use the selected landmark in both languages',()=>{
  for(const l of LANDMARKS) for(const lang of ['vi','en']){
    assert.ok(guideReply(l,lang,'history',0).includes(l.era[lang]))
    assert.equal(guideReply(l,lang,'Điều thú vị',0),l.facts[0][lang])
  }
})
