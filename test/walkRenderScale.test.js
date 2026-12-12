import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sampleRenderScale } from '../src/lib/walkControls.js'

test('sustained slow frames reduce resolution gradually; brief hiccups do not', () => {
  const state = {}
  assert.equal(sampleRenderScale(state, 0.2, 1), null)
  let scale = 1
  for (let i = 0; i < 120; i++) scale = sampleRenderScale(state, 0.1, scale) ?? scale
  assert.equal(scale, 0.7)
  for (let i = 0; i < 100; i++) assert.equal(sampleRenderScale(state, 0.1, scale), null)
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
