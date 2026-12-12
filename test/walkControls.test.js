import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resetWalkInput, sampleQuality, simulateWalk, stickVector, viewGestures } from '../src/lib/walkControls.js'
import { cameraBoom, cameraClearance, pickWalkSurface } from '../src/lib/walkCamera.js'
import { worldOf } from '../src/lib/walk.js'

const input = () => ({ keys: {}, yaw: 0, pitch: 0.42, distance: 8.5, target: null })
const world = (walls = []) => worldOf({ radius: 100, walls })
const state = () => ({ pos: { x: 0, y: 0, z: 0 }, vx: 0, vz: 0, accumulator: 0 })

test('walking speed is consistent at 15, 30, 60 and 144 Hz, including diagonal movement', () => {
  const distances = []
  for (const hz of [15, 30, 60, 144]) {
    const s = state(), i = input(); i.keys.forward = i.keys.right = true
    for (let frame = 0; frame < hz * 2; frame++) simulateWalk(s, i, world(), 1 / hz)
    distances.push(Math.hypot(s.pos.x, s.pos.z))
    assert.ok(Math.abs(s.pos.x + s.pos.z) < 1e-8)
  }
  assert.ok(Math.max(...distances) - Math.min(...distances) < 0.04)
  assert.ok(distances[0] > 7.5 && distances[0] < 8)
})

test('release brakes promptly; a background reset stops immediately without catching up', () => {
  const s = state(), i = input(); i.keys.right = true
  for (let f = 0; f < 60; f++) simulateWalk(s, i, world(), 1 / 60)
  i.keys = {}; const at = s.pos.x
  for (let f = 0; f < 30; f++) simulateWalk(s, i, world(), 1 / 60)
  assert.ok(s.pos.x - at < 0.17); assert.equal(s.vx, 0)
  i.keys.right = true; i.target = { x: 90, z: 90 }; i.stick = { x: 1, y: 1 }
  resetWalkInput(i)
  const p = s.pos; simulateWalk(s, i, world(), 120)
  assert.deepEqual(s.pos, p); assert.equal(i.target, null); assert.equal(i.stick, null)
})

test('running cannot tunnel through a wall and slides on the free axis', () => {
  const s = state(), i = input(); i.keys.right = i.keys.forward = i.keys.run = true
  const w = world([[1, -10, 1.2, 10]])
  for (let f = 0; f < 15; f++) simulateWalk(s, i, w, 1 / 15)
  assert.ok(s.pos.x < 0.66); assert.ok(s.pos.z < -4)
})

test('wall contact is precise across frame rates, stays still under pressure and releases from corners', () => {
  for (const hz of [15,30,60,144]) for (const touch of [false,true]) {
    const s=state(), i=input(), w=world([[1.2,-8,1.23,8],[-8,-2,1.23,-1.97]])
    if(touch)i.stick={x:1,y:0};else i.keys={right:true,run:true}
    for(let n=0;n<hz;n++)simulateWalk(s,i,w,1/hz)
    assert.ok(s.pos.x>.849 && s.pos.x<=.85, `close contact at ${hz} Hz`)
    const contact={...s.pos}
    for(let n=0;n<hz;n++)simulateWalk(s,i,w,1/hz)
    assert.deepEqual(s.pos,contact,'holding against a wall does not creep')
    if(touch)i.stick={x:Math.SQRT1_2,y:-Math.SQRT1_2};else i.keys.forward=true
    for(let n=0;n<hz;n++)simulateWalk(s,i,w,1/hz)
    assert.ok(s.pos.z>=-1.62 && s.pos.z<-1.619,'slide along the wall into the corner')
    assert.ok(s.pos.x>.849 && s.pos.x<=.85)
    if(touch)i.stick={x:-1,y:0};else i.keys={left:true,run:true}
    for(let n=0;n<hz/4;n++)simulateWalk(s,i,w,1/hz)
    assert.ok(s.pos.x<.2,'reversing input frees the character immediately')
    assert.ok(s.pos.z>=-1.62,'never cross the second wall')
  }
})

test('analog has a dead zone, proportional speed, no diagonal boost, and uses visible camera yaw', () => {
  assert.deepEqual(stickVector(2, 2), { x: 0, y: 0 })
  const half = stickVector(20, 0), full = stickVector(100, 100)
  assert.ok(half.x > 0 && half.x < 1); assert.ok(Math.abs(Math.hypot(full.x, full.y) - 1) < 1e-8)
  const s = state(), i = input(); i.stick = { x: 0, y: -0.5 }; i.cameraYaw = Math.PI / 2
  for (let f = 0; f < 60; f++) simulateWalk(s, i, world(), 1 / 60)
  assert.ok(s.pos.x < -1.7 && s.pos.x > -2); assert.ok(Math.abs(s.pos.z) < 1e-6)
})

