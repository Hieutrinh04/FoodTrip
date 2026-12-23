import { DRUM_HITS, drumImpact } from '../src/lib/walkAnimation.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { SCENES } from '../src/data/landmarks.js'
import { pickActivity } from '../src/lib/walkCamera.js'
import { resetWalkInput, simulateWalk } from '../src/lib/walkControls.js'
import { spawnOf, worldOf } from '../src/lib/walk.js'
import { createTravel } from '../src/lib/walkTour.js'

test('each marker and prop can be picked at its actual elevation', () => {
  for (const scene of Object.values(SCENES)) {
    for (const spot of scene.spots) {
      const [x,z] = spot.at
      const y = (spot.y ?? 0) + 2
      assert.equal(pickActivity({x,y,z},{x:0,y:-1,z:0},scene),spot)
    }
  }
})

test('hit the nearest visible prop or luminous ring and ignore walls and empty ground', () => {
  const front = { kind:'drum', at:[0,3] }
  const scene = { spots:[{ kind:'photo',at:[0,0] },front], walls:[] }
  const origin = {x:0,y:1,z:7}, ray = {x:0,y:0,z:-1}
  assert.equal(pickActivity(origin,ray,scene),front)
  assert.equal(pickActivity({x:1,y:2,z:3},{x:0,y:-1,z:0},scene),front)
  assert.equal(pickActivity({x:2,y:2,z:3},{x:0,y:-1,z:0},scene),null)
  scene.walls.push([-1,4,1,5,0,2])
  assert.equal(pickActivity(origin,ray,scene),null)
})

test('manual actions and losing focus disarm a pending interaction', () => {
  const scene = SCENES['chua-mot-cot']
  for (const override of [{keys:{forward:true}},{stick:{x:1,y:0}},{target:{x:2,z:3}},null]) {
    const travel = createTravel(['incense'])
    const input = {keys:{}, yaw:0, travel, directAction:{travel}, ...override}
    if (override) simulateWalk({pos:spawnOf(scene),vx:0,vz:0}, input, worldOf(scene), .02)
    else resetWalkInput(input)
    assert.equal(input.directAction,null)
    assert.equal(travel.status,'paused')
  }
})

test('drum rests between strikes and vibrates on each audio cue', () => {
  for (const hit of DRUM_HITS) {
    assert.equal(drumImpact(hit-.01),0)
    assert.equal(drumImpact(hit),1)
    assert.equal(drumImpact(hit+.3),0)
  }
})
