import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readdir } from 'node:fs/promises'
import { parseCredits, mediaPath, loadCredits } from '../src/lib/photoCredits.js'

const read = (p) => readFile(new URL(`../public${p}`, import.meta.url), 'utf8')

test('every shipped tour photo has an author and a licence in CREDITS.md', async () => {
  const credits = parseCredits(await read('/media/tours/CREDITS.md'), '/media/tours')
  const photos = (await readdir(new URL('../public/media/tours/', import.meta.url))).filter((f) => /\.jpe?g$/i.test(f))
  assert.ok(photos.length > 100)
  for (const f of photos) {
    const c = credits.get(`/media/tours/${f}`)
    assert.ok(c, `${f} has no credit row`)
    assert.ok(c.author && c.licence, `${f} lacks author or licence`)
    assert.match(c.source, /^https:\/\/commons\.wikimedia\.org\//)
  }
})

test('Commons signatures are shown as a plain name', () => {
  const md = '| File | Author | Licence |\n|---|---|---|\n| a.jpg | [Tycho] talk , http://shansov.net | CC0 |'
  assert.equal(parseCredits(md, '/media/tours').get('/media/tours/a.jpg').author, 'Tycho, http://shansov.net')
})

test('the cities table reads with its Vietnamese headers', async () => {
  const credits = parseCredits(await read('/media/cities/CREDITS.md'), '/media/cities')
  const halong = credits.get('/media/cities/halong.jpg')
  assert.equal(halong.licence, 'CC BY 2.0')
  assert.match(halong.source, /commons\.wikimedia\.org/)
})

test('only FoodTrip media paths get a caption', () => {
  assert.equal(mediaPath('/media/tours/a.jpg'), '/media/tours/a.jpg')
  assert.equal(mediaPath('https://cdn.example.com/media/tours/a.jpg'), null)
  assert.equal(mediaPath('https://lh3.googleusercontent.com/x'), null)
  assert.equal(mediaPath(null), null)
})

test('an unreadable credits file leaves captions off instead of failing', async () => {
  const all = await loadCredits(async () => { throw new Error('offline') })
  assert.equal(all.size, 0)
})
