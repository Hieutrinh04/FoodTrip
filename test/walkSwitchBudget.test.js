import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {walkWarmBudget} from '../src/lib/walkWarmBudget.js'
import {createWalkMaterialRetirement} from '../src/lib/walkMaterialRetirement.js'
import {createWarmSceneBuffers} from '../src/lib/warmSceneBuffers.js'

test('weak-device warm payloads are capped at 6 MiB combined without treating missing hints as weak',()=>{
  for(const device of [{deviceMemory:2},{hardwareConcurrency:4}]){
    const b=walkWarmBudget(device);assert.equal(b.images+b.buffers,6*1024*1024)
  }
  const normal=walkWarmBudget({});assert.equal(normal.images+normal.buffers,8*1024*1024)
})
test('retired materials release image references in both dictionaries while retaining program ownership',()=>{
  const texture=new THREE.Texture({width:1024,height:1024}),m=new THREE.MeshStandardMaterial({map:texture})
  const originalUniforms={map:{value:texture},opacity:{value:.8}},programs=new Map([['shader',{}]])
  const state={uniforms:originalUniforms,programs}
  const renderer={properties:{has:target=>target===m,get:()=>state}}
  let disposed=0;m.addEventListener('dispose',()=>disposed++)
  const pool=createWalkMaterialRetirement();pool.retire([m])
  assert.equal(m.map,texture,'effect replay can still reuse textures until an actual switch')
  pool.detachPayloads(renderer)
  assert.equal(m.map,null);assert.equal(state.uniforms.map.value,null)
  assert.equal(originalUniforms.map.value,texture,'external/shared uniform dictionaries are not mutated')
  assert.equal(state.uniforms.opacity.value,.8);assert.equal(state.programs,programs);assert.equal(disposed,0)
  pool.flush();assert.equal(disposed,1);texture.dispose()
})
test('effect replay disposes program ownership without stripping reusable source maps',()=>{
  const texture=new THREE.Texture(),material=new THREE.MeshStandardMaterial({map:texture})
  const pool=createWalkMaterialRetirement();pool.retire([material]);pool.close();pool.open()
  assert.equal(material.map,texture)
  texture.dispose();material.dispose()
})
test('stashing many buffers shares one expiry timer and category totals survive replacement and expiry',()=>{
  let schedules=0,time=0,job
  const cache=createWarmSceneBuffers({maxBytes:100000,ttl:1000,now:()=>time,schedule:fn=>(schedules++,job=fn,1),cancel:()=>{job=null}})
  const buffers={attributes:{position:{array:new Float32Array(12),itemSize:3}},index:null}
  for(let i=0;i<100;i++)cache.put('batch'+i,buffers,'geometry')
  assert.equal(schedules,1);assert.equal(cache.stats().bytes,4800)
  cache.take('batch0');assert.equal(cache.stats().bytes,4752)
  cache.put('batch1',buffers,'geometry');assert.equal(cache.stats().bytes,4752)
  time=1001;job();assert.equal(cache.stats().bytes,0);cache.clear()
})
