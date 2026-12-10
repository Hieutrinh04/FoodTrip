import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildingShellGeometry } from '../src/lib/buildingGeometry.js'

test('facade batching retains every box triangle, face normal and UV exactly once', () => {
  const original = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), { walls, caps } = buildingShellGeometry()
  assert.equal(walls.index.count, 24); assert.equal(caps.index.count, 12)
  const indices = [...walls.index.array, ...caps.index.array].sort((a, b) => a - b)
  assert.deepEqual(indices, [...original.index.array].sort((a, b) => a - b))
  for (const geometry of [walls, caps]) {
    assert.equal(geometry.groups.length, 0)
    for (const name of ['position', 'normal', 'uv']) assert.deepEqual(geometry.attributes[name].array, original.attributes[name].array)
  }
})
