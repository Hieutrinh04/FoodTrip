import {test} from 'node:test'
import assert from 'node:assert/strict'
import {walkFacadeAtlas} from '../src/lib/walkFacadeAtlas.js'
import {Vector2} from 'three'

test('background windows share a page without crossing tile borders, including night lighting',()=>{
  let canvases=0
  const atlas=walkFacadeAtlas(()=>{
    canvases++
    return {getContext:()=>({fillRect(){},scale(){},translate(){},save(){},restore(){}})}
  })
  const tile=(i,night=false)=>atlas.tile('#'+(100000+i),'#705333',2,3,'wood',night)
  const a=tile(0)
  assert.equal(tile(0),a)
  assert.equal(a.glow,null)
  const occupied=new Set()
  for(let i=0;i<64;i++){
    const {map}=tile(i)
    assert.equal(map.source,a.map.source)
    map.updateMatrix()
    const start=new Vector2(0,0).applyMatrix3(map.matrix)
    const end=new Vector2(1,1).applyMatrix3(map.matrix)
    assert.ok(start.x>0 && start.y>0 && end.x<1 && end.y<1)
    occupied.add(start.toArray().join(','))
  }
  assert.equal(occupied.size,64)
  assert.equal(canvases,1)
  const b=tile(64,true)
  assert.notEqual(b.map.source,a.map.source)
  assert.equal(tile(65,true).glow,b.glow)
  assert.equal(canvases,3)
  let disposed=0
  b.glow.addEventListener('dispose',()=>disposed++)
  atlas.clear()
  assert.equal(disposed,1)
  assert.notEqual(tile(0).map.source,a.map.source)
  atlas.clear()
})
