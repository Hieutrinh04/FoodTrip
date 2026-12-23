import test from 'node:test'
import assert from 'node:assert/strict'
import { SCENES } from '../src/data/landmarks.js'
import { aerialViews, frameLandmark } from '../src/lib/aerialViews.js'
import { aerialFrame } from '../src/lib/walkCamera.js'

test('all landmarks have a close view, a wide view and an overhead view', () => {
  for (const [id, scene] of Object.entries(SCENES)) {
    assert.ok(aerialViews[id].vi && aerialViews[id].en)
    for (const aspect of [375/812,16/9]) {
      const camera = mode => aerialFrame(scene.radius, aspect, {...frameLandmark(id,mode),view:{}},0,false)
      const detail = camera('detail')
      assert.ok(detail.distance < camera('wide').distance)
      assert.ok(Math.hypot(detail.focusX, detail.focusZ) < scene.radius)
      assert.ok(camera('top').y > detail.y)
      for (const yaw of [-19, 20]) assert.ok(Math.abs(frameLandmark(id,'detail',yaw).yaw-yaw) <= Math.PI)
    }
  }
})

test('orbit follows elapsed time, stays still with reduced motion or dragging and caps long frames', () => {
  const view = {...frameLandmark('chua-cau','wide'),view:{},cruising:true}
  const start = view.yaw
  aerialFrame(24,1,view,1,false)
  aerialFrame(24,1,view,1,true,true)
  assert.equal(view.yaw,start)
  for (let i=0;i<60;i++) aerialFrame(24,1,view,1/60,true)
  assert.ok(Math.abs(view.yaw-start-Math.PI/32)<1e-10)
  const last = view.yaw
  aerialFrame(24,1,view,60,true)
  assert.ok(view.yaw-last < .01)
})
