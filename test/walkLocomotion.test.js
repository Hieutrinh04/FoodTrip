import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advanceGait,advanceWalkHeading,characterPose} from '../src/lib/walkAnimation.js'
import {floorAt,walkSurfaceMotion,worldOf} from '../src/lib/walk.js'
import {simulateWalk} from '../src/lib/walkControls.js'

test('body turns stay bounded, take the short arc and settle at different frame rates',()=>{
  for(const hz of [15,30,60,144]){
    const state={yaw:Math.PI-.1,velocity:0}
    for(const target of [-Math.PI+.1,0,Math.PI/2,-Math.PI/2]){
      for(let i=0;i<hz;i++){
        const before=state.yaw
        advanceWalkHeading(state,target,1/hz)
        assert.ok(Math.abs(state.yaw-before)<=8/hz+1e-9)
        assert.ok(Number.isFinite(state.velocity))
      }
      assert.ok(Math.abs(Math.atan2(Math.sin(target-state.yaw),Math.cos(target-state.yaw)))<.001)
    }
    assert.equal(advanceWalkHeading(state,.7,1/hz,false),.7)
    assert.equal(state.velocity,0)
    assert.equal(advanceWalkHeading(state,-.2,1/hz,true,true),-.2)
  }
})

test('stair cadence blends without a phase reset and has the same distance timing across frame rates',()=>{
  const results=[]
  for(const hz of [15,30,60,144]){
    const gait={phase:1,weight:0}
    for(let i=0;i<hz;i++)advanceGait(gait,3/hz,3,1/hz,true,.9)
    const previous=gait.cadence,phase=gait.phase
    advanceGait(gait,0,0,1/hz,true,.6)
    assert.equal(gait.phase,phase,'a stationary landing does not move the feet')
    assert.ok(gait.cadence>previous&&gait.cadence<1/.6)
    // Restart the transition at an exact second for comparable samples.
    gait.cadence=previous
    for(let i=0;i<hz;i++)advanceGait(gait,3/hz,3,1/hz,true,.6)
    results.push(gait.phase)
  }
  assert.ok(Math.max(...results)-Math.min(...results)<1e-6)
})

test('stair body incline stays steady across treads and follows travel direction',()=>{
  const stairs={rect:[-2,0,2,6],y:[0,3],along:'z',steps:15},world=worldOf({radius:20,floors:[stairs]}),out={}
  for(let z=.25;z<5.8;z+=.035){
    const from={x:0,z,y:floorAt(stairs,0,z)},to={x:0,z:z+.03,y:floorAt(stairs,0,z+.03)}
    walkSurfaceMotion(world,from,to,out)
    assert.ok(Math.abs(out.rise-.5)<1e-8)
    assert.ok(Math.abs(out.strideLength-.8)<1e-8)
    walkSurfaceMotion(world,to,from,out);assert.ok(Math.abs(out.rise+.5)<1e-8)
    walkSurfaceMotion(world,from,{...from,x:.03},out)
    assert.equal(out.rise,0);assert.equal(out.strideLength,undefined)
  }
  const pose=characterPose({phase:0,speed:2,weight:1},null,Infinity,true,0,{facingError:.8})
  assert.ok(pose.headYaw>0&&pose.headYaw<.4)
  assert.equal(characterPose({phase:0,speed:2,weight:1},null,Infinity,false,0,{facingError:.8}).headYaw,0)
})

test('sharp steering brakes sideways drift before a narrow doorway with keys and touch',()=>{
  const world=worldOf({radius:20,walls:[[-5,0,-.45,.1],[.45,0,5,.1]]})
  for(const hz of [15,30,60,144])for(const touch of [false,true]){
    const state={pos:{x:0,y:0,z:1.5},vx:4,vz:0,accumulator:0}
    const input={keys:touch?{}:{forward:true},stick:touch?{x:0,y:-1}:null,yaw:0}
    for(let n=0;n<hz/5;n++)simulateWalk(state,input,world,1/hz)
    assert.ok(state.pos.x<.17,'old sideways momentum brakes promptly')
    // Aim into the clearance, then pass through and immediately reverse.
    input.keys={};input.stick=null;input.target={x:0,z:.7}
    for(let n=0;n<hz;n++)simulateWalk(state,input,world,1/hz)
    input.target=null;input.keys=touch?{}:{forward:true};input.stick=touch?{x:0,y:-1}:null
    for(let n=0;n<hz;n++)simulateWalk(state,input,world,1/hz)
    assert.ok(state.pos.z<-.8)
    input.keys=touch?{}:{back:true};input.stick=touch?{x:0,y:1}:null
    for(let n=0;n<hz;n++)simulateWalk(state,input,world,1/hz)
    assert.ok(state.pos.z>.5,'reversal also fits the same door')
  }
})
