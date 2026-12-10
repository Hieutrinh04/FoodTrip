import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createWalkMaterialRetirement } from '../src/lib/walkMaterialRetirement.js'
import { characterMaterial, disposeCharacterMaterials } from '../src/lib/characterMaterials.js'
import { disposeWalkScene } from '../src/lib/disposeWalkScene.js'

function tracked() {
  const material = new THREE.MeshStandardMaterial()
  let disposed = 0
  material.addEventListener('dispose', () => disposed++)
  return { material, count: () => disposed }
}

test('retains at most one outgoing world until the next frame, then releases materials', () => {
  const pool = createWalkMaterialRetirement(), a = tracked(), b = tracked()
  pool.retire([a.material])
  assert.equal(a.count(), 0)
  assert.equal(a.material.userData.retiredForScene, true)
  pool.retire([b.material])
  assert.equal(a.count(), 1)
  assert.equal(pool.count(), 1)
  pool.flush()
  assert.equal(b.count(), 1)
  assert.equal(pool.count(), 0)
  assert.equal(b.material.userData.retiredForScene, undefined)
})

test('hidden pages and closed sessions dispose immediately; effect replay can reopen', () => {
  let visible = true
  const pool = createWalkMaterialRetirement({ canHold: () => visible }), a = tracked(), b = tracked(), c = tracked()
  pool.retire([a.material]); pool.close()
  assert.equal(a.count(), 1)
  pool.retire([b.material])
  assert.equal(b.count(), 1)
  pool.open(); pool.retire([c.material])
  assert.equal(c.count(), 0)
  pool.flush(); visible = false
  const d = tracked(); pool.retire([d.material])
  assert.equal(d.count(), 1)
  assert.equal(pool.count(), 0)
})

test('world cleanup releases geometry immediately but preserves shared character materials until session exit', () => {
  const pool = createWalkMaterialRetirement(), root = new THREE.Group(), owned = tracked()
  const shared = characterMaterial('#123456'), geometry = new THREE.BoxGeometry()
  let sharedDisposed = 0, geometryDisposed = 0
  shared.addEventListener('dispose', () => sharedDisposed++)
  geometry.addEventListener('dispose', () => geometryDisposed++)
  root.add(new THREE.Mesh(geometry, owned.material), new THREE.Mesh(geometry, shared))
  disposeWalkScene(root, [], pool.retire)
  assert.equal(geometryDisposed, 1)
  assert.equal(owned.count(), 0)
  assert.equal(sharedDisposed, 0)
  assert.equal(characterMaterial('#123456'), shared)
  pool.flush(); disposeCharacterMaterials()
  assert.equal(owned.count(), 1)
  assert.equal(sharedDisposed, 1)
  assert.notEqual(characterMaterial('#123456'), shared)
  disposeCharacterMaterials()
})
