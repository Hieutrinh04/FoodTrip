import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foliageCrownGeometry, gardenLayout, grassTuftGeometry, lotusPetalsGeometry, roofEdgingGeometry } from '../src/lib/walkSceneryGeometry.js'
import { WALK_PLANTING } from '../src/data/walkDetails.js'

test('roof caps and organic detail have finite normals, valid indices and a bounded triangle budget', () => {
  for (const [make, budget] of [
    [() => roofEdgingGeometry({ width: 5.8, depth: 5.8, height: 1.7, lift: 0.75 }), 2500],
    [() => roofEdgingGeometry({ width: 0.6, depth: 0.4, height: 0.2, lift: 0.05, gable: true }), 1300],
    [foliageCrownGeometry, 400], [lotusPetalsGeometry, 1000], [grassTuftGeometry, 100],
  ]) {
    const geometry = make(), positions = geometry.attributes.position
    assert.ok(Array.from(positions.array).every(Number.isFinite))
    assert.ok(Array.from(geometry.attributes.normal.array).every(Number.isFinite))
    assert.ok((geometry.index?.count ?? positions.count) / 3 <= budget)
    if (geometry.index) for (const index of geometry.index.array) assert.ok(index < positions.count)
    assert.ok(geometry.boundingBox)
    geometry.dispose()
  }
})

test('roof edging follows raised corners at both map and walking scales', () => {
  for (const scale of [0.1, 1, 8]) {
    const width = 5.8 * scale, height = 1.7 * scale, lift = 0.75 * scale
    const geometry = roofEdgingGeometry({ width, depth: width, height, lift })
    const bounds = geometry.boundingBox, margin = width * 0.012
    assert.ok(bounds.min.x >= -width / 2 - margin)
    assert.ok(bounds.max.x <= width / 2 + margin)
    assert.ok(bounds.max.y <= height + margin)
    assert.ok(bounds.max.y >= height)
    assert.ok(bounds.min.y >= -margin)
    geometry.dispose()
  }
})

test('garden detail is repeatable, stays in authored beds and preserves ground heights', () => {
  for (const [id, beds] of Object.entries(WALK_PLANTING)) {
    const layout = gardenLayout(id, beds)
    assert.deepEqual(layout, gardenLayout(id, beds))
    assert.equal(layout.grass.length, beds.length * 36)
    assert.equal(layout.flowers.length, beds.length * 8)
    assert.equal(layout.stones.length, beds.length * 7)
    for (const plant of layout.grass) assert.ok(beds.some(([x, y, z, spread]) => plant.y === y && Math.hypot(plant.x - x, plant.z - z) <= spread))
    for (const stone of layout.stones) assert.ok(beds.some(([x, y, z, spread]) => Math.abs(stone.y - y - 0.025) < 1e-6 && Math.hypot(stone.x - x, stone.z - z) <= spread))
  }
  assert.notDeepEqual(gardenLayout('place-a', WALK_PLANTING['chua-cau']), gardenLayout('place-b', WALK_PLANTING['chua-cau']))
  assert.deepEqual(gardenLayout('none', []), { grass: [], flowers: [], stones: [] })
})

test('distant foliage retains a rounded irregular silhouette with fewer triangles', () => {
  const full = foliageCrownGeometry(), light = foliageCrownGeometry(1)
  assert.ok(light.index.count < full.index.count * 0.5)
  for (const name of ['position', 'normal']) assert.ok([...light.attributes[name].array].every(Number.isFinite))
  for (const axis of ['x', 'y', 'z']) {
    assert.ok(Math.abs(light.boundingBox.min[axis] - full.boundingBox.min[axis]) < 0.2)
    assert.ok(Math.abs(light.boundingBox.max[axis] - full.boundingBox.max[axis]) < 0.2)
  }
  full.dispose(); light.dispose()
})
