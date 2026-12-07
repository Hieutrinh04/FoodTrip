import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PASSPORT_KEY, addStamp, countPresence, readStamps } from '../src/lib/explorePassport.js'

function memory() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }
}
const ALL = ['a', 'b', 'c']

test('stamps are added once each, and the last one completes the passport', () => {
  const s = memory()
  assert.deepEqual(readStamps(s), [])
  assert.deepEqual(addStamp('a', ALL, s), { stamps: ['a'], isNew: true, complete: false })
  assert.equal(addStamp('a', ALL, s).isNew, false, 'no second stamp for the same place')
  assert.equal(addStamp('zzz', ALL, s).isNew, false, 'an unknown landmark is ignored')
  addStamp('b', ALL, s)
  assert.deepEqual(addStamp('c', ALL, s), { stamps: ['a', 'b', 'c'], isNew: true, complete: true })
  assert.equal(addStamp('c', ALL, s).complete, false, 'completing again does not celebrate twice')
})

test('a broken or blocked store reads as empty and never throws', () => {
  const s = memory()
  s.setItem(PASSPORT_KEY, '{not json')
  assert.deepEqual(readStamps(s), [])
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.deepEqual(readStamps(blocked), [])
  assert.equal(addStamp('a', ALL, blocked).isNew, true)
})

test('presence counts each visitor once, and where they are looking', () => {
  const state = { k1: [{ landmark: 'chua-cau' }], k2: [{ landmark: 'chua-cau' }], k3: [{}], k4: [] }
  assert.deepEqual(countPresence(state), { total: 3, byLandmark: { 'chua-cau': 2 } })
  assert.deepEqual(countPresence(undefined), { total: 0, byLandmark: {} })
})

test('a visitor shows the last word of their chosen name, never an email, else a numbered traveller', async () => {
  const { explorerIdentity, explorerList } = await import('../src/lib/explorePassport.js')
  assert.equal(explorerIdentity('Trịnh Minh Hiếu', 0.2).name, 'Hiếu')
  const anon = explorerIdentity('', 0.5)
  assert.equal(anon.name, null)
  assert.match(anon.fallback.vi, /^Lữ khách \d\d$/)
  assert.match(anon.color, /^#[0-9a-f]{6}$/)
  assert.deepEqual(explorerList({ b: [{ landmark: 'x', name: 'B' }], a: [{ landmark: null }], c: [] }).map((p) => p.key), ['a', 'b', 'c'])
})
