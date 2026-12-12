import {test} from 'node:test'
import assert from 'node:assert/strict'
import {followWalkOrbit,followWalkPivot,followWalkFraming,followWalkFov,followWalkDistance} from '../src/lib/walkFollow.js'
import {cameraBoom} from '../src/lib/walkCamera.js'
import {viewGestures} from '../src/lib/walkControls.js'

test('manual and tour orbit turns stay bounded across frame rates and take the short angle arc',()=>{
  for(const hz of [15,30,60,144])for(const automatic of [false,true]){
    const state={}
    followWalkOrbit(state,Math.PI-.1,.42,0,true,automatic)
    followWalkOrbit(state,-Math.PI+.1,1.1,1/hz,true,automatic)
    assert.ok(state.yaw>Math.PI-.1)
    for(let n=0;n<hz*5;n++){
      const target=Math.floor(n/hz)%2?2:0
      followWalkOrbit(state,target,n<hz?.8:.42,1/hz,true,automatic)
      assert.ok(Math.abs(state.yawRate)<=(automatic?.8:3)+1e-8)
      assert.ok(Math.abs(state.pitchRate)<=1.25+1e-8)
    }
    for(let n=0;n<hz*8;n++)followWalkOrbit(state,0,.42,1/hz,true,automatic)
    assert.ok(Math.abs(Math.atan2(Math.sin(state.yaw),Math.cos(state.yaw)))<(automatic?.071:.001))
    assert.ok(Math.abs(state.pitch-.42)<.001)
  }
})

test('small tour corrections stay still, manual override starts from the visible yaw and reduced motion stops easing',()=>{
  const state={}
  followWalkOrbit(state,1,.42,0,true,true)
  for(let i=0;i<60;i++)followWalkOrbit(state,1+Math.sin(i)*.03,.42,1/60,true,true)
  assert.equal(state.yaw,1)
  const input={yaw:2.7,cameraYaw:1,pitch:.42,distance:8.5}
  const gesture=viewGestures(input,()=>{})
  gesture.down({pointerId:1,clientX:50,clientY:50,button:0})
  assert.equal(input.yaw,1)
  gesture.move({pointerId:1,clientX:60,clientY:50})
  assert.ok(Math.abs(input.yaw-.95)<1e-8)
  followWalkOrbit(state,input.yaw,.42,1/60,true,false)
  assert.ok(Math.abs(state.yaw-1)<.01)
  followWalkOrbit(state,0,.8,1/60,false)
  assert.equal(state.yaw,0);assert.equal(state.pitch,.8);assert.equal(state.yawVelocity,0)
})

test('run and zigzag camera tracking stays close without inheriting character body sway',()=>{
  for(const hz of [15,30,60,144]){
    const state={}
    followWalkPivot(state,0,1.15,0,0)
    for(let n=1;n<hz*4;n++){
      const t=n/hz,x=Math.sin(t*5)*1.2,z=t*6,speed=Math.floor(t*3)%2?8:4
      followWalkPivot(state,x,1.15,z,1/hz,true,false,speed)
      assert.ok(Math.hypot(state.x-x,state.z-z)<=.800001)
      assert.equal(state.y,1.15)
    }
    followWalkPivot(state,20,2.15,30,1/hz,true,true,8)
    assert.equal(state.x,20);assert.equal(state.z,30);assert.equal(state.vx,0)
  }
})

test('zoom, pitch and lens ease while actual wall clearance retracts immediately',()=>{
  for(const hz of [15,30,60,144]){
    const state={distance:8.5,fov:50}
    followWalkFraming(state,.42,8.5,0)
    const world={radius:30,walls:[{rect:[-5,2,5,2.5],y0:0,y1:12}]}
    for(let n=0;n<hz;n++){
      const oldDistance=state.framingDistance,oldPitch=state.cameraPitch,oldFov=state.fov
      followWalkFraming(state,.8,3,1/hz)
      followWalkFov(state,68,1/hz)
      assert.ok(Math.abs(state.framingDistance-oldDistance)<=10/hz+1e-8)
      assert.ok(Math.abs(state.cameraPitch-oldPitch)<=1/hz+1e-8)
      assert.ok(Math.abs(state.fov-oldFov)<=24/hz+1e-8)
      const boom=cameraBoom(world,{x:0,y:1.15,z:0},0,state.cameraPitch,state.framingDistance)
      assert.ok(followWalkDistance(state,boom.distance,1/hz)<=boom.distance+1e-8)
    }
    assert.ok(state.framingDistance<3.02);assert.ok(state.fov>66)
    followWalkFraming(state,.42,8.5,1/hz,false)
    assert.equal(state.framingDistance,8.5)
    assert.equal(followWalkFov(state,50,1/hz,false),50)
  }
})
