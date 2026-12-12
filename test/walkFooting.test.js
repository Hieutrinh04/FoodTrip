import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { blocked, floorAt, step, worldOf } from '../src/lib/walk.js'
import { SCENES } from '../src/data/landmarks.js'
import { createWalkFoot, footSupport, solveWalkLeg, updateWalkFoot } from '../src/lib/walkFooting.js'

test('stair contact heights match visible treads and soles fit one tread in both directions',()=>{
  for(const scene of Object.values(SCENES))for(const floor of scene.floors??[])if(floor.steps){
    const axis=floor.along==='x'?0:1, span=floor.rect[axis+2]-floor.rect[axis]
    for(let i=0;i<floor.steps;i++){
      const p=[(floor.rect[0]+floor.rect[2])/2,(floor.rect[1]+floor.rect[3])/2]
      p[axis]=floor.rect[axis]+span*(i+.5)/floor.steps
      const y=floorAt(floor,...p), rise=Math.abs(floor.y[1]-floor.y[0])/floor.steps
      assert.ok(Math.abs((y-Math.min(...floor.y))/rise-Math.round((y-Math.min(...floor.y))/rise))<1e-6)
      const output=createWalkFoot(), world=worldOf({radius:100,floors:[floor]})
      assert.equal(footSupport(world,p[0],p[1],y,axis===0?Math.PI/2:0,output),true)
      const half=.115, a=[output.x,output.z],b=[output.x,output.z]
      a[axis]-=half;b[axis]+=half
      assert.ok(Math.abs(floorAt(floor,...a)-output.ground)<1e-6)
      assert.ok(Math.abs(floorAt(floor,...b)-output.ground)<1e-6)
    }
  }
})

test('stance anchor stays fixed in world space while the body moves, then releases before stretching',()=>{
  const world=worldOf({radius:30}),foot=createWalkFoot(),root={x:0,y:0,z:0,yaw:0},hip={x:-.095,y:.42,z:0}
  updateWalkFoot(foot,world,root,hip,.2,1,true,false,-1)
  assert.equal(foot.planted,true)
  const anchor={x:foot.x,y:foot.y,z:foot.z}
  for(let i=1;i<=4;i++){
    root.z=i*.025;hip.z=root.z
    updateWalkFoot(foot,world,root,hip,.2+i*.1,1,true,false,-1)
    assert.equal(foot.planted,true);assert.equal(foot.x,anchor.x);assert.equal(foot.z,anchor.z);assert.equal(foot.y,anchor.y)
  }
  root.z=.6;hip.z=.6
  updateWalkFoot(foot,world,root,hip,1,1,true,false,-1)
  assert.equal(foot.planted,false)
  assert.ok(foot.y>.045)
  updateWalkFoot(foot,world,root,hip,1,1,true,true,-1)
  assert.equal(foot.valid,false)
})

test('two-bone solve reaches the requested point with the real rig offsets and leaves the sole level',()=>{
  for(const side of [-1,1])for(const z of [-.12,0,.16]){
    const body=new THREE.Group();body.position.y=-.05;body.rotation.set(.06,.15,-.04)
    const leg=new THREE.Group(),knee=new THREE.Group(),foot=new THREE.Group()
    leg.position.set(side*.095,.5,0);knee.position.y=-.22;foot.position.set(0,-.235,.055)
    body.add(leg);leg.add(knee);knee.add(foot);body.updateWorldMatrix(true,true)
    const target=new THREE.Vector3(side*.095,.045,z),local=body.worldToLocal(target.clone()),solution={}
    solveWalkLeg(local.x-side*.095,local.y-.5,local.z,solution)
    assert.ok(solution.error<1e-6)
    leg.rotation.set(solution.hip,0,solution.roll,'ZXY');knee.rotation.x=solution.knee
    knee.updateWorldMatrix(true,false)
    foot.quaternion.copy(knee.getWorldQuaternion(new THREE.Quaternion())).invert()
    foot.updateWorldMatrix(true,false)
    assert.ok(foot.getWorldPosition(new THREE.Vector3()).distanceTo(target)<1e-6)
    const up=new THREE.Vector3(0,1,0).applyQuaternion(foot.getWorldQuaternion(new THREE.Quaternion()))
    assert.ok(up.distanceTo(new THREE.Vector3(0,1,0))<1e-6)
  }
})

test('no invented contact over water or inside an obstacle, and upper floors stay separate',()=>{
  const foot=createWalkFoot()
  assert.equal(footSupport(worldOf({radius:20,ground:'water'}),0,0,0,0,foot),false)
  assert.equal(footSupport(worldOf({radius:20,walls:[[-1,-1,1,1]]}),0,0,0,0,foot),false)
  const under=worldOf({radius:20,floors:[{rect:[-3,-3,3,3],y:4,hollow:true}]})
  assert.equal(footSupport(under,0,0,0,0,foot),true);assert.equal(foot.ground,0)
  assert.equal(footSupport(under,0,0,4,0,foot),true);assert.equal(foot.ground,4)
})

test('long moves cannot cross thin walls or tight doorways and low ceilings block heads',()=>{
  const wall=worldOf({radius:30,walls:[[1,-8,1.005,8]]})
  for(const distance of [.5,2,10,1000]){
    const p=step(wall,{x:0,y:0,z:0},{x:1,z:.1},distance)
    assert.ok(p.x<=.65);assert.equal(blocked(wall,p.x,p.z,p.y),false)
  }
  for(const gap of [.6,1]){
    const door=worldOf({radius:20,walls:[[-5,1,-gap/2,1.01],[gap/2,1,5,1.01]]})
    const p=step(door,{x:0,y:0,z:0},{x:0,z:1},3)
    if(gap<.7)assert.ok(p.z<=.65);else assert.ok(p.z>2.9)
  }
  const ceiling=worldOf({radius:20,floors:[{rect:[-2,-2,2,2],y:1.1,hollow:true}]})
  assert.equal(blocked(ceiling,0,0,0),true)
})
