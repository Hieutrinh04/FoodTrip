import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { galleryFor } from '../scripts/tour-photo-galleries.mjs'

const photos = JSON.parse(readFileSync(new URL('../scripts/tour-photos.json', import.meta.url), 'utf8'))
const credits = readFileSync(new URL('../public/media/tours/CREDITS.md', import.meta.url), 'utf8')
const cityOf = (src) => src.split('/').pop().split('-')[0].replace('.jpg', '')

test('every tour photo exists and is credited', () => {
  for (const src of Object.values(photos).flat()) {
    assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), src)
    assert.ok(credits.includes(`| ${src.split('/').pop()} |`), `${src} has no credit line`)
  }
})

test('the sights a tour names come first, then its city, and never another city\'s food', () => {
  const g = galleryFor({ destination: 'Côn Đảo', title: 'Đi dọc di tích và biển Côn Đảo' })
  assert.equal(cityOf(g[0]), 'condao')
  assert.ok(g.length >= 5 && g.length <= 6)
  assert.ok(g.every((src) => /condao/.test(src)), g.join(' '))
  assert.ok(!g.some((src) => /banh-mi-phuong|com-tam|hero-travel/.test(src)))
})

test('the city a tour starts from is left out; a city it travels on to is kept', () => {
  const sapa = galleryFor({ destination: 'Sa Pa', title: 'Hà Nội – Sa Pa 3 ngày 2 đêm: Fansipan – bản Cát Cát – Tả Van' })
  assert.match(sapa[0], /sapa-fansipan/)
  assert.ok(!sapa.some((src) => /hanoi/.test(src)))
  const vungtau = galleryFor({ destination: 'TP. Hồ Chí Minh', title: 'Sài Gòn – Vũng Tàu 2 ngày 1 đêm' })
  assert.ok(vungtau.some((src) => /vungtau/.test(src)))
  const trasu = galleryFor({ destination: 'Cần Thơ', title: 'Cần Thơ – Châu Đốc – rừng tràm Trà Sư 3 ngày 2 đêm' })
  assert.match(trasu[0], /chaudoc-trasu/)
})

test('a word for a kind of place ("đêm", "biển") never pulls in another city\'s photo', () => {
  const g = galleryFor({ destination: 'Nha Trang', title: 'Nha Trang 3 ngày 2 đêm: 4 đảo – tắm bùn – Tháp Bà Ponagar' })
  assert.ok(g.every((src) => /nhatrang/.test(src)), g.join(' '))
})

test('a demo stay gets photos of its own area, the sight in its name first, no empty entries', async () => {
  const { stayGalleryFor } = await import('../scripts/tour-photo-galleries.mjs')
  const g = stayGalleryFor({ city: 'Cần Thơ', name: 'Cái Răng Floating Lodge' })
  assert.match(g[0], /cantho-cairang/)
  // A photo belongs to Cần Thơ when it is the city's own or one of its sights' (Bến Tre boats are one).
  const sights = JSON.parse(readFileSync(new URL('../scripts/tour-photo-sights.json', import.meta.url), 'utf8')).sights
  const canTho = new Set(sights.filter((s) => s.city === 'Cần Thơ').flatMap((s) => photos[s.key] ?? []))
  assert.ok(g.length === 5 && g.every((src) => typeof src === 'string' && (canTho.has(src) || src === '/media/cities/cantho.jpg')), g.join(' '))
  assert.deepEqual(stayGalleryFor({ city: null, name: 'x' }), [])
})
