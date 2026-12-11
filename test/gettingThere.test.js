import test from 'node:test'
import assert from 'node:assert/strict'
import { GROUND_STOPS, flightSearchUrl, groundSearchUrl, groundStop, nearestAirport, openBesideUs, planGettingThere, readTripOrigin } from '../src/lib/gettingThere.js'
import { parseTripRequestLocally } from '../src/lib/tripRequestLocal.js'

const PHU_QUOC = { cityId: 'phuquoc', name: 'Phú Quốc', location: { lat: 10.2899, lng: 103.984 } }
const NINH_BINH = { cityId: 'ninhbinh', name: 'Ninh Bình', location: { lat: 20.2506, lng: 105.9745 } }
const SAPA = { cityId: 'sapa', name: 'Sa Pa', location: { lat: 22.3364, lng: 103.8438 } }

test('Aviasales round trip: origin, DDMM, destination, DDMM, adults', () => {
  assert.equal(flightSearchUrl({ from: 'HAN', to: 'PQC', depart: '2026-12-20', back: '2026-12-23', people: 2, marker: '' }),
    'https://www.aviasales.com/search/HAN2012PQC23122')
  assert.equal(flightSearchUrl({ from: 'HAN', to: 'PQC', depart: '2026-12-20', back: null, people: 14, marker: 'm1' }),
    'https://www.aviasales.com/search/HAN2012PQC9?marker=m1')
})

test('12Go one-way search carries date, party and affiliate id', () => {
  assert.equal(groundSearchUrl({ from: 'hanoi', to: 'sapa', date: '2026-12-20', people: 2, lang: 'vi', affiliate: '' }),
    'https://12go.asia/vi/travel/hanoi/sapa?date=2026-12-20&people=2')
  assert.match(groundSearchUrl({ from: 'hanoi', to: 'sapa', date: '2026-12-20', lang: 'en', affiliate: '123' }), /^https:\/\/12go\.asia\/en\/.*&z=123$/)
})

test('12Go stops: known cities by slug, other places by the nearest checked stop', () => {
  assert.equal(groundStop('hcmc').slug, 'ho-chi-minh-city')
  assert.equal(groundStop('dalat').km, 0)
  // Đồng Văn itself is a stop.
  assert.deepEqual(groundStop(null, { lat: 23.279, lng: 105.36 }), { ...GROUND_STOPS.find((s) => s.slug === 'dong-van'), km: 0 })
  // Bản Giốc waterfall has none: tickets go to Cao Bằng, ~50 km away.
  const banGioc = groundStop(null, { lat: 22.855, lng: 106.723 })
  assert.equal(banGioc.slug, 'cao-bang')
  assert.ok(banGioc.km > 40 && banGioc.km < 60)
  // Out at sea: nothing near enough.
  assert.equal(groundStop(null, { lat: 16.5, lng: 112.3 }), null)
  assert.equal(new Set(GROUND_STOPS.map((s) => s.slug)).size, GROUND_STOPS.length)
})

test('custom destination: road tickets to the nearest town, named on the card', () => {
  const plan = planGettingThere({ originId: 'hanoi', destination: { cityId: null, name: 'Thác Bản Giốc', location: { lat: 22.855, lng: 106.723 } }, startDate: '2026-12-20', duration: 3 })
  const ground = plan.options.find((o) => o.kind === 'ground')
  assert.equal(ground.url, 'https://12go.asia/vi/travel/hanoi/cao-bang?date=2026-12-20&people=1')
  assert.equal(ground.to.name, 'Cao Bằng')
})

test('origin from a request: "từ …", "xuất phát ở …", not a bare city name', () => {
  assert.equal(readTripOrigin('Từ Hà Nội đi Đà Lạt 3 ngày')?.originId, 'hanoi')
  assert.equal(readTripOrigin('xuất phát ở Sài Gòn, đi Phú Quốc')?.originId, 'hcmc')
  assert.equal(readTripOrigin('bay từ TP. HCM ra Hà Nội')?.originId, 'hcmc')
  assert.equal(readTripOrigin('khởi hành tại Đà Nẵng')?.originId, 'danang')
  assert.equal(readTripOrigin('3 ngày ở Hà Nội'), null)
  assert.equal(readTripOrigin('đi Huế từ thứ tư'), null)
})

