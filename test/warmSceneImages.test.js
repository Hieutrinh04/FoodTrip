import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWarmSceneImages } from '../src/lib/warmSceneImages.js'

function setup(options = {}) {
  let time = 0, sequence = 0
  const jobs = new Map()
  const cache = createWarmSceneImages({ maxBytes: 128, ttl: 30, now: () => time,
    schedule: (callback, delay) => { const id = sequence++; jobs.set(id, { callback, due: time + delay }); return id },
    cancel: (id) => jobs.delete(id), ...options })
  return { cache, jobs, advance(ms) {
    time += ms
    for (const [id, job] of [...jobs]) if (job.due <= time) { jobs.delete(id); job.callback() }
  } }
}
const image = () => ({ width: 4, height: 4 }) // 64 bytes of RGBA payload

test('recent colour images share a bounded budget without one category evicting the other', () => {
  const { cache } = setup(), surface = image(), recent = image(), facade = image()
  cache.put('old', [surface], 'surface'); cache.put('street', [facade], 'facade'); cache.put('new', [recent], 'surface')
  assert.equal(cache.take('old'), null)
  assert.deepEqual(cache.stats(), { entries: 2, bytes: 128, maxBytes: 128, surfaceBytes: 64, facadeBytes: 64 })
  assert.equal(cache.take('street')[0], facade)
  assert.equal(cache.take('new')[0], recent)
  assert.equal(cache.stats().bytes, 0)
  assert.deepEqual(surface, { width: 4, height: 4 }) // Eviction never resizes shared images.
})

test('expiry releases images automatically and re-stashing refreshes the short warm window', () => {
  const { cache, advance, jobs } = setup()
  cache.put('a', [image()], 'surface'); advance(20)
  const reused = cache.take('a'); assert.ok(reused)
  cache.put('a', reused, 'surface'); advance(20); assert.equal(cache.stats().entries, 1)
  advance(11); assert.equal(cache.stats().bytes, 0); assert.equal(jobs.size, 0)
  assert.equal(cache.take('a'), null)
})

test('oversized images and disabled storage do not retain resources; clear cancels expiry work', () => {
  let enabled = true
  const { cache, jobs } = setup({ canStore: () => enabled })
  cache.put('oversized', [{ width: 100, height: 100 }], 'surface')
  assert.equal(cache.stats().entries, 0)
  cache.put('a', [image()], 'surface'); assert.equal(jobs.size, 1)
  cache.clear(); assert.equal(jobs.size, 0); assert.equal(cache.stats().bytes, 0)
  enabled = false; cache.put('hidden', [image()], 'facade')
  assert.equal(cache.stats().bytes, 0)
  const disabled = setup({ maxBytes: 0 }).cache
  disabled.put('a', [image()], 'surface'); assert.equal(disabled.stats().bytes, 0)
})
