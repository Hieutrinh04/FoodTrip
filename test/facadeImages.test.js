import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFacadeImages } from '../src/lib/facadeImages.js'
import { createWarmSceneImages } from '../src/lib/warmSceneImages.js'
import { paintSink } from '../src/lib/paintSink.js'

test('day return reuses colour without allocating glow; night adds only its missing channel', () => {
  let allocations = 0
  const canvas = () => { allocations++; return { getContext: paintSink } }
  const args = ['#e9be4f', '#3f6f5c', 2, 3, 'wood']
  const day = createFacadeImages(args, null, canvas), colour = day.colour()
  assert.equal(allocations, 1)
  assert.deepEqual(day.snapshot(), [colour])
  const cache = createWarmSceneImages({ maxBytes: 4 * 1024 * 1024 })
  cache.put('street', day.snapshot(), 'facade')
  assert.equal(cache.stats().facadeBytes, 128 * 192 * 4)
  const returned = createFacadeImages(args, cache.take('street'), canvas)
  assert.equal(returned.colour(), colour)
  assert.equal(allocations, 1)
  const glow = returned.glow()
  assert.equal(allocations, 2)
  assert.equal(returned.glow(), glow)
  assert.deepEqual(returned.snapshot(), [colour, glow])
  const night = createFacadeImages(args, returned.snapshot(), canvas)
  assert.equal(night.colour(), colour)
  assert.equal(night.glow(), glow)
  assert.equal(allocations, 2)
  cache.clear()
})
