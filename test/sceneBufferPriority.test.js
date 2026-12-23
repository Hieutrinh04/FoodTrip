import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sceneBufferPriority } from '../src/lib/sceneBufferPriority.js'
import { createWarmSceneBuffers } from '../src/lib/warmSceneBuffers.js'

const payload = bytes => ({ attributes: { position: { array: new Uint8Array(bytes), itemSize: 3 } }, index: null })

test('arrival-area architecture outranks distant scenery, accounting for bounds spanning the spawn', () => {
  const origin = { x: -9, y: 0, z: 9 }
  const near = { center: { x: -13, z: 12 }, radius: 4 }
  const far = { center: { x: 30, z: 90 }, radius: 10 }
  assert.ok(sceneBufferPriority(near, origin) > sceneBufferPriority(near, origin, true))
  assert.ok(sceneBufferPriority(near, origin, true) > sceneBufferPriority(far, origin))
  assert.equal(sceneBufferPriority({ center: { x: 40, z: 9 }, radius: 50 }, origin), sceneBufferPriority(near, origin))
  assert.equal(sceneBufferPriority(near, null), 0)
})

test('far batches cannot flood out arrival payloads, while equal-priority scenes rotate and expire within the byte cap', () => {
  let time = 0
  const cache = createWarmSceneBuffers({ maxBytes: 100, ttl: 45000, now: () => time, schedule: () => 1, cancel: () => {} })
  cache.put('bridge', payload(60), 'geometry', 310)
  cache.put('street', payload(32), 'geometry', 300)
  for (let i = 0; i < 100; i++) cache.put('far-' + i, payload(32), 'geometry', 100)
  assert.equal(cache.stats().bytes, 92)
  assert.equal(cache.stats().entries, 2)
  assert.equal(cache.take('far-99'), null)
  cache.put('another-scene', payload(32), 'geometry', 310)
  assert.equal(cache.take('street'), null)
  cache.put('recent-scene', payload(60), 'geometry', 310)
  assert.equal(cache.take('bridge'), null)
  assert.equal(cache.stats().bytes, 92)
  time = 45001
  assert.equal(cache.take('recent-scene'), null)
  assert.equal(cache.stats().bytes, 0)
  cache.clear()
})

test('unranked payloads preserve FIFO behavior and invalid priorities cannot lock cache entries', () => {
  const cache = createWarmSceneBuffers({ maxBytes: 100 })
  cache.put('old', payload(60), 'geometry', Infinity)
  cache.put('new', payload(60), 'geometry')
  assert.equal(cache.take('old'), null)
  assert.ok(cache.take('new'))
  cache.clear()
})
