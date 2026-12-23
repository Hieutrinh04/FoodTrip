import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { movingInstances } from '../src/lib/movingInstances.js'

function fixture() {
  const root = new THREE.Group(), geometry = new THREE.BoxGeometry(), actors = [], sources = []
  root.position.set(4, 0, -2); root.rotation.y = 0.2
  for (const [i, color] of ['#b83219', '#239d45'].entries()) {
    const actor = new THREE.Group(); actor.position.set(i * 3, 0, 0)
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }))
    mesh.position.set(0, 0.7, 0.4); mesh.scale.set(0.5, 1, 2)
    actor.add(mesh); root.add(actor); actors.push(actor); sources.push(mesh)
  }
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
  camera.position.set(4, 5, 22); camera.lookAt(4, 0, -2); camera.updateMatrixWorld()
  return { root, geometry, actors, sources, camera }
}

test('moving instances retain per-part colour and transforms as actors move under a transformed parent', () => {
  const { root, actors, sources, camera } = fixture(), fleet = movingInstances(root)
  assert.equal(fleet.batches.length, 1)
  actors[1].position.set(2, 1, -4); actors[1].rotation.y = 0.7
  fleet.update(camera)
  const mesh = fleet.batches[0].mesh
  assert.equal(mesh.count, 2)
  for (let i = 0; i < 2; i++) {
    const matrix = new THREE.Matrix4(); mesh.getMatrixAt(i, matrix)
    matrix.premultiply(root.matrixWorld)
    sources[i].updateWorldMatrix(true, false)
    matrix.elements.forEach((n, j) => assert.ok(Math.abs(n - sources[i].matrixWorld.elements[j]) < 1e-5))
    const color = new THREE.Color(); mesh.getColorAt(i, color)
    for (const channel of ['r', 'g', 'b']) assert.ok(Math.abs(color[channel] - sources[i].material.color[channel]) < 1e-5)
  }
  fleet.dispose()
})

test('offscreen actors are culled and reappear with correct colours; cleanup restores sources without disposing shared geometry', () => {
  const { root, actors, sources, geometry, camera } = fixture(), fleet = movingInstances(root)
  let disposed = 0; geometry.addEventListener('dispose', () => disposed++)
  const mesh = fleet.batches[0].mesh
  actors[0].position.x = 500; fleet.update(camera)
  assert.equal(mesh.count, 1)
  const color = new THREE.Color(); mesh.getColorAt(0, color)
  assert.ok(Math.abs(color.g - sources[1].material.color.g) < 1e-5)
  actors[0].position.x = 0; fleet.update(camera); assert.equal(mesh.count, 2)
  fleet.dispose(); assert.ok(sources.every((source) => source.visible)); assert.equal(disposed, 0)
  const retry = movingInstances(root); retry.update(camera); assert.equal(retry.batches[0].mesh.count, 2); retry.dispose()
})

test('different lighting and transparent or textured parts keep their materials and original rendering path', () => {
  const { root, sources, camera } = fixture()
  sources[1].material.emissive.set('#ff7700')
  const fleet = movingInstances(root); fleet.update(camera)
  assert.equal(fleet.batches.length, 0); assert.ok(sources.every((source) => source.visible)); fleet.dispose()
  sources[1].material.emissive.set(0); sources[1].material.transparent = true
  const transparent = movingInstances(root); assert.equal(transparent.batches.length, 0); transparent.dispose()
  sources[1].material.transparent = false; sources[1].material.map = new THREE.Texture()
  const textured = movingInstances(root); assert.equal(textured.batches.length, 0); textured.dispose()
})

test('wide view skips tiny trim and restores it when returning to street level',()=>{
  const {root,actors,sources,camera}=fixture()
  sources[0].scale.setScalar(.08)
  const branch=new THREE.Group()
  actors[0].add(branch)
  branch.add(sources[0])
  const fleet=movingInstances(root)
  const mesh=fleet.batches[0].mesh
  assert.equal(branch.visible,false)
  camera.userData.distantOrbit=true
  fleet.update(camera)
  assert.equal(mesh.count,1)
  camera.userData.distantOrbit=false
  fleet.update(camera)
  assert.equal(mesh.count,2)
  fleet.dispose()
  assert.equal(branch.visible,true)
  assert.equal(sources[0].visible,true)
})

test('movement only uploads colours again when the visible order changes',()=>{
  const {root,actors,camera}=fixture()
  const fleet=movingInstances(root), mesh=fleet.batches[0].mesh
  fleet.update(camera)
  const version=mesh.instanceColor.version
  actors[1].position.x+=.1
  fleet.update(camera)
  assert.equal(mesh.instanceColor.version,version)
  actors[0].position.x=500
  fleet.update(camera)
  assert.ok(mesh.instanceColor.version>version)
  fleet.dispose()
})
