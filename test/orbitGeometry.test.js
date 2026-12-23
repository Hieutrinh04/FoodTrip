import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry, IcosahedronGeometry, Matrix4, Mesh, SphereGeometry, Vector3} from 'three'
import {orbitBatch,orbitGeometry} from '../src/lib/orbitGeometry.js'
import {mergeStaticGeometry} from '../src/lib/staticGeometry.js'
import {aerialFrame} from '../src/lib/walkCamera.js'

function bake(...shapes) {
  const parts = shapes.map(g => new Mesh(g))
  const source = mergeStaticGeometry(parts, new Matrix4())
  return {parts,source}
}
test('distant batches reuse vertex attributes and restore the full mesh on exit or disposal',()=>{
  const {parts,source}=bake(new BoxGeometry(),new SphereGeometry(0.3,12,10),new SphereGeometry(0.03))
  const mesh=new Mesh(source)
  const batch=orbitBatch(mesh,parts)
  batch.set(true)
  const coarse=mesh.geometry
  assert.equal(source.attributes.position,coarse.attributes.position)
  assert.ok(coarse.index.count < source.index.count / 2)
  assert.deepEqual(coarse.index.array.slice(0,36),source.index.array.slice(0,36))
  assert.ok(coarse.index.array.slice(36).every(i=>i>=24 && i<24+13*11))
  batch.set(false)
  assert.equal(mesh.geometry,source)
  batch.set(true)
  assert.equal(mesh.geometry,coarse)
  batch.dispose()
  assert.equal(mesh.geometry,source)
})
test('distant faces point outward, including around the poles',()=>{
  for(const g of [new IcosahedronGeometry(1,1),new SphereGeometry(1,14,11)]){
    const {parts,source}=bake(g)
    const lod=orbitGeometry(source,parts)
    assert.ok(lod.index.count<source.index.count)
    const point=i=>new Vector3().fromBufferAttribute(source.attributes.position,lod.index.getX(i))
    for(let i=0;i<lod.index.count;i+=3){
      const a=point(i),b=point(i+1),c=point(i+2)
      assert.ok(b.sub(a).cross(c.sub(a)).dot(a)>0)
    }
  }
})
test('subpixel detail returns after zoom and large structures stay intact',()=>{
  const {parts,source}=bake(new SphereGeometry(0.04))
  const mesh=new Mesh(source)
  const batch=orbitBatch(mesh,parts)
  batch.set(true)
  assert.equal(mesh.visible,false)
  batch.set(false)
  assert.equal(mesh.visible,true)
  const large=bake(new SphereGeometry(12))
  assert.equal(orbitGeometry(large.source,large.parts),large.source)
})
test('dragging tracks changes faster without overshooting and respects reduced motion',()=>{
  const sample=(dragging,motion=true)=>aerialFrame(30,1,{pitch:0.87,yaw:1,distance:8.5,view:{yaw:0}},1/30,motion,dragging)
  assert.ok(sample(true).yaw>sample(false).yaw && sample(true).yaw<1)
  assert.equal(sample(true,false).yaw,1)
})
