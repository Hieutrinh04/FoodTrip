import test from 'node:test'
import assert from 'node:assert/strict'
import { listCommunityFeed, feedKey } from '../src/lib/communityFeed.js'

const id = (n) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const at = (n) => new Date(Date.UTC(2026, 10, 4, 0, n)).toISOString()

test('community merges existing video posts and stories newest first, without dropping later pages', async () => {
  const stories = Array.from({ length: 17 }, (_, i) => ({ id: id(2 * i + 1), created_at: at(2 * i + 1) }))
  const videos = Array.from({ length: 21 }, (_, i) => ({ id: id(2 * i + 2), addedAt: at(2 * i + 2), placeName: 'Quán cũ' }))
  const page = (rows, args) => rows.filter((r) => !args.cursor || Date.parse(r.created_at ?? r.addedAt) < Date.parse(args.cursor.created_at))
    .sort((a, b) => Date.parse(b.created_at ?? b.addedAt) - Date.parse(a.created_at ?? a.addedAt)).slice(0, args.limit)
  const readers = { posts: async (args) => page(stories, args), videos: async (args) => page(videos, args) }
  const all = []; let cursor
  for (;;) {
    const rows = await listCommunityFeed({ cursor }, readers)
    all.push(...rows)
    if (rows.length < 10) break
    cursor = rows.at(-1)
  }
  assert.equal(all.length, 38)
  assert.equal(new Set(all.map(feedKey)).size, 38)
  assert.equal(all[0].kind, 'video')
  assert.equal(all[0].review.placeName, 'Quán cũ')
  for (let i = 1; i < all.length; i++) assert.ok(Date.parse(all[i - 1].created_at) >= Date.parse(all[i].created_at))
})

test('both sources receive owner/search/cursor/abort filters; guest feed respects the combined limit', async () => {
  const signal = new AbortController().signal
  let postArgs, videoArgs
  const rows = await listCommunityFeed({ mine: id(1), search: 'phở', limit: 3, signal }, {
    posts: async (args) => { postArgs = args; return Array.from({ length: 3 }, (_, i) => ({ id: id(i), created_at: at(i) })) },
    videos: async (args) => { videoArgs = args; return [{ id: id(8), addedAt: at(8) }] },
  })
  assert.equal(rows.length, 3)
  assert.equal(postArgs.mine, id(1)); assert.equal(videoArgs.userId, id(1))
  assert.equal(postArgs.search, 'phở'); assert.equal(videoArgs.search, 'phở')
  assert.equal(postArgs.signal, signal); assert.equal(videoArgs.signal, signal)
  await assert.rejects(listCommunityFeed({}, { posts: async () => [], videos: async () => { throw new Error('offline') } }), /offline/)
})

test('published tours join the feed by publication time, but never "My posts", and a failing tour source is ignored', async () => {
  const posts = async () => [{ id: id(1), created_at: at(1) }, { id: id(3), created_at: at(3) }]
  const videos = async () => []
  let tourArgs = null
  const tours = async (args) => { tourArgs = args; return [{ id: id(2), created_at: at(2), title: 'Miền Tây 2 ngày 1 đêm' }] }
  const rows = await listCommunityFeed({ search: 'miền tây' }, { posts, videos, tours })
  assert.deepEqual(rows.map(feedKey), [`post:${id(3)}`, `tour:${id(2)}`, `post:${id(1)}`])
  assert.equal(rows[1].tour.title, 'Miền Tây 2 ngày 1 đêm')
  assert.equal(tourArgs.search, 'miền tây')
  tourArgs = null
  const mine = await listCommunityFeed({ mine: id(9) }, { posts, videos, tours })
  assert.equal(tourArgs, null, 'tours are not read for "My posts"')
  assert.ok(mine.every((row) => row.kind !== 'tour'))
})

test('signed-out visitors see three member posts but every tour on the page', async () => {
  const { guestPreview } = await import('../src/lib/communityFeed.js')
  const rows = [{ id: '1' }, { kind: 'tour', id: 't1' }, { kind: 'video', id: '2' }, { id: '3' }, { kind: 'tour', id: 't2' }, { id: '4' }, { kind: 'tour', id: 't3' }]
  assert.deepEqual(guestPreview(rows).map(feedKey), ['post:1', 'tour:t1', 'video:2', 'post:3', 'tour:t2', 'tour:t3'])
})
