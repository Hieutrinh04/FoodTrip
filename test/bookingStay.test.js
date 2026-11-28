import test from 'node:test'
import assert from 'node:assert/strict'
import { bookingHref, guestDetailsError, stayForTrip, stayFromParams } from '../src/lib/bookingStay.js'

const params = (q) => new URLSearchParams(q)

test('a trip becomes a stay: departure date, one night fewer than days', () => {
  assert.deepEqual(stayForTrip({ startDate: '2026-12-05', duration: 3, people: 4 }), { checkIn: '2026-12-05', checkOut: '2026-12-07', guests: 4 })
  // A day trip still books one night.
  assert.deepEqual(stayForTrip({ startDate: '2026-12-05', duration: 1, people: 2 }), { checkIn: '2026-12-05', checkOut: '2026-12-06', guests: 2 })
  assert.equal(stayForTrip({ startDate: 'not-a-date', duration: 2 }), null)
  assert.equal(stayForTrip({ startDate: '2026-02-30', duration: 2 }), null)
})

test('booking links carry the stay only when there is one', () => {
  assert.equal(bookingHref('ft-abc', null), '/booking/ft-abc')
  assert.equal(bookingHref('hb 1', { checkIn: '2026-12-05', checkOut: '2026-12-07', guests: 3 }), '/booking/hb%201?in=2026-12-05&out=2026-12-07&guests=3')
})

test('the booking page opens on the URL stay only when it can be quoted', () => {
  const today = '2026-11-21'
  assert.deepEqual(stayFromParams(params('in=2026-12-05&out=2026-12-07&guests=3'), today), { checkIn: '2026-12-05', checkOut: '2026-12-07', guests: 3 })
  const fallback = { checkIn: today, checkOut: '2026-11-22', guests: 2 }
  assert.deepEqual(stayFromParams(params(''), today), fallback)
  assert.deepEqual(stayFromParams(params('in=2026-11-01&out=2026-11-03'), today), fallback, 'past check-in')
  assert.deepEqual(stayFromParams(params('in=2026-12-05&out=2026-12-05'), today), fallback, 'zero nights')
  assert.deepEqual(stayFromParams(params('in=2026-12-01&out=2027-01-15'), today), fallback, 'over 30 nights')
  assert.deepEqual(stayFromParams(params('guests=99'), today), fallback, 'too many guests')
  assert.deepEqual(stayFromParams(params('guests=4'), today), { ...fallback, guests: 4 })
})

test('guest details need a name and a Vietnamese mobile number', () => {
  assert.equal(guestDetailsError({ name: 'Nguyễn An', phone: '0912 345 678', email: '' }), null)
  assert.equal(guestDetailsError({ name: 'Nguyễn An', phone: '+84912345678', email: 'an@example.com' }), null)
  assert.equal(guestDetailsError({ name: ' ', phone: '0912345678' }), 'name')
  assert.equal(guestDetailsError({ name: 'An', phone: '12345' }), 'phone')
  assert.equal(guestDetailsError({ name: 'An', phone: '0212345678' }), 'phone')
  assert.equal(guestDetailsError({ name: 'An', phone: '0912345678', email: 'an@' }), 'email')
})
