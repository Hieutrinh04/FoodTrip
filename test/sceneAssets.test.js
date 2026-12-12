import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSceneAssetPool } from '../src/lib/sceneAssets.js'

test('shared scene assets release only after the final owner, with idempotent cleanup and cancellation during effect replay', () => {
  const jobs = new Map(); let sequence = 0, released = 0
  const pool = createSceneAssetPool((callback) => { const id = sequence++; jobs.set(id, callback); return id }, (id) => jobs.delete(id))
  pool.register(() => released++)
  const first = pool.retain(), second = pool.retain()
  first(); first(); assert.equal(jobs.size, 0)
  second(); assert.equal(jobs.size, 1); assert.equal(released, 0)
  const replay = pool.retain(); assert.equal(jobs.size, 0)
  replay(); assert.equal(jobs.size, 1)
  const callback = [...jobs.values()][0]; jobs.clear(); callback()
  assert.equal(released, 1); assert.deepEqual(pool.status(), { owners: 0, pending: false })
  const next = pool.retain(); next()
  ;[...jobs.values()][0]()
  assert.equal(released, 2)
})

test('a scene switch flushes unused assets before the next scene and protects overlapping owners', () => {
  const jobs = new Map(); let released = 0, sequence = 0
  const pool = createSceneAssetPool((callback) => { jobs.set(++sequence, callback); return sequence }, (id) => jobs.delete(id))
  pool.register(() => released++)
  const old = pool.retain()
  assert.equal(pool.flushUnused(), false)
  old(); assert.equal(jobs.size, 1)
  assert.equal(pool.flushUnused(), true); assert.equal(released, 1); assert.equal(jobs.size, 0)
  const next = pool.retain()
  assert.equal(pool.flushUnused(), false); assert.equal(released, 1)
  next(); pool.flushUnused(); assert.equal(released, 2)
})
