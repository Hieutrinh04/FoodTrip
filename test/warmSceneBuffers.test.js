import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createWarmSceneBuffers } from '../src/lib/warmSceneBuffers.js'
import { staticGeometryBuffers, restoreStaticGeometry } from '../src/lib/staticGeometry.js'

test('disposed GPU geometry restores from identical CPU arrays with valid indices, bounds and ray hits', () => {
  const geometry = new THREE.BoxGeometry(2, 3, 4); geometry.clearGroups(); geometry.computeBoundingSphere()
  let disposed = 0; geometry.addEventListener('dispose', () => disposed++)
  const cache = createWarmSceneBuffers(), saved = staticGeometryBuffers(geometry)
  geometry.dispose(); cache.put('pagoda/day/smooth/0', saved, 'geometry')
  assert.equal(disposed, 1)
  const restored = restoreStaticGeometry(cache.take('pagoda/day/smooth/0'))
  assert.notEqual(restored, geometry)
  for (const name of Object.keys(geometry.attributes)) assert.equal(restored.attributes[name].array, geometry.attributes[name].array)
  assert.equal(restored.index.array, geometry.index.array)
  assert.ok(restored.boundingSphere.equals(geometry.boundingSphere))
  const mesh = new THREE.Mesh(restored, new THREE.MeshBasicMaterial())
  mesh.updateMatrixWorld()
  const hits = new THREE.Raycaster(new THREE.Vector3(0, 0, 10), new THREE.Vector3(0, 0, -1)).intersectObject(mesh)
  assert.ok(hits.length > 0); assert.ok(Math.abs(hits[0].point.z - 2) < 1e-6)
  restored.dispose(); mesh.material.dispose(); cache.clear()
})

test('geometry cache counts typed-array bytes, rejects oversized payloads and isolates scene profiles', () => {
  const cache = createWarmSceneBuffers({ maxBytes: 32 })
  const data = (n) => ({ attributes: { position: { array: new Float32Array(n), itemSize: 3 } }, index: null, sphere: null })
  cache.put('pagoda/day/smooth', data(6), 'geometry')
  cache.put('pagoda/night/sharp', data(6), 'geometry')
  assert.equal(cache.take('pagoda/day/smooth'), null)
  assert.equal(cache.stats().bytes, 24)
  cache.put('too-big', data(100), 'geometry'); assert.equal(cache.stats().bytes, 24)
  assert.ok(cache.take('pagoda/night/sharp'))
  assert.equal(cache.stats().bytes, 0); cache.clear()
})
