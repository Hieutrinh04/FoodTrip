import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLanternAssets } from '../src/lib/lanternAssets.js'
import { createLanternGroup } from '../src/lib/lanternGroup.js'

test('native lantern groups retain the exact borrowed meshes, materials and local transforms', () => {
  const assets = createLanternAssets()
  for (const detail of [false, true]) for (const size of [.05, .2, .32]) for (const glow of [.6, 1.8]) {
    const shapes = assets.geometry(size, detail), body = assets.body('#e4442b', glow), gold = assets.gold('#e2a93b')
    const first = createLanternGroup(shapes, body, gold, size), second = createLanternGroup(shapes, body, gold, size)
    assert.notEqual(first, second)
    assert.equal(first.children.length, 4)
    const expected = [[shapes.body, body, 0], [shapes.cap, gold, -size * .95], [shapes.cap, gold, size * .95], [shapes.tassel, gold, -size * 1.45]]
    first.children.forEach((mesh, i) => {
      assert.equal(mesh.geometry, expected[i][0]); assert.equal(mesh.material, expected[i][1])
      assert.deepEqual(mesh.position.toArray(), [0, expected[i][2], 0])
      assert.deepEqual(mesh.scale.toArray(), [1, 1, 1]); assert.deepEqual(mesh.rotation.toArray(), [0, 0, 0, 'XYZ'])
      assert.equal(mesh.castShadow, false); assert.equal(mesh.receiveShadow, false)
      assert.notEqual(mesh, second.children[i]); assert.equal(mesh.geometry, second.children[i].geometry)
    })
    // Removing one placement must not release resources borrowed by another.
    first.clear()
    assert.equal(second.children.length, 4)
    assert.equal(second.children[0].geometry, shapes.body)
  }
  assets.clear()
})
