import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSessionDrafts, matchesDraft, queryDraftKey } from '../src/lib/sessionDrafts.js'

function fixture(initial) {
  let time = 1000, raw = initial, writes = 0, id = 0
  const jobs = new Map()
  const storage = { getItem: () => raw, setItem: (_, value) => { raw = value; writes++ } }
  const options = { storage, now: () => time, schedule: callback => { jobs.set(++id, callback); return id }, cancel: key => jobs.delete(key) }
  return { store: createSessionDrafts(options), reload: () => createSessionDrafts(options), advance: n => { time += n }, writes: () => writes, raw: () => raw, jobs }
}

test('drafts restore steps, generated days and sets without storing a live page', () => {
  const f = fixture()
  f.store.write('alice/planner:step', 4)
  f.store.write('alice/planner:places', new Set(['one', 'two']))
  f.store.write('alice/planner:days', [[{ id: 'one', start: '09:00' }]])
  assert.equal(f.jobs.size, 1)
  f.store.flush()
  assert.equal(f.writes(), 1)
  assert.equal(f.reload().read('alice/planner:step'), 4)
  assert.deepEqual(f.reload().read('alice/planner:places'), new Set(['one', 'two']))
  assert.deepEqual(f.reload().read('alice/planner:days'), [[{ id: 'one', start: '09:00' }]])
})

test('account scopes stay separate, completed checkout can clear only its own draft, logout clears all', () => {
  const f = fixture()
  f.store.write('alice/bus-trip:one:name', 'Alice')
  f.store.write('bob/bus-trip:one:name', 'Bob')
  f.store.write('alice/planner:step', 3)
  f.store.removePrefix('alice/bus-trip:one:')
  assert.equal(f.store.read('alice/bus-trip:one:name'), undefined)
  assert.equal(f.store.read('bob/bus-trip:one:name'), 'Bob')
  assert.equal(f.store.read('alice/planner:step'), 3)
  f.store.clear()
  assert.equal(f.reload().read('bob/bus-trip:one:name'), undefined)
  assert.equal(f.jobs.size, 0)
})

test('expired or corrupt entries restore defaults; blocked storage still retains tab memory', () => {
  const f = fixture('{broken')
  assert.equal(f.store.read('anything'), undefined)
  f.store.write('guest/planner:step', 2); f.store.flush()
  f.advance(6 * 3600000)
  assert.equal(f.store.read('guest/planner:step'), undefined)
  assert.equal(f.reload().read('guest/planner:step'), undefined)
  const blocked = createSessionDrafts({ storage: { getItem() { throw Error('blocked') }, setItem() { throw Error('blocked') } } })
  blocked.write('guest/search', 'Hoi An'); blocked.flush()
  assert.equal(blocked.read('guest/search'), 'Hoi An')
})

test('cache limits reject oversized snapshots and evict oldest entries', () => {
  const f = fixture()
  f.store.write('large', 'x'.repeat(125001))
  assert.equal(f.store.read('large'), undefined)
  for (let i = 0; i < 165; i++) f.store.write(`guest/${i}`, i)
  assert.equal(f.store.read('guest/0'), undefined)
  assert.equal(f.store.read('guest/164'), 164)
  f.store.flush()
  assert.ok(f.raw().length * 2 <= 1500000)
})

test('shape validation and canonical query keys prevent mismatched search drafts', () => {
  assert.equal(matchesDraft({ out: ['A1'], back: [] }, { out: [], back: [] }), true)
  assert.equal(matchesDraft({ out: 'A1', back: [] }, { out: [], back: [] }), false)
  assert.equal(matchesDraft(null, []), false)
  assert.equal(matchesDraft('4', 0), false)
  assert.equal(matchesDraft(Infinity, 0), false)
  assert.equal(queryDraftKey('type=bus&to=sapa&from=hanoi'), queryDraftKey('from=hanoi&to=sapa&type=flight'))
  assert.notEqual(queryDraftKey('people=2'), queryDraftKey('people=3'))
})
