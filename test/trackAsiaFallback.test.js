import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../src/lib/trackAsia.js', import.meta.url), 'utf8')
const keys = { VITE_TRACK_ASIA_API_KEY: 'fixture-main', VITE_TRACK_ASIA_API_KEY_BACKUP: 'fixture-backup', VITE_TRACK_ASIA_API_KEY_BACKUP_2: 'fixture-backup-2' }
let serial = 0
async function client(env = keys) {
  const code = source.replace(/import\.meta\.env\?\.(VITE_[A-Z0-9_]+)/g, (_, name) => JSON.stringify(env[name] ?? ''))
  return import(`data:text/javascript;base64,${Buffer.from(code + `\n// isolated test ${serial++}`).toString('base64')}`)
}
const places = () => Response.json({ status: 'OK', results: [{ place_id: 'fixture-place', name: 'Hoi An', geometry: { location: { lat: 15.88, lng: 108.33 } } }] })

test('style rejection advances through both backups and all map requests use the selected key', async t => {
  const calls = []
  t.mock.method(console, 'warn', () => {})
  t.mock.method(globalThis, 'fetch', async url => {
    const u = new URL(url), key = u.searchParams.get('key')
    calls.push({ path: u.pathname, key })
    if (key !== 'fixture-backup-2') return new Response('', { status: key === 'fixture-main' ? 403 : 429 })
    if (u.pathname.endsWith('streets.json')) return Response.json({ sources: { basemap: { type: 'vector', url: 'https://unused.test/tiles' } }, layers: [] })
    return new Response(new Uint8Array([1, 2, 3]))
  })
  const api = await client(), style = await api.loadMapStyle()
  assert.deepEqual(calls.map(c => c.key), ['fixture-main', 'fixture-backup', 'fixture-backup-2', 'fixture-backup-2'])
  assert.equal(new URL(style.sources.basemap.tiles[0]).searchParams.get('key'), 'fixture-backup-2')
  assert.equal(new URL(api.mapStyleUrl()).searchParams.get('key'), 'fixture-backup-2')
  const glyph = api.mapRequestTransform('https://maps.track-asia.com/fonts/font/0-255.pbf?key=fixture-main').url
  assert.equal(new URL(glyph).searchParams.get('key'), 'fixture-backup-2')
  assert.equal(api.mapRequestTransform('https://example.test/file?key=unrelated').url, 'https://example.test/file?key=unrelated')
})

test('tile quota rejection also reaches the second backup even when style succeeds', async t => {
  t.mock.method(console, 'warn', () => {})
  const tileKeys = []
  t.mock.method(globalThis, 'fetch', async url => {
    const u = new URL(url)
    if (u.pathname.endsWith('streets.json')) return Response.json({ sources: { basemap: { type: 'vector' } }, layers: [] })
    const key = u.searchParams.get('key'); tileKeys.push(key)
    return new Response('', { status: key === 'fixture-backup-2' ? 200 : 402 })
  })
  const api = await client(), style = await api.loadMapStyle()
  assert.deepEqual(tileKeys, Object.values(keys))
  assert.equal(new URL(style.sources.basemap.tiles[0]).searchParams.get('key'), 'fixture-backup-2')
})

test('parallel geocoding failures do not skip the last backup or revert to rejected keys', async t => {
  t.mock.method(console, 'warn', () => {})
  const used = []
  t.mock.method(globalThis, 'fetch', async url => {
    const key = new URL(url).searchParams.get('key'); used.push(key)
    return key === 'fixture-backup-2' ? places() : new Response('', { status: 401 })
  })
  const api = await client(), results = await Promise.all([api.searchPlaces('Hoi An'), api.searchPlaces('Da Nang')])
  assert.ok(results.every(list => list[0].id === 'fixture-place'))
  assert.deepEqual([...new Set(used)], Object.values(keys))
  used.length = 0
  await api.searchPlaces('Hue')
  assert.deepEqual(used, ['fixture-backup-2'])
})

test('last backup works by itself; duplicate and whitespace keys are not retried', async t => {
  const used = []
  t.mock.method(console, 'warn', () => {})
  t.mock.method(globalThis, 'fetch', async url => {
    const key = new URL(url).searchParams.get('key'); used.push(key)
    return key === 'fixture-backup-2' ? places() : new Response('', { status: 403 })
  })
  const solo = await client({ VITE_TRACK_ASIA_API_KEY_BACKUP_2: ' fixture-backup-2 ' })
  assert.equal(solo.hasMapsKey, true)
  await solo.searchPlaces('Hoi An')
  assert.deepEqual(used, ['fixture-backup-2'])
  used.length = 0
  const duplicate = await client({ ...keys, VITE_TRACK_ASIA_API_KEY_BACKUP: ' fixture-main ' })
  await duplicate.searchPlaces('Hoi An')
  assert.deepEqual(used, ['fixture-main', 'fixture-backup-2'])
})

test('all rejected keys return the provider error; empty configuration does not fetch', async t => {
  let calls = 0
  t.mock.method(console, 'warn', () => {})
  t.mock.method(globalThis, 'fetch', async () => { calls++; return new Response('', { status: 403 }) })
  const api = await client()
  await assert.rejects(api.searchPlaces('Hoi An'), /geocode 403/)
  assert.equal(calls, 3)
  const empty = await client({})
  assert.equal(empty.hasMapsKey, false)
  assert.equal(await empty.searchPlaces('Hoi An'), null)
  assert.equal(await empty.loadMapStyle(), null)
  assert.equal(calls, 3)
})
