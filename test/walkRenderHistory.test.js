import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWalkRenderHistory } from '../src/lib/walkRenderHistory.js'

test('measured scene profiles survive Canvas recreation without increasing the current cost', () => {
  let saved = null
  const storage = { getItem: () => saved, setItem: (_, value) => { saved = value } }
  const first = createWalkRenderHistory({ storage, now: () => 1000 })
  assert.equal(first.read('chua-cau/day/clear', .85), .85)
  first.record('chua-cau/day/clear', .55)
  first.record('chua-mot-cot/day/clear', .85)
  const returned = createWalkRenderHistory({ storage, now: () => 2000 })
  assert.equal(returned.read('chua-cau/day/clear', .85), .55)
  assert.equal(returned.read('chua-cau/night/rain', .85), .85)
  assert.equal(returned.read('chua-mot-cot/day/clear', .7), .7)
})

test('history is bounded, expires and ignores invalid or unavailable storage', () => {
  let time = 0, saved
  const storage = { getItem: () => saved ?? 'not json', setItem: (_, value) => { saved = value } }
  const history = createWalkRenderHistory({ storage, now: () => time })
  for (let i = 0; i < 20; i++) history.record('scene-' + i, .7)
  assert.equal(history.size(), 8); assert.ok(saved.length < 1500)
  assert.equal(history.read('scene-0', .85), .85)
  for (const value of [0, .54, 1.5, NaN, Infinity]) history.record('invalid', value)
  assert.equal(history.read('invalid', .85), .85)
  time = 600001
  assert.equal(history.read('scene-19', .85), .85)
  const blocked = createWalkRenderHistory({ storage: { getItem() { throw Error() }, setItem() { throw Error() } } })
  blocked.record('scene', .55); assert.equal(blocked.read('scene', .85), .55)
})
