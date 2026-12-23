import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sampleRenderScale } from '../src/lib/walkControls.js'

test('sustained slow frames reduce resolution gradually; brief hiccups do not', () => {
  const state = {}
  assert.equal(sampleRenderScale(state, 0.2, 1), null)
  let scale = 1
  for (let i = 0; i < 120; i++) scale = sampleRenderScale(state, 0.1, scale) ?? scale
  assert.equal(scale, 0.55)
  for (let i = 0; i < 100; i++) assert.equal(sampleRenderScale(state, 0.1, scale), null)
})

test('moderately slow devices preserve the normal resolution floor',()=>{
  let scale=1
  const state={}
  for(let i=0;i<600;i++)scale=sampleRenderScale(state,1/25,scale)??scale
  assert.equal(scale,.7)
})

test('alternating stalled and very slow frames still adapt, while isolated stalls recover', () => {
  let scale = .85
  const state = {}
  for (let i = 0; i < 6; i++) {
    scale = sampleRenderScale(state, 1.2, scale) ?? scale
    scale = sampleRenderScale(state, .8, scale) ?? scale
  }
  assert.equal(scale, .55)
  const recovered = {}
  for (let i = 0; i < 10; i++) {
    assert.equal(sampleRenderScale(recovered, 2, 1), null)
    for (let frame = 0; frame < 60; frame++) assert.equal(sampleRenderScale(recovered, 1 / 60, 1), null)
  }
})

test('resolution recovers with sustained headroom and stays within its bounds', () => {
  let scale = 0.7
  const state = {}
  for (let i = 0; i < 60 * 30; i++) scale = sampleRenderScale(state, 1 / 60, scale) ?? scale
  assert.equal(scale, 1)
  assert.equal(sampleRenderScale({}, NaN, scale), null)
  assert.equal(sampleRenderScale({}, -1, scale), null)
  const stalled = {}
  assert.equal(sampleRenderScale(stalled, 2, 1), null)
  assert.equal(sampleRenderScale(stalled, 2, 1), null)
  assert.equal(sampleRenderScale(stalled, 2, 1), 0.85)
})

test('walking responds to sustained 29 FPS within two seconds', () => {
  const state = {}
  let scale = 1
  for (let i = 0; i < 60; i++) scale = sampleRenderScale(state, 1 / 29, scale) ?? scale
  assert.equal(scale, .85)
})

test('uneven pacing above 30 FPS reduces load, isolated hitches preserve detail', () => {
  for (const aerial of [false, true]) {
    const state = {}, isolated = {}
    let scale = 1
    for (let i = 0; i < 100; i++) {
      scale = sampleRenderScale(state, i % 4 === 0 ? .045 : .015, scale, aerial) ?? scale
      assert.equal(sampleRenderScale(isolated, i % 30 === 0 ? .56 : .016, 1, aerial), null)
    }
    assert.equal(scale, .85)
  }
})

test('a severe sustained slowdown steps down once then waits for more evidence', () => {
  const state = {}
  let scale = 1
  for (let i = 0; i < 20; i++) scale = sampleRenderScale(state, .05, scale) ?? scale
  assert.equal(scale, .85)
  for (let i = 0; i < 20; i++) assert.equal(sampleRenderScale(state, .05, scale), null)
})
