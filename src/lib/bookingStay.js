// The stay a booking page opens with (dates and guests), carried in the URL so
// a hotel picked inside a trip plan opens on that trip's dates instead of
// "tonight, 2 guests", and so a shared link keeps them. Pure: no I/O.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_NIGHTS = 30 // reserve_partner_room refuses longer stays
const MAX_GUESTS = 10

function validIso(value) {
  if (!ISO_DATE.test(value ?? '')) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value
}

export function addDaysIso(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function nightsBetween(checkIn, checkOut) {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000)
}

/** Today in Vietnam (UTC+7), as the booking calendar counts days. */
export function todayVn(now = Date.now()) {
  return new Date(now + 7 * 3600e3).toISOString().slice(0, 10)
}

/**
 * The stay a trip implies: check in on the departure date, one night fewer
 * than the trip has days (a day trip still books one night).
 */
export function stayForTrip({ startDate, duration, people } = {}) {
  const checkIn = validIso(startDate)
  if (!checkIn) return null
  const nights = Math.min(MAX_NIGHTS, Math.max(1, Math.round(Number(duration) || 1) - 1))
  const guests = Math.min(MAX_GUESTS, Math.max(1, Math.round(Number(people) || 2)))
  return { checkIn, checkOut: addDaysIso(checkIn, nights), guests }
}

/** `/booking/<id>` with the stay in its query, when there is one. */
export function bookingHref(hotelId, stay) {
  const path = `/booking/${encodeURIComponent(hotelId)}`
  if (!stay?.checkIn || !stay?.checkOut) return path
  const query = new URLSearchParams({ in: stay.checkIn, out: stay.checkOut })
  if (stay.guests) query.set('guests', String(stay.guests))
  return `${path}?${query}`
}

/**
 * The stay a booking page starts with: the URL's when it is a usable one,
 * otherwise tonight for two. A past check-in, a check-out not after it, or a
 * stay longer than the database accepts all fall back rather than open a page
 * whose first quote is bound to fail.
 */
export function stayFromParams(params, today = todayVn()) {
  const fallback = { checkIn: today, checkOut: addDaysIso(today, 1), guests: 2 }
  const rawGuests = Number(params?.get?.('guests'))
  const guests = Number.isInteger(rawGuests) && rawGuests >= 1 && rawGuests <= MAX_GUESTS ? rawGuests : fallback.guests
  const checkIn = validIso(params?.get?.('in'))
  const checkOut = validIso(params?.get?.('out'))
  if (!checkIn || !checkOut || checkIn < today) return { ...fallback, guests }
  const nights = nightsBetween(checkIn, checkOut)
  if (nights < 1 || nights > MAX_NIGHTS) return { ...fallback, guests }
  return { checkIn, checkOut, guests }
}

export const VN_PHONE = /^(?:\+?84|0)(?:3|5|7|8|9)\d{8}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/**
 * What is wrong with the guest details, or null. The hotel needs a name to
 * check the guest in and a phone number to reach them; email is optional but
 * must be an address if given.
 */
export function guestDetailsError({ name, phone, email }) {
  if (!name?.trim() || name.trim().length < 2) return 'name'
  if (!VN_PHONE.test((phone ?? '').replace(/[\s.-]/g, ''))) return 'phone'
  if (email?.trim() && !EMAIL.test(email.trim())) return 'email'
  return null
}
