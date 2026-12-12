import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCENES } from '../src/data/landmarks.js'
import { blocked, nearestSpot, spawnOf, worldOf } from '../src/lib/walk.js'
import { findWalkRoute } from '../src/lib/walkNavigation.js'
import { advanceTour, arriveTravel, createTravel, pauseTravel, tourStops } from '../src/lib/walkTour.js'
import { resetWalkInput, simulateWalk } from '../src/lib/walkControls.js'

function inputFor(path, travel) { return { keys: {}, yaw: 0, guide: { request: 1, path }, travel } }
function stateAt(pos) { return { pos, vx: 0, vz: 0, accumulator: 0 } }

for (const [id, scene] of Object.entries(SCENES)) test(`${id}: the complete tour physically reaches every stop without entering an obstacle`, () => {
  const world = worldOf(scene), stops = tourStops(id, scene), travel = createTravel(stops, 'tour')
  let pos = spawnOf(scene)
  for (const spotId of stops) {
    const path = findWalkRoute(scene, pos, spotId)
    assert.ok(path?.length, `${spotId} has a route`)
    Object.assign(travel, { status: 'walking', request: 1, cursor: 1, waypoint: null })
    const input = inputFor(path, travel), state = stateAt(pos)
    let frames = 0
    while (travel.status === 'walking' && frames++ < 18000) {
      simulateWalk(state, input, world, 1 / 60)
      assert.equal(blocked(world, state.pos.x, state.pos.z, state.pos.y), false, `${spotId}: stays clear`)
      // Match the app's arrival check, which stops in interaction range.
      if (frames % 15 === 0 && nearestSpot(state.pos, scene)?.id === spotId) arriveTravel(travel)
    }
    assert.equal(travel.status, 'waiting', `${spotId}: safely arrived`)
    assert.equal(nearestSpot(state.pos, scene)?.id, spotId)
    assert.ok(travel.reached.includes(spotId)); pos = state.pos
    advanceTour(travel)
  }
  assert.equal(travel.status, 'complete'); assert.deepEqual(travel.reached, stops); assert.equal(travel.skipped.length, 0)
})

test('the narrow bridge exit and the top stair landing also work at 15 and 144 Hz', () => {
  for (const id of ['chua-cau', 'ruong-bac-thang-sa-pa']) {
    const scene = SCENES[id], world = worldOf(scene), spotId = id === 'chua-cau' ? 'photo' : 'flute'
    const start = id === 'chua-cau' ? { x: 0.0001, y: 1.4, z: 2.0001 } : { x: 1.0001, y: 5.39996142857143, z: -6.9999 }
    const path = findWalkRoute(scene, start, spotId); assert.ok(path)
    for (const hz of [15, 144]) {
      const travel = Object.assign(createTravel([spotId]), { status: 'walking', request: 1 }), state = stateAt(start)
      for (let f = 0; travel.status === 'walking' && f < hz * 180; f++) simulateWalk(state, inputFor(path, travel), world, 1 / hz)
      assert.equal(travel.status, 'arrived', `${id} at ${hz}Hz`)
      assert.equal(nearestSpot(state.pos, scene)?.id, spotId)
    }
  }
})

test('keyboard and joystick take over immediately and manual acceleration stays frame-rate independent', () => {
  const scene = SCENES['chua-mot-cot'], world = worldOf(scene), path = findWalkRoute(scene, spawnOf(scene), 'incense')
  for (const source of ['keys', 'stick']) {
    const travel = Object.assign(createTravel(['incense']), { status: 'walking', request: 1 }), input = inputFor(path, travel), state = stateAt(spawnOf(scene))
    simulateWalk(state, input, world, 0.1)
    if (source === 'keys') input.keys.right = true; else input.stick = { x: 1, y: 0 }
    for (let f = 0; f < 60; f++) simulateWalk(state, input, world, 1 / 60)
    assert.equal(travel.status, 'paused'); assert.equal(travel.reason, 'manual'); assert.ok(state.vx > 3.5)
    assert.ok(state.pos.x > 3)
  }
})

test('pause during planning, focus loss, cancelled paths and changed obstacles never restart movement', () => {
  const scene = SCENES['chua-mot-cot'], path = findWalkRoute(scene, spawnOf(scene), 'photo'), travel = createTravel(['photo']), input = inputFor(path, travel)
  pauseTravel(input); assert.equal(travel.status, 'paused')
  const state = stateAt(spawnOf(scene)); simulateWalk(state, input, worldOf(scene), 0.1)
  assert.deepEqual(state.pos, spawnOf(scene))
  travel.status = 'walking'; travel.request = 1; simulateWalk(state, input, worldOf(scene), 0.1)
  resetWalkInput(input); const stopped = { ...state.pos }
  for (let f = 0; f < 20; f++) simulateWalk(state, input, worldOf(scene), 1 / 60)
  assert.deepEqual(state.pos, stopped); assert.equal(travel.status, 'paused')
  const wallWorld = worldOf({ radius: 20, walls: [[0.8, -2, 1, 2]] })
  const blockedTravel = Object.assign(createTravel(['target']), { status: 'walking', request: 1 })
  const blockedInput = inputFor([{ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }], blockedTravel), body = stateAt({ x: 0, y: 0, z: 0 })
  for (let f = 0; blockedTravel.status === 'walking' && f < 200; f++) simulateWalk(body, blockedInput, wallWorld, 1 / 60)
  assert.equal(blockedTravel.status, 'blocked'); assert.ok(body.pos.x < 0.46)
})

test('tour filtering, explicit next/skip and completion account for each stop once', () => {
  const scene = SCENES['chua-mot-cot'], all = tourStops('chua-mot-cot', scene)
  assert.deepEqual(all, ['photo', 'lantern', 'incense'])
  assert.deepEqual(tourStops('chua-mot-cot', scene, new Set(['photo']), true), ['lantern', 'incense'])
  assert.deepEqual(tourStops('chua-mot-cot', scene, new Set(all), true), [])
  const t = createTravel(all, 'tour')
  arriveTravel(t); arriveTravel(t); assert.deepEqual(t.reached, ['photo'])
  assert.equal(t.stopIndex, 0); assert.equal(t.status, 'waiting')
  assert.equal(advanceTour(t), 'lantern'); assert.equal(advanceTour(t, true), 'incense')
  arriveTravel(t); assert.equal(advanceTour(t), null)
  assert.equal(t.status, 'complete'); assert.deepEqual(t.reached, ['photo', 'incense']); assert.deepEqual(t.skipped, ['lantern'])
  assert.equal(advanceTour(t, true), null)
})
