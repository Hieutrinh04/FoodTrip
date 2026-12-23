import test from 'node:test'
import assert from 'node:assert/strict'
import { SCENES } from '../src/data/landmarks.js'
import { meadowGeometry } from '../src/lib/walkMeadow.js'
import { walkingWater } from '../src/lib/aerialSurfaces.js'

for (const [id,scene] of Object.entries(SCENES)) {
  test(id+' has bounded plant geometry and draws only water near the visitor',()=>{
    const low=meadowGeometry(id,true), full=meadowGeometry(id,false)
    assert.ok(low.index.count>0 && low.index.count<full.index.count/2)
    assert.ok(low.index.count/3<=2300 && full.index.count/3<=6600)
    for (const g of [low,full]) {
      const {position,color,bend}=g.attributes
      assert.equal(position.count,color.count)
      assert.equal(position.count,bend.count)
      assert.ok(g.index.array.every(i=>i<position.count))
      assert.ok(position.array.every(Number.isFinite))
      assert.ok(bend.array.every(v=>v>=0 && v<=1.17))
      g.dispose()
    }
    const water=walkingWater(id)
    if (['cho-ben-thanh','ngo-mon-hue','ruong-bac-thang-sa-pa'].includes(id)) return assert.equal(water,null)
    assert.ok(water.drawRange.count===6 || water.drawRange.count===12)
    for(const i of water.index.array.slice(0,water.drawRange.count)) {
      assert.equal(water.attributes.patchInfo.getX(i),0)
      assert.ok(water.attributes.position.getY(i)<.2)
    }
    assert.ok(scene.radius>0)
    water.dispose()
  })
}
