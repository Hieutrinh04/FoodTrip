import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPOT_REACH, blocked, cameraReach, cleanChat, decorBlocker, heightAt, keyDirection, nearestSpot, roomAt, spawnOf, spotPosition, step, towards, worldOf } from '../src/lib/walk.js'
import { LANDMARKS, SCENES } from '../src/data/landmarks.js'

const flat = (extra = {}) => worldOf({ radius: 30, ground: 'stone', walls: [[-1, -1, 1, 1]], ...extra })

test('walking stops at a wall and slides along it', () => {
  const w = flat()
  const hit = step(w, { x: -3, y: 0, z: 0.5 }, { x: 1, z: 0 }, 2.5)
  assert.ok(hit.x > -3 && hit.x <= -1.35, 'advance to the wall without entering it')
  const slide = step(w, { x: -1.5, y: 0, z: 0 }, { x: 1, z: 1 }, 1)
  assert.ok(slide.z > 0 && slide.x <= -1.35, 'at an angle it slides along the wall')
  assert.ok(Math.abs(step(w, { x: -3, y: 0, z: 3 }, { x: 1, z: 0 }, 1).x + 2) < 1e-8)
})

test('nobody leaves the grounds', () => {
  const w = flat({ walls: [] })
  assert.equal(blocked(w, 30, 0, 0), true)
  assert.ok(step(w, { x: 29.5, y: 0, z: 0 }, { x: 1, z: 0 }, 2).x <= 29.65)
})

test('stairs climb, a high ledge stops you, and you can drop off it', () => {
  const w = worldOf({ radius: 30, floors: [{ rect: [0, -2, 4, 2], y: [0, 3], along: 'x' }, { rect: [4, -2, 8, 2], y: 3 }] })
  let p = { x: -1, y: 0, z: 0 }
  for (let i = 0; i < 40; i++) p = step(w, p, { x: 1, z: 0 }, 0.2)
  assert.ok(p.x > 5 && p.y === 3, 'up the stairs onto the platform')
  const side = step(w, { x: 6, y: 0, z: 3 }, { x: 0, z: -1 }, 1)
  assert.ok(side.z >= 2.35 && side.y === 0, 'from the ground stop before the platform')
  const edge = step(w, { x: 6, y: 3, z: 1.9 }, { x: 0, z: 1 }, 0.2)
  assert.ok(edge.z > 2 && edge.y === 3, 'keep support while the body still overlaps the ledge')
  const off = step(w, { x: 6, y: 3, z: 1.9 }, { x: 0, z: 1 }, 0.5)
  assert.ok(off.z > 2 && off.y === 0, 'stepping off its edge you land on the ground')
})

test('a passage runs under an upper floor, and a water ground only holds floors', () => {
  const w = worldOf({ radius: 30, floors: [{ rect: [-2, -2, 2, 2], y: 4, hollow: true }] })
  assert.equal(heightAt(w, 0, 0, 0), 0, 'from below you stay below')
  assert.equal(heightAt(w, 0, 0, 4), 4, 'from above you stay above')
  const lake = worldOf({ radius: 30, ground: 'water', floors: [{ rect: [-1, -5, 1, 5], y: 0.4 }] })
  assert.ok(step(lake, { x: 0, y: 0.4, z: 0 }, { x: 1, z: 0 }, 2).x <= .65, 'keep body support on the boardwalk')
  assert.ok(Math.abs(step(lake, { x: 0, y: 0.4, z: 0 }, { x: 0, z: 1 }, 2).z-2)<1e-8)
})

test('courtyard furniture is solid, and turning it a quarter swaps its sides', () => {
  assert.deepEqual(decorBlocker(['bench', 0, 0]), [-0.9, -0.35, 0.9, 0.35])
  assert.deepEqual(decorBlocker(['bench', 0, 0, Math.PI / 2]), [-0.35, -0.9, 0.35, 0.9])
  assert.equal(decorBlocker(['unknown', 0, 0]), null)
})

test('clicked targets and keys turn into directions', () => {
  assert.equal(towards({ x: 0, z: 0 }, { x: 0.05, z: 0 }), null, 'arrived')
  assert.deepEqual(towards({ x: 0, z: 0 }, { x: 2, z: 0 }), { x: 2, z: 0 })
  const fwd = keyDirection({ forward: true }, 0)
  assert.ok(Math.abs(fwd.x) < 1e-9 && fwd.z === -1, 'forward goes into the screen')
  assert.equal(keyDirection({}, 0), null)
})

test('the camera stays near the grounds, coming closer at the edge', () => {
  assert.equal(cameraReach({ x: 0, z: 0 }, 0, 1, 8.5, 20), 8.5)
  assert.ok(Math.abs(10 + cameraReach({ x: 0, z: 10 }, 0, 1, 8.5, 13.5) - 13.5) < 1e-9)
  assert.equal(cameraReach({ x: 0, z: 12.8 }, 0, 1, 8.5, 13.5), 1.5)
})

/** Everywhere a visitor can walk to from the spawn, by trying small steps in eight directions. */
function explore(scene) {
  const world = worldOf(scene)
  const start = spawnOf(scene)
  const key = (p) => `${Math.round(p.x * 2)},${Math.round(p.z * 2)},${Math.round(p.y * 4)}`
  const seen = new Map([[key(start), start]])
  const queue = [start]
  const dirs = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 4), z: Math.sin((i * Math.PI) / 4) }))
  while (queue.length) {
    const p = queue.shift()
    for (const d of dirs) {
      let q = p
      for (let k = 0; k < 5; k++) q = step(world, q, d, 0.1)
      const id = key(q)
      if (!seen.has(id)) { seen.set(id, q); queue.push(q) }
    }
  }
  return [...seen.values()]
}

for (const l of LANDMARKS) {
  test(`${l.id}: arrive free, and reach every spot and every room on foot`, () => {
    const scene = SCENES[l.id]
    assert.ok(scene, 'has a scene')
    const world = worldOf(scene)
    const start = spawnOf(scene)
    assert.equal(blocked(world, start.x, start.z, start.y), false, 'the spawn is free')
    for (const d of scene.decor ?? []) assert.equal(blocked(world, d[1], d[2], d[4] ?? 0), true, `${d[0]} at ${d[1]},${d[2]} is solid`)
    const reached = explore(scene)
    for (const spot of scene.spots) {
      const s = spotPosition(spot)
      assert.equal(blocked(world, s.x, s.z, s.y), true, `${spot.id}'s prop is solid`)
      assert.ok(reached.some((p) => nearestSpot(p, scene, SPOT_REACH)?.id === spot.id), `${spot.id} can be reached`)
    }
    for (const room of scene.rooms ?? []) assert.ok(reached.some((p) => roomAt(p, scene) === room), `the ${room.roof} room at ${room.rect} can be entered`)
  })
}

test('chat stays short and carries no links, emails or phone numbers', () => {
  assert.equal(cleanChat('  Đẹp   quá!  '), 'Đẹp quá!')
  assert.equal(cleanChat(''), null)
  assert.equal(cleanChat('vào https://spam.example'), null)
  assert.equal(cleanChat('xem trang abc.com nhé'), null)
  assert.equal(cleanChat('mail mình a.b@example.com'), null)
  assert.equal(cleanChat('gọi 0912 345 678 nha'), null)
  assert.equal(cleanChat('x'.repeat(300)).length, 120)
  assert.equal(cleanChat('Năm 1049 chùa được dựng'), 'Năm 1049 chùa được dựng', 'a year is not a phone number')
})
