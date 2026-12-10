import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ACTIVITY_TIMING, activityCooldown, advanceGait, blinkScale, characterPose, gestureKind, peerWalkSpeed, reactionActivity, sampleWalkRoute, turnTowards } from '../src/lib/walkAnimation.js'

test('walking alternates feet, lifts the swing foot and grounds the stance sole', () => {
  let lifted=false
  for(let phase=0;phase<Math.PI*2;phase+=.03){
    const pose=characterPose({phase,speed:3,weight:1})
    const height=left=>{
      const hip=pose[left?'leftLeg':'rightLeg'], knee=pose[left?'leftKnee':'rightKnee'], foot=pose[left?'leftFoot':'rightFoot']
      const angle=hip+knee+foot
      return pose.bob+.5-.22*Math.cos(hip)-.235*Math.cos(hip+knee)-.055*Math.sin(hip+knee)-Math.hypot(.045*Math.cos(angle),.115*Math.sin(angle))
    }
    const left=height(true), right=height(false)
    assert.ok(Math.min(left,right)>-.000001)
    assert.ok(Math.min(left,right)<.000001)
    if(Math.max(left,right)>.06)lifted=true
    assert.ok(Math.abs(pose.leftFoot)<1.8 && Math.abs(pose.rightFoot)<1.8)
  }
  assert.equal(lifted,true)
})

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
      for (const [key, value] of Object.entries(pose)) if (key !== 'active') assert.ok(Number.isFinite(value) && Math.abs(value) < Math.PI, `${kind}: ${key}`)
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

test('walk/run transition is continuous at the former speed threshold', () => {
  const before = characterPose({ phase: 1, speed: 4.999, weight: 1 })
  const after = characterPose({ phase: 1, speed: 5.001, weight: 1 })
  for (const key of ['leftLeg', 'rightLeg', 'lean', 'bob', 'leftElbow']) assert.ok(Math.abs(before[key] - after[key]) < 0.002, key)
  assert.ok(characterPose({ phase: 1, speed: 7, weight: 1 }).lean > after.lean)
})

test('turning and climbing affect the body without altering motion when standing or reduced', () => {
  const gait = { phase: -1, speed: 4, weight: 1 }
  const level = characterPose(gait), uphill = characterPose(gait, null, Infinity, true, 0, { rise: 0.5, turn: 3 })
  assert.ok(uphill.leftKnee > level.leftKnee); assert.ok(uphill.lean > level.lean)
  assert.ok(uphill.roll < 0)
  assert.equal(Math.abs(characterPose({ ...gait, weight: 0 }, null, Infinity, true, 0, { turn: 4 }).roll), 0)
  const reduced = characterPose(gait, null, Infinity, false, 12, { rise: 1, turn: 4 })
  for (const key of ['bob', 'roll', 'twist', 'headYaw', 'lean']) assert.equal(Math.abs(reduced[key]), 0, key)
  assert.equal(reduced.blink, 1)
})

test('reactions have distinct gestures, and idle blinks remain bounded and repeatable', () => {
  assert.equal(reactionActivity('👏'), 'clap'); assert.equal(reactionActivity('🤩'), 'cheer'); assert.equal(reactionActivity('❤️'), 'wave')
  const gait = { phase: 0, speed: 0, weight: 0 }
  const clap = characterPose(gait, 'clap', 0.8), cheer = characterPose(gait, 'cheer', 0.8)
  assert.ok(clap.leftWrist < 0 && clap.rightWrist > 0)
  assert.ok(cheer.leftArm < clap.leftArm)
  assert.ok(characterPose(gait, 'lantern', 0.6).crouch > 0)
  assert.ok(blinkScale(0.08) < 0.1); assert.equal(blinkScale(0.4), 1)
  assert.ok(Math.abs(blinkScale(0.08) - blinkScale(4.78)) < 1e-10)
  assert.equal(blinkScale(0.08, false), 1)
  for (const kind of Object.keys(ACTIVITY_TIMING)) {
    const start = characterPose(gait, kind, 0), end = characterPose(gait, kind, ACTIVITY_TIMING[kind].gesture - 1e-6)
    assert.equal(start.propScale, 0); assert.ok(end.propScale < 1e-8)
    assert.ok(Math.abs(end.leftArm) < 1e-6 && Math.abs(end.rightArm) < 1e-6, kind)
  }
})

test('moving cancels an engaged gesture permanently; initial braking and newer gestures still work', () => {
  const state = {}, first = { id: 'first', kind: 'incense', born: 10 }, next = { id: 'next', kind: 'clap', born: 20 }
  assert.equal(gestureKind(state, first, 0.01, 2), null)
  assert.equal(gestureKind(state, first, 0.1, 0), 'incense')
  assert.equal(gestureKind(state, first, 0.2, 1), null)
  assert.equal(gestureKind(state, first, 0.3, 0), null)
  assert.equal(gestureKind(state, next, 0.1, 0), 'clap')
  assert.equal(gestureKind(state, next, 2.1, 0), null)
  assert.equal(gestureKind(state, first, 0.4, 0), null)
  assert.equal(gestureKind(state, null, 0, 0), null)
})
