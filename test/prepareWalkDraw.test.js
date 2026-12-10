import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector4 } from 'three'
import { prepareWalkDraw } from '../src/lib/prepareWalkDraw.js'
import { sampleWalkFrame } from '../src/lib/walkFrameTiming.js'

test('preparation clips rendering to one physical pixel and restores renderer state even after an error', () => {
  for (const fail of [false, true]) {
    const viewport = new Vector4(2, 3, 375, 828), scissor = new Vector4(4, 5, 300, 700)
    let clipped = false, reset = 0, draws = 0
    const sizes = []
    const scene = {}, camera = {}
    const renderer = { domElement:{dataset:{}}, getPixelRatio:()=>0.85,
      getSize:(target)=>target.set(375,828), setSize:(w,h,style)=>{sizes.push([w,h,style]);viewport.set(0,0,w,h)},
      getViewport:(target)=>target.copy(viewport), getScissor:(target)=>target.copy(scissor), getScissorTest:()=>clipped,
      setViewport:(...args)=> args[0]?.isVector4 ? viewport.copy(args[0]) : viewport.set(...args),
      setScissor:(...args)=> args[0]?.isVector4 ? scissor.copy(args[0]) : scissor.set(...args),
      setScissorTest:(value)=>{clipped=value}, info:{reset:()=>reset++},
      render:(s,c)=>{
        draws++; assert.equal(s,scene); assert.equal(c,camera)
        assert.equal(clipped,true); assert.deepEqual(viewport.toArray(),[0,0,2,2])
        assert.deepEqual(scissor.toArray(),[0,0,2,2]); assert.equal(renderer.domElement.dataset.preparingDraw,'true')
        if(fail) throw new Error('context lost')
      } }
    if (fail) assert.throws(()=>prepareWalkDraw(renderer,scene,camera), /context lost/)
    else prepareWalkDraw(renderer,scene,camera)
    assert.equal(draws,1); assert.equal(reset,1); assert.equal(clipped,false)
    assert.deepEqual(viewport.toArray(),[2,3,375,828]); assert.deepEqual(scissor.toArray(),[4,5,300,700])
    assert.equal(renderer.domElement.dataset.preparingDraw,undefined)
    assert.deepEqual(sizes,[[2,2,false],[375,828,false]])
  }
})

test('quality samples each submitted frame once and excludes startup/resume time', () => {
  const state = {}
  assert.equal(sampleWalkFrame(state, null), null)
  assert.equal(sampleWalkFrame(state, {serial:1, delta:0}), null)
  assert.equal(sampleWalkFrame(state, {serial:2, delta:0.08}), 0.08)
  assert.equal(sampleWalkFrame(state, {serial:2, delta:0.08}), null)
  assert.equal(sampleWalkFrame(state, {serial:3, delta:0}), null)
  assert.equal(sampleWalkFrame(state, {serial:4, delta:0.016}), 0.016)
})
