import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCENES } from '../src/data/landmarks.js'
import { blocked, nearestSpot, spawnOf, worldOf } from '../src/lib/walk.js'
import { findWalkRoute, guideAngle, mapPoint, routeProgress, walkSegment } from '../src/lib/walkNavigation.js'

for (const [id, scene] of Object.entries(SCENES)) test(`${id}: directions reach every interaction using real body collision and storeys`, () => {
  const world = worldOf(scene)
  for (const spot of scene.spots) {
    const path = findWalkRoute(scene, spawnOf(scene), spot.id)
    assert.ok(path?.length, `${spot.id}: has a path`)
    assert.equal(nearestSpot(path.at(-1), scene)?.id, spot.id)
    assert.ok(Math.abs(path.at(-1).y - (spot.y ?? 0)) < 0.75)
    for (let i = 0; i < path.length; i++) {
      const p = path[i]
      assert.equal(blocked(world, p.x, p.z, p.y), false)
      if (i) { const reached = walkSegment(world, path[i - 1], p); assert.ok(reached); assert.ok(Math.abs(reached.y - p.y) < 0.001) }
    }
  }
})

test('routes from an upper storey return by stairs instead of falling off a ledge', () => {
  const scene = SCENES['ngo-mon-hue']
  const path = findWalkRoute(scene, { x: -4, y: 4.2, z: -0.9 }, 'incense')
  assert.ok(path?.length); assert.ok(path.some((p) => p.y > 0.5 && p.y < 3.8))
  assert.equal(nearestSpot(path.at(-1), scene)?.id, 'incense')
  const world = worldOf(scene)
  assert.equal(walkSegment(world, { x: -14, y: 4.2, z: 11.5 }, { x: -14, z: 13 }), null)
})

test('arbitrary positions can enter the graph; invalid and sealed destinations fail safely', () => {
  const scene = SCENES['chua-mot-cot']
  assert.ok(findWalkRoute(scene, { x: 1.23, y: 0, z: 12.47 }, 'incense'))
  assert.equal(findWalkRoute(scene, spawnOf(scene), 'missing'), null)
  assert.equal(findWalkRoute(scene, { x: NaN, y: 0, z: 1 }, 'incense'), null)
  const sealed = { radius: 6, ground: 'stone', floors: [], decor: [], walls: [[-6, -0.1, 6, 0.1]], spots: [{ id: 'sealed', kind: 'photo', at: [0, -4] }] }
  assert.equal(findWalkRoute(sealed, { x: 0, y: 0, z: 4 }, 'sealed'), null)
  assert.equal(findWalkRoute(scene, spawnOf(scene), 'incense', 1), null)
})

test('route progress distinguishes storeys, detects deviations and shrinks distance on arrival', () => {
  const path = [{ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, { x: 4, y: 4, z: 4 }, { x: 0, y: 4, z: 0 }]
  assert.equal(routeProgress(path, { x: 0, y: 4, z: 0 }).index, 3)
  assert.equal(routeProgress(path, path[3]).remaining, 0)
  assert.equal(routeProgress(path, { x: 20, y: 0, z: 20 }).offRoute, true)
  assert.equal(routeProgress(null, path[0]).offRoute, true)
})

test('map projection and direction arrows agree with world coordinates and camera heading', () => {
  assert.deepEqual(mapPoint({ radius: 20 }, { x: 0, z: 0 }), { x: 50, y: 50 })
  assert.deepEqual(mapPoint({ radius: 20 }, { x: 20, z: -20 }), { x: 100, y: 0 })
  const p = { x: 0, z: 0 }
  assert.equal(guideAngle(p, { x: 0, z: -1 }), 0)
  assert.equal(guideAngle(p, { x: 1, z: 0 }), 90)
  assert.ok(Math.abs(guideAngle(p, { x: -1, z: 0 }, Math.PI / 2)) < 1e-8)
})
