import test from 'node:test'
import assert from 'node:assert/strict'
import { childAgeLabel, partyPrice, priceTable, pricingOf } from '../src/lib/tourPricing.js'

// The Mekong example: 3-star base 1,600,000; 4-star +200,000; children 75 %;
// single supplement 250,000 / 400,000.
const mekong = pricingOf({ pricing: {
  child_price_pct: 75, child_age_min: 4, child_age_max: 11,
  lodging_options: [{ name: 'Khách sạn 3 sao', extra: 0, single: 250000 }, { name: 'Khách sạn 4 sao', extra: 200000, single: 400000 }],
} })

test('adults, children, infants and a single room on the 4-star option', () => {
  const q = partyPrice(1600000, mekong, { adults: 2, children: 1, infants: 1, lodging: 1, singleRooms: 1 })
  assert.equal(q.adultUnit, 1800000)
  assert.equal(q.childUnit, 1350000)
  assert.equal(q.singleUnit, 400000)
  assert.equal(q.total, 2 * 1800000 + 1350000 + 400000)
  assert.equal(q.seats, 3, 'infants take no seat')
  assert.equal(q.lodging, 'Khách sạn 4 sao')
})

test('a tour without options prices like before: price × people', () => {
  const plain = pricingOf({})
  assert.equal(partyPrice(590000, plain, { adults: 3, lodging: null }).total, 1770000)
  // Without a child rate, children pay the adult price.
  assert.equal(partyPrice(590000, plain, { adults: 1, children: 2, lodging: null }).total, 1770000)
})

test('parties the server refuses are refused here with the same code', () => {
  assert.equal(partyPrice(1600000, mekong, { adults: 0, children: 2, lodging: 0 }).error, 'invalid-seats')
  assert.equal(partyPrice(1600000, mekong, { adults: 1, infants: 2, lodging: 0 }).error, 'too-many-infants')
  assert.equal(partyPrice(1600000, mekong, { adults: 2, lodging: null }).error, 'lodging-required')
  assert.equal(partyPrice(1600000, mekong, { adults: 1, singleRooms: 2, lodging: 0 }).error, 'invalid-single-rooms')
  assert.equal(partyPrice(1600000, pricingOf({}), { adults: 1, singleRooms: 1, lodging: null }).error, 'lodging-unavailable')
  assert.equal(partyPrice(1600000, mekong, { adults: 15, children: 6, lodging: 0 }).error, 'invalid-seats')
})

test("the operator's own tours row is read the same way, so saving never wipes pricing", () => {
  const row = { id: 't', title: 'x', child_price_pct: 75, child_age_min: 4, child_age_max: 11, tour_code: 'MT-2N1D', lodging_options: [{ name: 'Khách sạn 3 sao', extra: 0, single: 250000 }] }
  assert.deepEqual(pricingOf(row), { ...pricingOf({ pricing: row }) })
  assert.equal(pricingOf(row).childPct, 75)
  assert.equal(pricingOf(row).lodgingOptions.length, 1)
})

test('the tour page price table and child ages', () => {
  assert.deepEqual(priceTable(1600000, mekong), [
    { name: 'Khách sạn 3 sao', adult: 1600000, child: 1200000, single: 250000 },
    { name: 'Khách sạn 4 sao', adult: 1800000, child: 1350000, single: 400000 },
  ])
  assert.equal(childAgeLabel(mekong), '4–11 tuổi')
  assert.equal(childAgeLabel(mekong, 'en'), 'ages 4–11')
  assert.equal(childAgeLabel(pricingOf({})), null)
})
