import test from 'node:test'
import assert from 'node:assert/strict'
import { CITIES } from '../src/data/destinations.js'
import { groupTours, searchTours, mergeTourCatalogue } from '../src/lib/tourSearch.js'

const dep = (tour, day, extra = {}) => ({
  id: `${tour.tour_id}-${day}`, starts_at: `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`,
  ends_at: `2026-12-${String(day + (tour.nights ?? 0)).padStart(2, '0')}T10:00:00Z`, price: tour.price, ...tour, ...extra,
})
const mekong = { tour_id: 'mt', title: 'Miền Tây 2 ngày 1 đêm: Mỹ Tho – Bến Tre – Cần Thơ', destination: 'Cần Thơ', operator_name: 'Miền Tây Sông Nước Tours', price: 1600000, nights: 1, pricing: { tour_code: 'MT-2N1D' } }
const halong = { tour_id: 'hl', title: 'Hà Nội – Vịnh Hạ Long 2 ngày 1 đêm ngủ du thuyền', destination: 'Hà Nội', operator_name: 'Hà Nội Phố Tours', price: 2450000, nights: 1 }
const saigon = { tour_id: 'sg', title: 'Sài Gòn về đêm bằng xe máy', destination: 'TP. Hồ Chí Minh', operator_name: 'Saigon Night Riders', price: 750000, nights: 0 }
const dalat = { tour_id: 'dl', title: 'Đà Lạt 3 ngày 2 đêm: Langbiang – đồi chè Cầu Đất', destination: 'Đà Lạt', operator_name: 'Đà Lạt Sương Mù Tours', price: 2790000, nights: 2 }
const sapa = { tour_id: 'sp', title: 'Hà Nội – Sa Pa 3 ngày 2 đêm: Fansipan', destination: 'Sa Pa', operator_name: 'Sa Pa Bản Làng Trek', price: 3190000, nights: 2 }
const oldQuarter = { tour_id: 'oq', title: 'Food tour phố cổ Hà Nội buổi tối', destination: 'Hà Nội', operator_name: 'Hà Nội Phố Tours', price: 650000, nights: 0 }
const rows = [dep(mekong, 3), dep(mekong, 2, { price: 1500000 }), dep(halong, 5), dep(saigon, 1), dep(dalat, 4), dep(sapa, 7), dep(oldQuarter, 8)]
const tours = groupTours(rows)
const find = (query, cityId = null) => searchTours(tours, { query, cityId, cities: CITIES }).map((t) => t.tour_id)

test('departures are grouped into tours with the lowest price and the next date', () => {
  const mt = tours.find((t) => t.tour_id === 'mt')
  assert.equal(tours.length, 6)
  assert.equal(mt.departures, 2)
  assert.equal(mt.fromPrice, 1500000)
  assert.equal(mt.next.starts_at, '2026-12-02T00:00:00Z')
})

test('search by name, place, region, alias, duration and code — with or without accents', () => {
  assert.deepEqual(find('miền tây'), ['mt'])
  // "Hồ Tây" and the "miền bắc" region of a Hà Nội tour must not add up to "miền tây".
  const hoTay = groupTours([dep({ tour_id: 'ht', title: 'Sáng sớm Hồ Tây và chợ Long Biên', destination: 'Hà Nội', operator_name: 'Hà Nội Phố Tours', price: 720000 }, 6)])
  assert.deepEqual(searchTours([...tours, ...hoTay], { query: 'miền tây', cities: CITIES }).map((t) => t.tour_id), ['mt'])
  assert.deepEqual(find('mien tay'), ['mt'])
  assert.deepEqual(find('tour hạ long'), ['hl'])
  assert.deepEqual(find('sài gòn'), ['sg'], 'the city alias, not the word "Saigon" in an operator name only')
  assert.deepEqual(find('3 ngày 2 đêm').sort(), ['dl', 'sp'])
  assert.deepEqual(find('sapa'), ['sp'], 'a tour from Hà Nội to Sa Pa belongs to Sa Pa')
  assert.deepEqual(find('hạ long'), ['hl'], 'other Hà Nội tours are not "Hạ Long"')
  assert.deepEqual(find('2 ngay 1 dem').sort(), ['hl', 'mt'])
  assert.deepEqual(find('MT-2N1D'), ['mt'])
  assert.deepEqual(find('cần thơ'), ['mt'])
  assert.deepEqual(find('đồi chè'), ['dl'])
})

test('a city filter alone lists its tours; "tour" alone lists all; nonsense lists none', () => {
  assert.deepEqual(find('', 'cantho'), ['mt'])
  assert.equal(find('tour').length, 6)
  assert.deepEqual(find(''), [])
  assert.deepEqual(find('xyzabc'), [])
  assert.deepEqual(find('ha long', 'dalat'), [], 'the city filter narrows the query')
})

test('featured tours: a city shows its own tours; the home page shows one per city first', async () => {
  const { featuredTours } = await import('../src/lib/tourSearch.js')
  const inCantho = featuredTours(tours, { cityId: 'cantho', cities: CITIES }).map((t) => t.tour_id)
  assert.deepEqual(inCantho, ['mt'])
  const inSapa = featuredTours(tours, { cityId: 'sapa', cities: CITIES }).map((t) => t.tour_id)
  assert.deepEqual(inSapa, ['sp'], 'Hà Nội – Sa Pa belongs to Sa Pa, not Hà Nội')
  const home = featuredTours(tours, { cities: CITIES, limit: 5 }).map((t) => t.tour_id)
  assert.equal(home.length, 5)
  assert.equal(new Set(home.slice(0, 5).map((id) => tours.find((t) => t.tour_id === id).destination)).size, 5, 'five different destinations first')
  // Multi-day tours lead a city when nothing is rated: Hạ Long (2 days) before the old-quarter food tour.
  assert.deepEqual(featuredTours(tours, { cityId: 'hanoi', cities: CITIES }).map((t) => t.tour_id), ['hl', 'oq'])
})

test('published programmes stay searchable without future departures or invented fares',()=>{
  const directory=[{...mekong,has_departures:false},{...saigon,has_departures:true}]
  const merged=mergeTourCatalogue([dep(saigon,20)],directory)
  const waiting=merged.find(t=>t.tour_id==='mt')
  assert.equal(waiting.departures,0)
  assert.equal(waiting.fromPrice,null)
  assert.equal(waiting.bookable,false)
  assert.ok(!waiting.next.starts_at)
  assert.deepEqual(searchTours(merged,{query:'miền tây',cities:CITIES}).map(t=>t.tour_id),['mt'])
  assert.equal(merged.filter(t=>t.tour_id==='sg').length,1)
  assert.ok(merged.find(t=>t.tour_id==='sg').fromPrice>0)
})
