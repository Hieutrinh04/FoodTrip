import { normalizeVi } from './text.js'
import { destinationNames, inDestination, tourDurationLabel } from './tourTrip.js'

// Finding tours from a search box. The catalogue (tour_catalog) lists open
// departures; travellers search tours, so departures are grouped first. A tour
// matches when every meaningful word of the query appears in its title,
// destination, summary, highlights, operator, duration ("2 ngày 1 đêm") or the
// other names of its city ("sài gòn" for TP.HCM, "miền tây" for Cần Thơ).
// Pure: no I/O.

// Words that say "I want a tour" without narrowing which.
const FILLER = new Set(['tour', 'tours', 'du', 'lich', 'di', 'o', 'tai', 'cho', 'the', 'a', 'in', 'to', 'trip', 'chuyen', 'trai', 'nghiem', 'the', 'and', 'va'])

// Regions people search by, mapped to the cities that belong to them.
const REGIONS = {
  cantho: ['mien tay', 'song nuoc', 'dong bang song cuu long', 'mekong'],
  sapa: ['tay bac', 'vung cao'],
  danang: ['mien trung'],
  hoian: ['mien trung'],
  hue: ['mien trung', 'co do'],
  phuquoc: ['dao ngoc'],
  phanthiet: ['mui ne'],
  hanoi: ['mien bac'],
  ninhbinh: ['mien bac'],
  hcmc: ['mien nam'],
}

/** One entry per tour: its next departure, lowest price and how many departures are open. */
export function groupTours(rows) {
  const byTour = new Map()
  for (const row of rows ?? []) {
    const key = row.tour_id ?? row.id
    const seen = byTour.get(key)
    if (!seen) {
      byTour.set(key, { ...row, tour_id: key, fromPrice: Number(row.price), departures: 1, next: row })
    } else {
      seen.departures += 1
      seen.fromPrice = Math.min(seen.fromPrice, Number(row.price))
      if (Date.parse(row.starts_at) < Date.parse(seen.next.starts_at)) seen.next = row
    }
  }
  return [...byTour.values()]
}

/** Keep published content visible without inventing bookable departures or prices. */
export function mergeTourCatalogue(rows, directory) {
  const tours=groupTours(rows), known=new Set(tours.map(t=>t.tour_id))
  return [...tours,...(directory??[]).filter(t=>!known.has(t.tour_id)).map(t=>({...t,fromPrice:null,departures:0,next:t,bookable:false}))]
}

function haystack(tour, cities) {
  // The destination field names the city; the title may name the start too
  // ("Hà Nội – Sa Pa"), so it is only a fallback.
  const city = cities.find((c) => inDestination({ destination: tour.destination, title: '' }, destinationNames(c, c.id)))
    ?? cities.find((c) => inDestination(tour, destinationNames(c, c.id)))
  return normalizeVi([
    tour.title, tour.destination, tour.summary, tour.operator_name, tour.transport,
    ...(tour.highlights ?? []), tour.pricing?.tour_code,
    tourDurationLabel(tour.next ?? tour, 'vi'),
    ...(city ? [...destinationNames(city, city.id), ...(REGIONS[city.id] ?? [])] : []),
  ].filter(Boolean).join(' '))
}

/**
 * Tours for a query (and optionally only those in `cityId`), best first.
 * When some tours contain the whole query as a phrase ("miền tây",
 * "2 ngày 1 đêm"), only those are returned, so the words cannot match apart
 * ("Hồ Tây" in a Hà Nội tour for "miền tây"); otherwise every word must
 * appear somewhere. Then: phrase in the title, most words in the title, and
 * the soonest departure. "tour" alone lists every tour (of the city, if given).
 */
export function searchTours(tours, { query = '', cityId = null, cities = [], limit = 8 } = {}) {
  const words = normalizeVi(query).split(/\s+/).filter((w) => w && !FILLER.has(w))
  const phrase = ` ${words.join(' ')}`
  const city = cityId ? cities.find((c) => c.id === cityId) : null
  // Typing just "tour" asks for tours in general; any other empty query shows none.
  if (!words.length && !city && !/\btours?\b/.test(normalizeVi(query))) return []
  const hits = tours
    .filter((tour) => !city || inDestination(tour, destinationNames(city, city.id)))
    .map((tour) => {
      const text = ` ${haystack(tour, cities)} `
      const title = ` ${normalizeVi(tour.title)} `
      if (!words.every((w) => text.includes(` ${w}`))) return null
      return {
        tour,
        phrase: words.length > 1 && text.includes(phrase),
        phraseInTitle: words.length > 1 && title.includes(phrase),
        inTitle: words.filter((w) => title.includes(` ${w}`)).length,
      }
    })
    .filter(Boolean)
  const anyPhrase = hits.some((hit) => hit.phrase)
  return hits
    .filter((hit) => !anyPhrase || hit.phrase)
    .sort((a, b) => Number(b.phraseInTitle) - Number(a.phraseInTitle) || b.inTitle - a.inTitle || Date.parse(a.tour.next.starts_at) - Date.parse(b.tour.next.starts_at))
    .slice(0, limit)
    .map((hit) => hit.tour)
}

/**
 * Tours to feature. In a city: that city's tours. On the home page: one per
 * city first (so every destination shows), then the rest. Within that, rated
 * tours by rating, then multi-day tours, then the most departures open, then
 * the soonest — a tour with nothing to book soon never leads.
 */
export function featuredTours(tours, { cityId = null, cities = [], limit = 8 } = {}) {
  const cityOf = (tour) => cities.find((c) => inDestination({ destination: tour.destination, title: '' }, destinationNames(c, c.id)))?.id
    ?? cities.find((c) => inDestination(tour, destinationNames(c, c.id)))?.id ?? null
  const days = (tour) => Math.round((Date.parse(tour.next.ends_at) - Date.parse(tour.next.starts_at)) / 86400000)
  const rank = (a, b) => (Number(b.departures>0)-Number(a.departures>0)) || (Number(b.rating ?? 0) - Number(a.rating ?? 0))
    || (Number(days(b) >= 1) - Number(days(a) >= 1))
    || (b.departures - a.departures)
    || (Date.parse(a.next.starts_at) - Date.parse(b.next.starts_at))
  const pool = tours.filter((tour) => !cityId || cityOf(tour) === cityId).sort(rank)
  if (cityId) return pool.slice(0, limit)
  const seen = new Set()
  const firsts = []
  for (const tour of pool) {
    const city = cityOf(tour)
    if (!seen.has(city)) { seen.add(city); firsts.push(tour) }
  }
  return [...firsts, ...pool.filter((tour) => !firsts.includes(tour))].slice(0, limit)
}
