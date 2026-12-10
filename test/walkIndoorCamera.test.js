import { test } from 'node:test'
import assert from 'node:assert/strict'
import { walkCameraProfile, walkCameraFov, cameraBoom } from '../src/lib/walkCamera.js'

test('indoor framing widens rooms, preserves manual zoom and restores outdoor view', () => {
  const small = {rect:[-3,-4,3,4]}, large = {rect:[-20,-15,20,15]}
  const profile = walkCameraProfile(small, .42, 8.5)
  assert.equal(profile.distance,8.5); assert.equal(profile.fov,68)
  assert.ok(walkCameraProfile(large,.42,8.5).fov > 50)
  assert.equal(walkCameraProfile(small,.42,3).distance,3)
  assert.equal(walkCameraProfile(small,1.1,18).pitch,1.1)
  assert.deepEqual(walkCameraProfile(null,.42,8.5),{pitch:.42,distance:8.5,fov:50})
  assert.ok(walkCameraFov(profile,1,true)>profile.fov)
  assert.ok(walkCameraFov(profile,0,true)<=76)
})

test('wide view still retracts before a solid wall', () => {
  const world={radius:30,walls:[{rect:[-5,2,5,2.5],y0:0,y1:12}]}
  const profile=walkCameraProfile({rect:[-5,-5,5,5]},.42,8.5)
  const boom=cameraBoom(world,{x:0,y:1.15,z:0},0,profile.pitch,profile.distance)
  assert.ok(boom.distance<3)
  assert.ok(walkCameraFov(profile,boom.distance,true)>=profile.fov)
})
