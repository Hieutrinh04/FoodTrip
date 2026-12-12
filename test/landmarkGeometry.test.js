import { test } from 'node:test'
import assert from 'node:assert/strict'
import { karstGeometry, mountainGeometry, roofGeometry, roofHeight, terraceContour } from '../src/lib/landmarkGeometry.js'

function finiteGeometry(g) {
  for (const name of ['position', 'normal']) for (const v of g.attributes[name].array) assert.ok(Number.isFinite(v), `${name} must stay finite`)
  for (const index of g.index.array) assert.ok(index >= 0 && index < g.attributes.position.count)
}

test('roof shells are closed, with upward tiles, an underside and raised eaves at both scales', () => {
  for (const scale of [0.1, 1, 20]) for (const gable of [false, true]) {
    const options = { width: 2 * scale, depth: scale, height: 0.4 * scale, lift: 0.12 * scale, gable }
    const g = roofGeometry(options)
    finiteGeometry(g)
    const edges = new Map()
    const indices = g.index.array
    for (let i = 0; i < indices.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = indices[i + k], b = indices[i + (k + 1) % 3]
      const key = a < b ? `${a},${b}` : `${b},${a}`
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
    assert.ok([...edges.values()].every((n) => n === 2), 'no open or non-manifold edges')
    assert.equal(g.groups.length, 2)
    assert.ok(roofHeight(scale, scale / 2, options) > roofHeight(0, scale / 2, options), 'curled corners')
    assert.ok(g.boundingBox.min.y < 0, 'soffit has real thickness')
    g.dispose()
  }
})

test('limestone cliffs meet along a seamless, deterministic ring without disconnected faces', () => {
  const g = karstGeometry(1.55, 0.32, 3), copy = karstGeometry(1.55, 0.32, 3)
  finiteGeometry(g)
  assert.deepEqual(g.attributes.position.array, copy.attributes.position.array)
  assert.equal(g.boundingBox.min.y, 0)
  assert.ok(Math.abs(g.boundingBox.max.y - 1.55) < 0.00001)
  for (let ring = 0; ring <= 20; ring++) for (const name of ['position', 'normal']) {
    const a = g.attributes[name], i = ring * 41
    for (let axis = 0; axis < 3; axis++) assert.equal(a.array[i * 3 + axis], a.array[(i + 40) * 3 + axis])
  }
  assert.notDeepEqual(g.attributes.position.array, karstGeometry(1.55, 0.32, 4).attributes.position.array)
  g.dispose(); copy.dispose()
})

test('terrace contours remain nested and never intersect the bank on the next level', () => {
  for (const seed of [2, 5, 13]) {
    const outer = terraceContour(0.75, seed), inner = terraceContour(0.75, seed, 0.9)
    for (let i = 0; i < outer.length; i++) {
      assert.ok(inner[i].length() < outer[i].length())
      assert.ok(Math.abs(inner[i].clone().normalize().dot(outer[i].clone().normalize()) - 1) < 0.00001)
    }
  }
})

test('mountain ridges remain valid at the apex and on the ground', () => {
  const g = mountainGeometry(7)
  finiteGeometry(g)
  assert.equal(g.boundingBox.min.y, 0)
  assert.equal(g.boundingBox.max.y, 1)
  assert.ok(g.boundingBox.max.x > 0.9)
  g.dispose()
})
