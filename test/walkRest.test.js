import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWalkFoot,createWalkRest,resetWalkRest,updateWalkRest,updateWalkFoot} from '../src/lib/walkFooting.js'
import {advanceGait,characterPose} from '../src/lib/walkAnimation.js'
import {blocked,floorAt,worldOf} from '../src/lib/walk.js'

function setup(){
  const feet=[createWalkFoot(),createWalkFoot()],state=createWalkRest(),world=worldOf({radius:20}),root={x:0,y:0,z:0,yaw:0}
  updateWalkRest(state,feet,world,root,1/60)
  return {feet,state,world,root}
}
test('a stopping swing foot lands gradually while the other support foot stays fixed',()=>{
  for(const hz of [15,30,60,144]){
    const {feet,state,world,root}=setup(),anchor={...feet[0]}
    feet[1].planted=false;feet[1].z=-.12;feet[1].y=.14
    updateWalkRest(state,feet,world,root,1/hz)
    assert.equal(state.active,1);assert.ok(feet[1].y>.045)
    for(let i=0;i<hz;i++){
      updateWalkRest(state,feet,world,root,1/hz)
      assert.equal(feet[0].x,anchor.x);assert.equal(feet[0].z,anchor.z)
    }
    assert.ok(feet.every(foot=>foot.planted))
    assert.ok(Math.abs(feet[1].y-.045)<1e-8)
    assert.ok(Math.abs(feet[1].z-.055)<1e-8)
  }
})
test('stationary turns alternate lifted feet and leave the support anchor untouched',()=>{
  for(const hz of [15,30,60,144]){
    const {feet,state,world,root}=setup(),stepped=new Set()
    for(let i=0;i<hz*3;i++){
      root.yaw=Math.min(Math.PI,i/hz*2)
      const previous=feet.map(foot=>({...foot}))
      updateWalkRest(state,feet,world,root,1/hz)
      assert.ok(feet.some(foot=>foot.planted),'retain support throughout a pivot')
      if(state.active>=0)stepped.add(state.active)
      for(let j=0;j<2;j++)if(feet[j].planted&&previous[j].planted){
        assert.equal(feet[j].x,previous[j].x);assert.equal(feet[j].z,previous[j].z)
      }
    }
    assert.equal(stepped.size,2)
    assert.ok(feet.every(foot=>foot.planted))
    assert.equal(root.x,0);assert.equal(root.z,0)
    for(const foot of feet)assert.ok(Math.abs(Math.atan2(Math.sin(root.yaw-foot.yaw),Math.cos(root.yaw-foot.yaw)))<.28)
  }
})
test('reduced motion settles immediately and unsupported water never gets a planted foot',()=>{
  const {feet,state,world,root}=setup()
  root.yaw=1
  updateWalkRest(state,feet,world,root,1/60)
  assert.notEqual(state.active,-1)
  updateWalkRest(state,feet,world,root,1/60,false)
  assert.equal(state.active,-1);assert.ok(feet.every(foot=>foot.planted&&foot.yaw===1))
  const empty=[createWalkFoot(),createWalkFoot()]
  updateWalkRest(createWalkRest(),empty,worldOf({radius:20,ground:'water'}),root,1/60)
  assert.ok(empty.every(foot=>!foot.valid&&!foot.planted))
})
test('the first swing and a restart during settling do not teleport a lifted foot',()=>{
  const {feet,state,world,root}=setup(),foot=feet[1]
  foot.planted=false;foot.y=.1;foot.z=-.1
  root.yaw=.7;updateWalkRest(state,feet,world,root,1/60)
  resetWalkRest(state)
  const before={...foot},hip={x:.095,y:.43,z:0}
  updateWalkFoot(foot,world,root,hip,Math.PI,0.2,true,false,1,true,1/60)
  assert.ok(Math.hypot(foot.x-before.x,foot.y-before.y,foot.z-before.z)<.06)
  assert.equal(foot.planted,false)
})
test('starting and braking shift weight smoothly without walking after stopping',()=>{
  const gait={phase:0,speed:0,weight:0}
  advanceGait(gait,.005,.3,1/60)
  assert.ok(gait.weight>0&&gait.weight<.03)
  assert.ok(characterPose(gait).lean>0)
  for(let i=0;i<60;i++)advanceGait(gait,4/60,4,1/60)
  advanceGait(gait,0,0,1/60)
  const phase=gait.phase
  for(let i=0;i<120;i++)advanceGait(gait,0,0,1/60)
  assert.equal(gait.phase,phase);assert.equal(gait.weight,0)
  assert.ok(Math.abs(characterPose(gait).lean)<1e-6)
})

test('settling and turning on a stair keep both final soles on the authored tread',()=>{
  const stairs={rect:[-2,0,2,6],y:[0,3],along:'z',steps:15}
  const world=worldOf({radius:20,floors:[stairs]})
  for(const z of [1,2.2,4.6])for(const sign of [-1,1]){
    const state=createWalkRest(),feet=[createWalkFoot(),createWalkFoot()],root={x:0,z,y:floorAt(stairs,0,z),yaw:0}
    updateWalkRest(state,feet,world,root,1/60)
    for(let i=0;i<180;i++){
      root.yaw=sign*Math.min(Math.PI/2,i/60*2)
      updateWalkRest(state,feet,world,root,1/60)
    }
    assert.ok(feet.every(foot=>foot.valid&&foot.planted))
    for(const foot of feet){
      assert.ok(Math.abs(foot.y-floorAt(stairs,foot.x,foot.z)-.045)<1e-8)
      assert.equal(blocked(world,foot.x,foot.z,foot.y-.045,.115,.14),false)
    }
  }
})

test('a foot already at rest gets a fresh gentle takeoff and toe turn after repeated input bursts',()=>{
  const {feet,state,world,root}=setup(),foot=feet[1],hip={x:.095,y:.43,z:0}
  for(let burst=0;burst<8;burst++){
    // Simulate a completed walking cycle before returning to an aligned rest.
    updateWalkRest(state,feet,world,root,1/60,false)
    foot.wasMoving=true;foot.startAge=1
    updateWalkRest(state,feet,world,root,1/60)
    assert.equal(state.active,-1)
    const before={...foot}
    root.yaw+=.2
    updateWalkFoot(foot,world,root,hip,Math.PI,.2,true,false,1,true,1/60)
    assert.ok(Math.hypot(foot.x-before.x,foot.y-before.y,foot.z-before.z)<.03)
    assert.ok(Math.abs(foot.yaw-before.yaw)<.03,'toes turn during lift instead of snapping')
    assert.equal(foot.planted,false)
  }
})
