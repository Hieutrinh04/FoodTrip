import { test } from 'node:test'
import assert from 'node:assert/strict'
import { followWalkPivot, followWalkDistance, updateWalkHeight } from '../src/lib/walkFollow.js'
import { surfaceSpeed, worldOf } from '../src/lib/walk.js'
import { advanceGait, characterPose } from '../src/lib/walkAnimation.js'

test('follow spring is stable across frame rates, responds quickly sideways and softens height changes', () => {
  const samples=[]
  for(const hz of [15,30,60,144]){
    const s={};followWalkPivot(s,0,1.15,0,0)
    for(let i=0;i<hz/3;i++)followWalkPivot(s,1,1.55,1,1/hz)
    assert.ok(s.x>.99&&s.x<=1)
    assert.ok(s.y>1.45&&s.y<1.55)
    samples.push(s.x)
    followWalkPivot(s,5,8,5,120)
    assert.ok(Math.abs(s.y-8)<=.450000001)
    followWalkPivot(s,2,3,4,1/hz,true,true)
    assert.equal(s.x,2);assert.equal(s.y,3);assert.equal(s.vx,0)
  }
  assert.ok(Math.max(...samples)-Math.min(...samples)<.001)
  const calm={};followWalkPivot(calm,0,0,0,0);followWalkPivot(calm,1,2,3,.016,false)
  assert.equal(calm.y,2)
})

test('camera retracts immediately and extends smoothly without crossing its clearance', () => {
  const s={distance:8.5}
  assert.equal(followWalkDistance(s,2,.016),2)
  for(let i=0;i<60;i++){
    const previous=s.distance;followWalkDistance(s,8.5,1/60)
    assert.ok(s.distance>=previous&&s.distance<=8.5)
  }
  assert.ok(s.distance>8.49)
  assert.equal(followWalkDistance(s,4,.016,false),4)
})

test('feet remain on connected stairs in both directions; actual ledges fall with bounded gravity', () => {
  const s={y:0,velocity:0,falling:false}
  for(let y=.1;y<=3;y+=.1)assert.equal(updateWalkHeight(s,y,1/60),y)
  for(let y=2.9;y>=0;y-=.1){assert.equal(updateWalkHeight(s,y,1/60),y);assert.equal(s.falling,false)}
  const heights=[]
  for(const hz of [20,60,120]){
    const fall={y:3,velocity:0,falling:false}
    for(let i=0;i<hz/5;i++)updateWalkHeight(fall,0,1/hz)
    heights.push(fall.y);assert.equal(fall.falling,true)
    for(let i=0;i<hz;i++)updateWalkHeight(fall,0,1/hz)
    assert.equal(fall.y,0);assert.equal(fall.falling,false)
  }
  assert.ok(Math.max(...heights)-Math.min(...heights)<1e-8)
  assert.equal(updateWalkHeight({y:3},0,.016,false),0)
})

test('stairs moderate running without slowing flat decks or sideways movement', () => {
  const w=worldOf({radius:30,floors:[{rect:[-2,0,2,10],y:[0,5]}]})
  assert.equal(surfaceSpeed(w,{x:0,y:0,z:-1},{x:0,z:1},8),8)
  assert.equal(surfaceSpeed(w,{x:0,y:2.5,z:5},{x:1,z:0},8),8)
  assert.ok(surfaceSpeed(w,{x:0,y:2.5,z:5},{x:0,z:1},8)<=4.8)
  assert.ok(surfaceSpeed(w,{x:0,y:2.5,z:5},{x:0,z:-1},8)<=4.4)
})

test('run blend eases into and out of sprint; downhill knees soften and air does not step', () => {
  const gait={phase:0,weight:1,run:0,speed:4}
  advanceGait(gait,.1,8,1/60)
  assert.ok(gait.run>0&&gait.run<.25)
  for(let i=0;i<60;i++)advanceGait(gait,.1,8,1/60)
  assert.ok(gait.run>.99)
  advanceGait(gait,.02,4,1/60);assert.ok(gait.run>.7)
  const flat=characterPose({phase:0,speed:3,weight:1}), down=characterPose({phase:0,speed:3,weight:1},null,Infinity,true,0,{rise:-.5})
  assert.ok(down.leftKnee>flat.leftKnee)
  const air=characterPose(gait,null,Infinity,true,0,{airborne:true})
  assert.equal(air.leftLeg,0);assert.equal(air.rightFoot,0)
})
