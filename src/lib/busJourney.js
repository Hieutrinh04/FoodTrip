import { GROUND_STOPS } from './gettingThere.js'

const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day || '') && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day
export function busJourneyParams(query, direction) {
  return new URLSearchParams({ journey: direction, jfrom: query.from, jto: query.to, jdate: query.date, jback: query.back }).toString()
}
export function readBusJourney(params, trip) {
  const journey = { direction: params.get('journey'), from: params.get('jfrom'), to: params.get('jto'), date: params.get('jdate'), back: params.get('jback') }
  if (!['out', 'back'].includes(journey.direction) || !validDay(journey.date) || !validDay(journey.back) || journey.back < journey.date || journey.from === journey.to) return null
  if (![journey.from, journey.to].every(slug => GROUND_STOPS.some(s => s.slug === slug))) return null
  const inbound = journey.direction === 'back'
  if (trip.route.from_stop !== (inbound ? journey.to : journey.from) || trip.route.to_stop !== (inbound ? journey.from : journey.to)) return null
  if (new Date(trip.departs_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }) !== (inbound ? journey.back : journey.date)) return null
  return journey
}
export function busJourneySearch(journey, people, operator, nextLeg = false) {
  const reverse = nextLeg && journey.direction === 'out'
  const params = { type: 'bus', from: reverse ? journey.to : journey.from, to: reverse ? journey.from : journey.to, date: reverse ? journey.back : journey.date, ...(!nextLeg ? { back: journey.back } : {}), people: String(people), ...(operator ? { operator } : {}) }
  return `/tickets?${new URLSearchParams(params)}`
}
