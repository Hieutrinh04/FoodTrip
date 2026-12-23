import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SCENES} from '../src/data/landmarks.js'
import {aerialScenery} from '../src/lib/aerialScenery.js'
import {aerialSurfaces, aerialMaterial} from '../src/lib/aerialSurfaces.js'

for (const [id,scene] of Object.entries(SCENES)) {
  test(id + ' batches water, shadows and night pools within the original aerial budget', () => {
    const {scenery,surface} = aerialSurfaces(id, shadow => aerialScenery(id,scene.radius,shadow))
    assert.ok((scenery.index.count+surface.index.count)/3 < 40000)
    const count=surface.attributes.position.count
    for(const attr of Object.values(surface.attributes)){
      assert.equal(attr.count,count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    const kinds=new Set()
    for(let i=0;i<count;i+=4)kinds.add(surface.attributes.patchInfo.getX(i))
    assert.ok(kinds.has(2) && kinds.has(3))
    assert.equal(kinds.has(0)||kinds.has(-1),id!=='cho-ben-thanh')
    assert.ok(surface.index.array.every(i=>i<count))
    assert.equal(surface.index.count, count/4*6)
    scenery.dispose()
    surface.dispose()
  })
}

test('surface shader does not require scene textures or an offscreen render',()=>{
  const m=aerialMaterial()
  assert.equal(m.depthWrite,false)
  assert.ok(m.fog)
  assert.ok(Object.values(m.uniforms).every(u=>!u.value?.isTexture))
  m.dispose()
})