test('the parser does not mistake the home city for the destination', () => {
  const r = parseTripRequestLocally('đi từ Hà Nội tới Đà Lạt 3 ngày, 2 người')
  assert.equal(r.originId, 'hanoi')
  assert.equal(r.cityId, 'dalat')
  assert.equal(r.duration, 3)
  const plain = parseTripRequestLocally('3 ngày ở Hà Nội')
  assert.equal(plain.cityId, 'hanoi')
  assert.equal(plain.originId, null)
})

test('nearest airport, and none when it is too far away', () => {
  assert.equal(nearestAirport({ lat: 15.8801, lng: 108.338 }).iata, 'DAD') // Hội An
  assert.equal(nearestAirport({ lat: 0, lng: 0 }), null)
})

test('far trips suggest flying, with a road option too', () => {
  const plan = planGettingThere({ originId: 'hanoi', destination: PHU_QUOC, startDate: '2026-12-20', duration: 4, people: 2 })
  assert.equal(plan.suggested, 'flight')
  assert.equal(plan.back, '2026-12-23')
  const flight = plan.options.find((o) => o.kind === 'flight')
  assert.equal(flight.url, 'https://www.aviasales.com/search/HAN2012PQC23122')
  const ground = plan.options.find((o) => o.kind === 'ground')
  assert.equal(ground.returnUrl, 'https://12go.asia/vi/travel/phu-quoc/hanoi?date=2026-12-23&people=2')
})

test('short trips have no flight and suggest the road', () => {
  const plan = planGettingThere({ originId: 'hanoi', destination: NINH_BINH, startDate: '2026-12-20', duration: 2 })
  assert.deepEqual(plan.options.map((o) => o.kind), ['ground'])
  assert.equal(plan.suggested, 'ground')
})

test('a day trip has no separate return date on the flight', () => {
  const plan = planGettingThere({ originId: 'hcmc', destination: SAPA, startDate: '2026-12-20', duration: 1 })
  const flight = plan.options.find((o) => o.kind === 'flight')
  assert.equal(flight.to.iata, 'HAN') // Sa Pa has no airport; Nội Bài, then the road
  assert.ok(flight.to.onwardKm > 150)
  assert.equal(flight.url, 'https://www.aviasales.com/search/SGN2012HAN1')
})

test('nothing to book without an origin, a location, or when already there', () => {
  assert.equal(planGettingThere({ originId: '', destination: PHU_QUOC, startDate: '2026-12-20' }), null)
  assert.equal(planGettingThere({ originId: 'hanoi', destination: { cityId: 'hanoi', name: 'Hà Nội', location: { lat: 21.03, lng: 105.85 } }, startDate: '2026-12-20' }), null)
  assert.equal(planGettingThere({ originId: 'hanoi', destination: { name: 'X', location: null }, startDate: '2026-12-20' }), null)
})

test('a saved trip keeps its home city on the first stop and reads it back', async () => {
  const { normalizeItinerary } = await import('../src/lib/itineraries.js')
  const row = { days: [[{ placeId: 'pho-thin-bo-ho', _tripStartDate: '2026-12-20', _tripOrigin: 'hcmc' }]], start_date: null }
  const trip = normalizeItinerary(row)
  assert.equal(trip.origin_id, 'hcmc')
  assert.equal(trip.start_date, '2026-12-20')
  assert.equal(normalizeItinerary({ days: [[{ placeId: 'x' }]] }).origin_id, null)
})

test('12Go opens in a phone-sized window beside the page, cut off from it', () => {
  const calls = []
  const popup = { opener: 'page', focus() { this.focused = true } }
  const win = { screen: { availHeight: 1000 }, screenX: 100, screenY: 20, outerWidth: 1400, open: (...args) => { calls.push(args); return popup } }
  assert.equal(openBesideUs('https://12go.asia/vi/travel/hanoi/sapa', win), true)
  assert.equal(calls[0][1], 'foodtrip-12go')
  assert.match(calls[0][2], /popup=yes,width=520,height=880,left=980,top=20/)
  assert.equal(popup.opener, null)
  assert.ok(popup.focused)
  // A blocked popup reports false, and the link opens a tab instead.
  assert.equal(openBesideUs('https://12go.asia/', { ...win, open: () => null }), false)
})
