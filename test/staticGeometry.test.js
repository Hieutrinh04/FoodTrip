import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bakeStaticGeometry, characterDetail, mergeStaticGeometry } from '../src/lib/staticGeometry.js'

test('indexed batching preserves triangles, normals, UVs and transforms using fewer vertex bytes', () => {
  const source = new THREE.SphereGeometry(1, 16, 12), material = new THREE.MeshStandardMaterial({ color: '#a35532' })
  const mesh = new THREE.Mesh(source, material); mesh.position.set(2, 3, 4); mesh.updateMatrixWorld()
  const baked = bakeStaticGeometry(mesh, new THREE.Matrix4()), flat = source.toNonIndexed()
  assert.equal(baked.index.count, flat.attributes.position.count)
  assert.ok(baked.attributes.position.count < flat.attributes.position.count / 2)
  assert.equal(source.attributes.color, undefined)
  baked.computeBoundingBox(); assert.ok(baked.boundingBox.min.x > 0.99)
  for (const attribute of Object.values(baked.attributes)) assert.ok([...attribute.array].every(Number.isFinite))
  for (const index of baked.index.array) assert.ok(index < baked.attributes.position.count)
  for (const geometry of [source, baked, flat]) geometry.dispose()
  material.dispose()
})

test('non-indexed and indexed parts can share one batch with equivalent triangle counts', () => {
  const material = new THREE.MeshStandardMaterial(), shapes = [new THREE.BoxGeometry(), new THREE.IcosahedronGeometry(1, 1)]
  const baked = shapes.map((geometry) => bakeStaticGeometry(new THREE.Mesh(geometry, material), new THREE.Matrix4()))
  const merged = mergeGeometries(baked)
  assert.equal(merged.index.count, baked.reduce((count, geometry) => count + geometry.index.count, 0))
  for (const geometry of [...shapes, ...baked, merged]) geometry.dispose()
  material.dispose()
})

test('repeated textures are baked once without changing the original texture or geometry', () => {
  const map = new THREE.Texture(); map.repeat.set(3, 2); map.offset.set(0.1, 0.2)
  const material = new THREE.MeshStandardMaterial({ map }), shape = new THREE.BoxGeometry()
  const before = shape.attributes.uv.array.slice(), geometry = bakeStaticGeometry(new THREE.Mesh(shape, material), new THREE.Matrix4())
  assert.ok(Math.abs(geometry.attributes.uv.getX(0) - (before[0] * 3 + 0.1)) < 1e-6)
  assert.deepEqual(shape.attributes.uv.array, before); assert.equal(map.repeat.x, 3)
  geometry.dispose(); shape.dispose(); material.dispose(); map.dispose()
})

test('near characters keep articulation while distant characters use the light rig without flicker', () => {
  assert.equal(characterDetail(11 ** 2, true, false), true)
  assert.equal(characterDetail(15 ** 2, true, false), false)
  assert.equal(characterDetail(11 ** 2, false, false), false)
  assert.equal(characterDetail(9 ** 2, false, false), true)
  assert.equal(characterDetail(19 ** 2, false, true), true)
})

test('direct batching matches the previous bake/merge for transformed, textured and mixed indexed parts', () => {
  const map = new THREE.Texture(); map.repeat.set(2.3, 1.7); map.rotation = 0.3; map.offset.set(0.2, -0.1)
  const shapes = [new THREE.BoxGeometry(), new THREE.IcosahedronGeometry(1, 1), new THREE.PlaneGeometry()]
  shapes[2].deleteAttribute('normal'); shapes[2].deleteAttribute('uv')
  const parts = shapes.map((geometry, i) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: i === 0 ? map : null, color: ['#c44a22', '#359482', '#d4b28a'][i] }))
    mesh.position.set(i * 2, i, -i); mesh.rotation.set(0.1, i * 0.3, -0.2); mesh.scale.set(1, 2, 0.6); mesh.updateMatrixWorld()
    return mesh
  })
  const toBatch = new THREE.Matrix4().makeRotationY(0.2), originals = shapes.map((geometry) => geometry.attributes.position.array.slice())
  const baked = parts.map((mesh) => bakeStaticGeometry(mesh, toBatch)), reference = mergeGeometries(baked), actual = mergeStaticGeometry(parts, toBatch)
  assert.deepEqual([...actual.index.array], [...reference.index.array])
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const expected = reference.attributes[name].array, got = actual.attributes[name].array
    assert.equal(got.length, expected.length)
    for (let i = 0; i < got.length; i++) assert.ok(Math.abs(got[i] - expected[i]) < 1e-5, `${name}[${i}]`)
  }
  shapes.forEach((geometry, i) => assert.deepEqual(geometry.attributes.position.array, originals[i]))
  assert.equal(shapes[2].attributes.normal, undefined)
  for (const geometry of [...shapes, ...baked, reference, actual]) geometry.dispose()
})

test('large direct batches retain valid 32-bit indices beyond 65535 vertices', () => {
  const geometry = new THREE.PlaneGeometry(10, 10, 260, 260), mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial())
  mesh.updateMatrixWorld()
  const actual = mergeStaticGeometry([mesh], new THREE.Matrix4())
  assert.ok(actual.index.array instanceof Uint32Array)
  assert.equal(actual.index.getX(actual.index.count - 1), geometry.index.getX(geometry.index.count - 1))
  actual.dispose(); geometry.dispose()
})

test('compact scenery normals halve normal bytes without changing geometry, colours or UVs', () => {
  const shapes = [new THREE.SphereGeometry(1, 16, 12), new THREE.BoxGeometry().toNonIndexed(), new THREE.PlaneGeometry()]
  shapes[2].deleteAttribute('normal')
  const map = new THREE.Texture(); map.rotation = .43; map.repeat.set(2.7, 3.1)
  const material = new THREE.MeshStandardMaterial({ color: '#a65731', map })
  const parts = shapes.map((geometry, i) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(i * 3, 2 - i, i); mesh.rotation.set(.24, -.61 * i, .39)
    mesh.scale.set(i === 1 ? -1 : 1.2, 2.1, .7); mesh.updateMatrixWorld()
    return mesh
  })
  const matrix = new THREE.Matrix4().makeRotationY(.21)
  const full = mergeStaticGeometry(parts, matrix), compact = mergeStaticGeometry(parts, matrix, { compactNormals: true })
  assert.ok(compact.attributes.normal.array instanceof Int16Array)
  assert.equal(compact.attributes.normal.normalized, true)
  assert.equal(compact.attributes.normal.array.byteLength, full.attributes.normal.array.byteLength / 2)
  for (const name of ['position', 'color', 'uv']) assert.deepEqual(compact.attributes[name].array, full.attributes[name].array)
  assert.deepEqual(compact.index.array, full.index.array)
  for (let i = 0; i < full.attributes.normal.count; i++) {
    const actual = new THREE.Vector3().fromBufferAttribute(compact.attributes.normal, i)
    const expected = new THREE.Vector3().fromBufferAttribute(full.attributes.normal, i)
    for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(actual[axis] - expected[axis]) <= 1 / 32767)
    assert.ok(Math.abs(actual.length() - 1) < .00004)
  }
  assert.equal(shapes[2].attributes.normal, undefined)
  for (const geometry of [...shapes, full, compact]) geometry.dispose()
  material.dispose(); map.dispose()
})
