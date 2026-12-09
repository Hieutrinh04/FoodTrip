import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ACTIVITY_TIMING, activityCooldown, advanceGait, characterPose, peerWalkSpeed, sampleWalkRoute, turnTowards } from '../src/lib/walkAnimation.js'

test('footsteps follow distance at different frame rates, and stop at an obstruction', () => {
  const walk = (hz) => {
    const state = { phase: 0, speed: 0, weight: 0 }
    for (let i = 0; i < hz; i++) advanceGait(state, 4 / hz, 4, 1 / hz)
    return state
  }
  const slow = walk(20), fast = walk(120)
  assert.ok(Math.abs(slow.phase - fast.phase) < 0.00001)
  assert.ok(Math.abs(slow.weight - fast.weight) < 0.00001)
  const phase = slow.phase
  for (let i = 0; i < 60; i++) advanceGait(slow, 0, 0, 1 / 60)
  assert.equal(slow.phase, phase)
  assert.ok(slow.weight < 0.00001)
})

test('running has a distinct stride and reduced motion has no gait or idle bob', () => {
  const state = { phase: 1, speed: 8, weight: 1 }
  assert.ok(characterPose(state).lean > 0)
  const off = characterPose(state, null, Infinity, false, 12)
  assert.equal(off.bob, 0); assert.equal(off.leftLeg, 0); assert.equal(off.rightArm, 0)
  advanceGait(state, 0.1, 8, 0.02, false)
  assert.equal(state.phase, 0); assert.equal(state.weight, 0)
})

test('every activity has a bounded, finite pose that ends and yields to navigation', () => {
  for (const [kind, timing] of Object.entries(ACTIVITY_TIMING)) {
    assert.ok(activityCooldown(kind) >= timing.gesture * 1000)
    for (const motion of [true, false]) for (const age of [0, 0.1, timing.gesture / 2, timing.gesture - 0.001]) {
      const pose = characterPose({ phase: 0, speed: 0, weight: 0 }, kind, age, motion)
      assert.equal(pose.active, kind)
      for (const [key, value] of Object.entries(pose)) if (key !== 'active') assert.ok(Number.isFinite(value) && Math.abs(value) < 2, `${kind}: ${key}`)
    }
    assert.equal(characterPose({ phase: 0, speed: 0, weight: 0 }, kind, timing.gesture).active, null)
    assert.equal(characterPose({ phase: 1, speed: 4, weight: 1 }, kind, 0.5).active, null)
  }
  const still = { phase: 0, speed: 0, weight: 0 }
  assert.notEqual(characterPose(still, 'incense', 1).leftSpread, characterPose(still, 'flute', 1).leftSpread)
})

test('turning takes the shortest arc through ±pi and snaps when motion is reduced', () => {
  const from = Math.PI - 0.1, to = -Math.PI + 0.1
  const next = turnTowards(from, to, 1 / 60)
  assert.ok(next > from && next - from < 0.2)
  assert.equal(turnTowards(from, to, 1 / 60, false), to)
})

test('locals pause at route ends, stay on the authored path and handle degenerate paths', () => {
  const path = { line: [[0, 0], [4, 0]], speed: 1 }
  assert.equal(sampleWalkRoute(path, 4.5).moving, false)
  assert.equal(sampleWalkRoute(path, 4.5).x, 4)
  assert.ok(sampleWalkRoute(path, 5.5).x < 4)
  for (let t = 0; t < 30; t += 0.13) {
    const p = sampleWalkRoute(path, t)
    assert.ok(p.x >= 0 && p.x <= 4); assert.equal(p.z, 0)
  }
  assert.equal(sampleWalkRoute({ line: [[2, 3], [2, 3]], speed: 0 }, 100).moving, false)
  const ring = sampleWalkRoute({ ring: 4, speed: -1 }, 20)
  assert.ok(Math.abs(Math.hypot(ring.x, ring.z) - 4) < 0.00001)
})

test('stale peers stop walking; old clients without speed packets remain compatible', () => {
  assert.equal(peerWalkSpeed({ moving: true, at: 100, speed: 8 }, 101, 0.01, 0.1), 8)
  assert.equal(peerWalkSpeed({ moving: true, at: 100 }, 101, 0.4, 0.1), 4)
  assert.equal(peerWalkSpeed({ moving: true, at: 100, speed: 8 }, 2600, 0.4, 0.1), 0)
  assert.equal(peerWalkSpeed({ moving: false, at: 100, speed: 8 }, 101, 0.4, 0.1), 0)
})
