import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SCENES} from '../src/data/landmarks.js'
import {aerialScenery} from '../src/lib/aerialScenery.js'
import {aerialFrame} from '../src/lib/walkCamera.js'

for(const [id,scene] of Object.entries(SCENES)){
  test(id+' has repeatable aerial scenery within the mesh budget',()=>{
    const mesh=aerialScenery(id,scene.radius)
    const again=aerialScenery(id,scene.radius)
    assert.deepEqual(mesh.attributes.position.array,again.attributes.position.array)
    assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count))
    assert.ok(mesh.index.count>0 && mesh.index.count<120000)
    for(const attr of Object.values(mesh.attributes))assert.ok(attr.array.every(Number.isFinite))
    for(const aspect of [375/828,1280/828]){
      const view=aerialFrame(scene.radius,aspect,{yaw:0.45,pitch:0.87,distance:8.5,view:{}},0,false)
      const angle=Math.atan(Math.tan(view.fov*Math.PI/360)*Math.min(1,aspect))
      assert.ok(view.distance*Math.sin(angle)>scene.radius)
    }
    mesh.dispose()
    again.dispose()
  })
}
