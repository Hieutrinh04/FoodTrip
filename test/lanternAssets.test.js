import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {createLanternAssets} from '../src/lib/lanternAssets.js'

test('hundreds of identical lanterns share source assets without losing day/night colour or glow',()=>{
  const cache=createLanternAssets(),first=cache.geometry(.2,false),body=cache.body('#e4442b',.6),gold=cache.gold('#e4ba51')
  for(let i=0;i<300;i++) {
    assert.equal(cache.geometry(.2,false),first)
    assert.equal(cache.body('#e4442b',.6),body)
    assert.equal(cache.gold('#e4ba51'),gold)
  }
  assert.deepEqual(cache.stats(),{geometries:3,materials:2})
  const night=cache.body('#e4442b',1.8),blue=cache.body('#2f6fb8',.6)
  assert.notEqual(night,body);assert.notEqual(blue,body)
  assert.equal(night.emissiveIntensity,1.8);assert.equal(body.roughness,.6)
  assert.equal(body.color.getHex(),new THREE.Color('#e4442b').getHex())
  assert.equal(night.emissive.getHex(),body.emissive.getHex())
  cache.clear()
})
test('shared lantern buffers exactly preserve old full/smooth geometry, normals, UVs and indices',()=>{
  const cache=createLanternAssets(),size=.2
  for(const detail of [false,true]) {
    const actual=cache.geometry(size,detail),expected={
      body:new THREE.SphereGeometry(size,detail?14:8,detail?12:6),
      cap:new THREE.CylinderGeometry(size*.45,size*.45,size*.18,10),
      tassel:new THREE.CylinderGeometry(size*.08,size*.02,size*.6,6),
    }
    for(const name of Object.keys(expected)) {
      for(const attr of ['position','normal','uv'])assert.deepEqual(actual[name].attributes[attr].array,expected[name].attributes[attr].array)
      assert.deepEqual(actual[name].index.array,expected[name].index.array)
      expected[name].dispose()
    }
  }
  cache.clear()
})
test('world cleanup releases the pool and leaves retired shader owners for the retirement queue',()=>{
  const cache=createLanternAssets(),geometry=cache.geometry(.2,false),body=cache.body('red',.6),retired=cache.gold('gold')
  let meshes=0,materials=0
  for(const shape of Object.values(geometry))shape.addEventListener('dispose',()=>meshes++)
  body.addEventListener('dispose',()=>materials++);retired.addEventListener('dispose',()=>materials++)
  retired.userData.retiredForScene=true
  cache.clear();assert.equal(meshes,3);assert.equal(materials,1)
  assert.deepEqual(cache.stats(),{geometries:0,materials:0})
  assert.notEqual(cache.geometry(.2,false),geometry)
  retired.dispose();cache.clear()
})
