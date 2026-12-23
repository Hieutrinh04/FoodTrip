import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {compactWalkTiles,staticMaterialKey,parkBakedLeaf,parkBakedBranches} from '../src/lib/staticBatchPolicy.js'
test('smooth matte surfaces batch by rendered shader without merging distinct textures, glass or metals',()=>{
  const a=new THREE.MeshStandardMaterial({roughness:.8,color:'red'}),b=new THREE.MeshStandardMaterial({roughness:1,color:'blue'})
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(),a)
  assert.notEqual(staticMaterialKey(a,mesh),staticMaterialKey(b,mesh))
  assert.equal(staticMaterialKey(a,mesh,true),staticMaterialKey(b,mesh,true))
  b.metalness=.4
  assert.notEqual(staticMaterialKey(a,mesh,true),staticMaterialKey(b,mesh,true))
  b.metalness=0;b.map=new THREE.Texture()
  assert.notEqual(staticMaterialKey(a,mesh,true),staticMaterialKey(b,mesh,true))
  a.dispose();b.dispose();b.map.dispose();mesh.geometry.dispose()
})
test('parked source leaves skip repeated transforms and restore when batching ends',()=>{
  const root=new THREE.Group(),leaf=new THREE.Object3D(),moving=new THREE.Object3D()
  root.add(leaf,moving);leaf.position.x=4;moving.position.x=8;root.updateMatrixWorld(true)
  const original=leaf.updateMatrixWorld,restore=parkBakedLeaf(leaf)
  let updates=0
  moving.updateMatrixWorld=function(force){updates++;THREE.Object3D.prototype.updateMatrixWorld.call(this,force)}
  root.position.x=2;root.updateMatrixWorld(true)
  assert.equal(updates,1);assert.equal(leaf.matrixWorld.elements[12],4)
  assert.equal(moving.matrixWorld.elements[12],10)
  restore();root.updateMatrixWorld(true)
  assert.equal(leaf.visible,true);assert.equal(leaf.updateMatrixWorld,original)
  assert.equal(leaf.matrixWorld.elements[12],6)
})
test('sources with children keep their world updates so dynamic descendants remain intact',()=>{
  const parent=new THREE.Object3D(),child=new THREE.Object3D();parent.add(child)
  const update=parent.updateMatrixWorld,restore=parkBakedLeaf(parent)
  assert.equal(parent.updateMatrixWorld,update)
  restore();assert.equal(parent.visible,true)
})

test('only fully baked branches sleep and new children wake their ancestors',()=>{
  const root=new THREE.Group(), house=new THREE.Group(), roof=new THREE.Group()
  const leaf=new THREE.Mesh(), live=new THREE.Group(), door=new THREE.Object3D()
  root.add(house,live)
  house.add(roof)
  roof.add(leaf)
  live.add(door)
  const restoreLeaf=parkBakedLeaf(leaf)
  const restore=parkBakedBranches(root)
  assert.equal(house.visible,false)
  assert.equal(roof.visible,false)
  assert.equal(live.visible,true)
  const light=new THREE.Object3D()
  roof.add(light)
  root.position.x=2
  root.updateMatrixWorld(true)
  assert.equal(house.visible,true)
  assert.equal(roof.visible,true)
  assert.equal(light.matrixWorld.elements[12],2)
  assert.equal(leaf.visible,false)
  roof.remove(light)
  restore()
  const undo=parkBakedBranches(root)
  undo()
  restoreLeaf()
  assert.equal(house.visible,true)
  assert.equal(roof.updateMatrixWorld,THREE.Object3D.prototype.updateMatrixWorld)
  assert.equal(leaf.visible,true)
})

test('sparse tiles only join compatible opaque batches under the geometry budget',()=>{
  const bucket=(key,count,transparent=false)=>({key,material:{transparent},parts:[{geometry:{index:{count}}}]})
  const tiles=compactWalkTiles([bucket('a',900),bucket('b',60),bucket('a',2700),bucket('a',12),
    bucket('b',30,true),bucket('a',4000)])
  assert.deepEqual(tiles.map(t=>t.parts.map(p=>p.geometry.index.count)),[[900,2700],[60],[12],[30],[4000]])
})
test('only a pass with disabled shadows can share caster and receiver tiles',()=>{
  const m=new THREE.MeshStandardMaterial()
  const a={castShadow:true},b={receiveShadow:true}
  assert.notEqual(staticMaterialKey(m,a,true),staticMaterialKey(m,b,true))
  assert.equal(staticMaterialKey(m,a,true,false),staticMaterialKey(m,b,true,false))
  m.dispose()
})