const pointer = (id, x, y, button = 0) => ({ pointerId: id, clientX: x, clientY: y, button })
test('mouse taps, dragging back to the origin, cancellation and right-button look remain distinct', () => {
  const i = input(), taps = [], g = viewGestures(i, (e) => taps.push(e.pointerId))
  g.down(pointer(1, 100, 100)); g.up(pointer(1, 102, 100)); assert.deepEqual(taps, [1])
  g.down(pointer(1, 100, 100)); g.move(pointer(1, 160, 140)); g.move(pointer(1, 100, 100)); g.up(pointer(1, 100, 100)); assert.equal(taps.length, 1)
  g.down(pointer(2, 0, 0, 2)); g.move(pointer(2, 30, 30, 2)); g.up(pointer(2, 30, 30, 2)); assert.equal(taps.length, 1)
  g.down(pointer(3, 10, 10)); g.cancel(3); g.up(pointer(3, 10, 10)); assert.equal(taps.length, 1)
})

test('pinching zooms with bounds, rebases remaining finger, and never sends a walking target', () => {
  const i = input(), g = viewGestures(i, () => assert.fail('a pinch must not tap'))
  g.down(pointer(1, 0, 0)); g.down(pointer(2, 100, 0)); g.move(pointer(2, 200, 0))
  assert.equal(i.distance, 4.25)
  g.up(pointer(2, 200, 0)); g.cancel(2)
  const yaw = i.yaw; g.move(pointer(1, 10, 0)); assert.ok(Math.abs(i.yaw - yaw) < 0.1)
  g.up(pointer(1, 10, 0))
  for (let n = 0; n < 30; n++) g.wheel({ deltaY: -100, deltaMode: 0 })
  assert.equal(i.distance, 3.5)
  for (let n = 0; n < 30; n++) g.wheel({ deltaY: 10, deltaMode: 1 })
  assert.equal(i.distance, 14)
  assert.ok(i.pitch >= 0.16 && i.pitch <= 1.15)
})

test('quality needs sustained slow frames to reduce and sustained headroom to restore', () => {
  const s = {}, changes = []
  for (let n = 0; n < 80; n++) { const change = sampleQuality(s, 1 / 20); if (change) changes.push(change) }
  assert.deepEqual(changes, ['smooth'])
  assert.equal(sampleQuality(s, 10), null)
  const fresh = {}, recovered = []
  for (let n = 0; n < 60 * 17; n++) { const change = sampleQuality(fresh, 1 / 60); if (change) recovered.push(change) }
  assert.deepEqual(recovered, ['sharp'])
  const stalled = {}
  assert.equal(sampleQuality(stalled, 2), null); assert.equal(sampleQuality(stalled, 2), null)
  assert.equal(sampleQuality(stalled, 2), 'smooth')
})

test('camera retracts ahead of walls at matching heights and can look above lower obstacles', () => {
  const w = world([[2, -2, 3, 2, 0, 3]])
  const origin = { x: 0, y: 1.2, z: 0 }, direction = { x: 1, y: 0, z: 0 }
  assert.ok(cameraClearance(w, origin, direction, 8) < 1.8)
  assert.equal(cameraClearance(w, { ...origin, y: 5 }, direction, 8), 8)
  assert.equal(cameraClearance(w, origin, { x: 0, y: 1, z: 0 }, 8), 8)
  const near = cameraClearance(world([[0.35, -2, 1, 2, 0, 3]]), origin, direction, 8)
  assert.ok(near > 0 && near < 0.13)
  const boom = cameraBoom(w, origin, Math.PI / 2, 0.2, 8)
  assert.ok(boom.distance < 2)
})

test('picking uses the closest deck, stairs and real ground; water, holes and sky are not walk targets', () => {
  const scene = { radius: 30, ground: 'water', floors: [{ rect: [-2, -2, 2, 2], y: 3 }] }
  assert.deepEqual(pickWalkSurface({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, scene), { x: 0, z: 0 })
  assert.equal(pickWalkSurface({ x: 8, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, scene), null)
  assert.equal(pickWalkSurface({ x: 0, y: 10, z: 0 }, { x: 0, y: 1, z: 0 }, scene), null)
  const ramp = { ...scene, floors: [{ rect: [0, 0, 4, 4], along: 'x', y: [0, 4] }] }
  assert.deepEqual(pickWalkSurface({ x: 2, y: 10, z: 2 }, { x: 0, y: -1, z: 0 }, ramp), { x: 2, z: 2 })
  assert.equal(pickWalkSurface({ x: 50, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, { radius: 30, ground: 'stone' }), null)
})
