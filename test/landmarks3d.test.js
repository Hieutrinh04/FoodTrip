import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bearing, project, streetViewLink } from '../src/lib/geo3d.js'
import { LANDMARKS, VIETNAM_OUTLINE } from '../src/data/landmarks.js'
import { CITIES, getPlace } from '../src/data/destinations.js'

test('bearing points the way a viewer would turn', () => {
  const o = { lat: 16, lng: 108 }
  assert.equal(bearing(o, { lat: 17, lng: 108 }), 0)
  assert.equal(bearing(o, { lat: 16, lng: 109 }), 90)
  assert.equal(bearing(o, { lat: 15, lng: 108 }), 180)
  assert.equal(bearing(o, { lat: 16, lng: 107 }), 270)
})

test('the map projection keeps north up and east right', () => {
  const [hanoiX, hanoiZ] = project({ lat: 21.03, lng: 105.85 })
  const [saigonX, saigonZ] = project({ lat: 10.77, lng: 106.70 })
  assert.ok(hanoiZ < saigonZ, 'Hà Nội is further north (smaller z) than Sài Gòn')
  assert.ok(saigonX > hanoiX, 'Sài Gòn is further east than Hà Nội')
})

test('every landmark has its city, real viewpoints near it, and existing food places', () => {
  const cities = new Set(CITIES.map((c) => c.id))
  assert.ok(LANDMARKS.length >= 6)
  for (const l of LANDMARKS) {
    assert.ok(cities.has(l.city), `${l.id}: city ${l.city}`)
    assert.ok(l.viewpoints.length >= 2, `${l.id}: viewpoints`)
    for (const v of l.viewpoints) {
      const km = Math.hypot((v.lat - l.location.lat) * 111, (v.lng - l.location.lng) * 111 * Math.cos((l.location.lat * Math.PI) / 180))
      assert.ok(km < 0.5, `${l.id}: viewpoint ${v.label.vi} is ${km.toFixed(2)} km away`)
    }
    for (const id of l.food) assert.ok(getPlace(id), `${l.id}: food place ${id} exists`)
    if (l.place) assert.ok(getPlace(l.place), `${l.id}: place ${l.place} exists`)
    assert.ok(l.name.vi && l.name.en && l.blurb.vi && l.blurb.en && l.era.vi)
  }
  assert.equal(new Set(LANDMARKS.map((l) => l.id)).size, LANDMARKS.length)
})

test('the outline is a closed shape around every landmark city', () => {
  assert.ok(VIETNAM_OUTLINE.length > 40)
  const inside = ([lat, lng]) => {
    let hit = false
    for (let i = 0, j = VIETNAM_OUTLINE.length - 1; i < VIETNAM_OUTLINE.length; j = i++) {
      const [ai, bi] = VIETNAM_OUTLINE[i], [aj, bj] = VIETNAM_OUTLINE[j]
      if ((ai > lat) !== (aj > lat) && lng < ((bj - bi) * (lat - ai)) / (aj - ai) + bi) hit = !hit
    }
    return hit
  }
  for (const [lat, lng] of [[21.03, 105.85], [16.46, 107.58], [10.77, 106.68], [12.25, 109.18]]) assert.ok(inside([lat, lng]), `${lat},${lng} inside`)
})

test('the Street View link faces the given way and needs no key', () => {
  const url = streetViewLink({ lat: 15.877, lng: 108.326 }, 270)
  assert.match(url, /viewpoint=15\.877,108\.326/)
  assert.match(url, /heading=270/)
  assert.ok(!url.includes('key='))
})
