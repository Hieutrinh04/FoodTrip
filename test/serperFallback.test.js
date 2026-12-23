import { test } from 'node:test'
import assert from 'node:assert/strict'
import { serperKeys, serperFetch } from '../supabase/functions/_shared/serper.ts'

function setup(t, env) {
  const previous = globalThis.Deno
  globalThis.Deno = { env: { get: name => env[name] } }
  t.after(() => { if (previous === undefined) delete globalThis.Deno; else globalThis.Deno = previous })
  t.mock.method(console, 'warn', () => {})
}
const keys = { SERPER_API_KEY: 'fixture-main', SERPER_API_KEY_BACKUP: 'fixture-backup', SERPER_API_KEY_BACKUP_2: 'fixture-backup-2' }

test('key order preserves both backups and skips blanks and duplicate credentials', t => {
  setup(t, keys)
  assert.deepEqual(serperKeys(), Object.values(keys))
  keys.SERPER_API_KEY_BACKUP = ' fixture-main '
  t.after(() => { keys.SERPER_API_KEY_BACKUP = 'fixture-backup' })
  assert.deepEqual(serperKeys(), ['fixture-main', 'fixture-backup-2'])
})

test('expired main and exhausted first backup fall through to the second backup', async t => {
  setup(t, keys)
  const calls = [], responses = [new Response('{}', { status: 401 }), new Response('{"message":"Not enough credits"}', { status: 400 }), new Response('{"organic":[]}', { status: 200 })]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://google.serper.dev/search')
    assert.equal(options.body, '{"q":"Hoi An"}')
    calls.push(options.headers['X-API-KEY'])
    return responses[calls.length - 1]
  })
  const response = await serperFetch('search', { q: 'Hoi An' })
  assert.equal(response.status, 200)
  assert.deepEqual(calls, Object.values(keys))
})

test('rate limit can use a second backup even with no main key', async t => {
  setup(t, { SERPER_API_KEY: ' ', SERPER_API_KEY_BACKUP: 'fixture-backup', SERPER_API_KEY_BACKUP_2: 'fixture-backup-2' })
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: ++calls === 1 ? 429 : 200 }))
  assert.equal((await serperFetch('maps', {})).status, 200)
  assert.equal(calls, 2)
})

test('invalid request stops without spending backup credits', async t => {
  setup(t, keys)
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => { calls++; return new Response('{"message":"Invalid query"}', { status: 400 }) })
  assert.equal((await serperFetch('search', {})).status, 400)
  assert.equal(calls, 1)
})

test('all rejected keys return the final error, while missing keys never call the provider', async t => {
  const env = { ...keys }
  setup(t, env)
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => { calls++; return new Response('{}', { status: 403 }) })
  assert.equal((await serperFetch('search', {})).status, 403)
  assert.equal(calls, 3)
  for (const name of Object.keys(env)) delete env[name]
  await assert.rejects(serperFetch('search', {}), /no-key/)
  assert.equal(calls, 3)
})
