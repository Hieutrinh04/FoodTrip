import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { WALK_BLOCK, WALK_COLUMN, WALK_COLUMN_BASE } from '../src/lib/walkPrimitiveGeometry.js'
import { mergeStaticGeometry } from '../src/lib/staticGeometry.js'

test('shared primitives preserve dimensions, triangles, normals and repeated UVs after batching', () => {
  const map = new THREE.Texture(); map.repeat.set(2, 3)
  const material = new THREE.MeshStandardMaterial({ map })
  const pairs = [
    [WALK_BLOCK, [3.8, 0.16, 7.5], new THREE.BoxGeometry(3.8, 0.16, 7.5)],
    [WALK_COLUMN, [0.17, 3.4, 0.17], new THREE.CylinderGeometry(0.17, 0.187, 3.4, 10)],
    [WALK_COLUMN_BASE, [0.17, 0.02, 0.17], new THREE.CylinderGeometry(0.289, 0.306, 0.02, 10)],
  ]
  for (const [shared, scale, previous] of pairs) {
    const mesh = new THREE.Mesh(shared, material), old = new THREE.Mesh(previous, material)
    mesh.scale.set(...scale)
    for (const object of [mesh, old]) { object.rotation.set(0.2, -0.4, 0.3); object.position.set(2, 1, -4); object.updateMatrixWorld() }
    const a = mergeStaticGeometry([mesh], new THREE.Matrix4()), b = mergeStaticGeometry([old], new THREE.Matrix4())
    assert.deepEqual(a.index.array, b.index.array)
    for (const name of ['position', 'normal', 'uv']) {
      assert.equal(a.attributes[name].array.length, b.attributes[name].array.length)
      a.attributes[name].array.forEach((v, i) => assert.ok(Math.abs(v - b.attributes[name].array[i]) < 0.000002, name))
    }
    shared.dispose() // source buffers must remain usable for another scene
    assert.equal(shared.attributes.position.count, previous.attributes.position.count)
    a.dispose(); b.dispose(); previous.dispose()
  }
  material.dispose(); map.dispose()
})
