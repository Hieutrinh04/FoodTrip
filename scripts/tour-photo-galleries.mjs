// Writes the SQL that gives every DEMO tour (ids d5…/d9…) a gallery of photos of
// the places it actually goes: the sights its title names first (one photo each,
// then a second round), then its city's photo, then other sights of the same city,
// up to 6. Photos: public/media/tours (scripts/tour-photos.json, credits in CREDITS.md).
//
//   node scripts/tour-photo-galleries.mjs <tours.json from tour_catalog> > e2e/demo-tour-galleries.sql
//
// Only demo rows are touched; a partner's own photos are never replaced.

import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { CITIES } from '../src/data/destinations.js'
import { plain } from '../supabase/functions/_shared/placeNames.js'

const MAX = 6
const DEMO = /^d[59]000000-0000-4000-8000-[0-9a-f]{12}$/
const sights = JSON.parse(readFileSync(new URL('./tour-photo-sights.json', import.meta.url), 'utf8')).sights
const photos = JSON.parse(readFileSync(new URL('./tour-photos.json', import.meta.url), 'utf8'))
const cityPhoto = (name) => CITIES.find((c) => c.name?.vi === name || c.name === name)?.image ?? null

// Words that say what kind of place, not which one: they pick a sight only in the tour's own city.
const GENERIC = new Set(['dem', 'cho phien', 've dem', 'an vat', 'dap xe', 'cho dem', 'lang chai', 'hai san', 'food tour', 'an dem', 'san ho', 'pho co', 'di tich', 'xe may', '4 dao', 'ca phe', 'doi cat', 'bien', 'thac', 'chua', 'lang', 'dong', 'thuyen', 'trek', 'ray', 'bao tang', 'cung dinh', 'am thuc', 'via he', 'doi che'])

const ALIASES = { 'TP. Hồ Chí Minh': ['sai gon', 'ho chi minh'], 'Hà Nội': ['ha noi'] }

/** The gallery for one tour: { destination, title, highlights? }. */
export function galleryFor(tour) {
  const text = ` ${plain([tour.title, ...(tour.highlights ?? [])].join(' '))} `
  const cityWords = plain(tour.destination)
  const own = sights.filter((s) => s.city === tour.destination && photos[s.key]?.length)
  // Where the title names the tour's own city: a city named before it is where the tour
  // starts ("Hà Nội – Sa Pa"), so that city's photos are left out.
  const namesOf = (city) => [plain(city), ...(ALIASES[city] ?? [])]
  const ownAt = Math.min(...namesOf(tour.destination).map((n) => { const i = text.indexOf(` ${n} `); return i === -1 ? Infinity : i }))
  // Where the title names a sight: its place in the title; naming only the tour's city counts last.
  const at = (s, crossCity) => Math.min(...s.match.filter((m) => !crossCity || !GENERIC.has(m)).map((m) => {
    const i = text.indexOf(` ${m} `)
    if (i === -1) return Infinity
    if (crossCity && namesOf(s.city).includes(m) && i < ownAt) return Infinity
    return m === cityWords ? 10000 + i : i
  }))
  // The sights the title names, in the order it names them: the tour's own city's, and a
  // sight elsewhere that it names outright ("Cần Thơ – Châu Đốc – rừng tràm Trà Sư").
  const elsewhere = sights.filter((s) => s.city !== tour.destination && photos[s.key]?.length)
  const named = [...own.map((s) => ({ s, at: at(s, false) })), ...elsewhere.map((s) => ({ s, at: at(s, true) }))]
    .filter((x) => x.at !== Infinity).sort((a, b) => a.at - b.at).map((x) => x.s)
  const rest = own.filter((s) => !named.includes(s))
  const out = []
  const add = (src) => { if (src && !out.includes(src) && out.length < MAX) out.push(src) }
  for (const round of [0, 1]) for (const s of named) add(photos[s.key][round])
  add(cityPhoto(tour.destination))
  for (const round of [0, 1]) for (const s of rest) add(photos[s.key][round])
  return out
}

// Run as a script (not when generate-demo-community.mjs imports galleryFor).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv[2]) {
  const tours = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  // tour_catalog lists departures: one row per tour is kept.
  const byTour = new Map(tours.map((t) => [t.tour_id ?? t.id, t]))
  const rows = [...byTour].map(([id, t]) => ({ id, gallery: galleryFor(t) })).filter((r) => DEMO.test(r.id) && r.gallery.length)
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`
  console.log(`-- Demo tour galleries: photos of the places each tour goes (scripts/tour-photo-galleries.mjs).
-- ${rows.length} demo tours (one row each); partner tours are not touched. Run once:
--   npx supabase db query --linked -f e2e/demo-tour-galleries.sql
begin;
update public.tours t set gallery = v.gallery
from (values
${rows.map((r) => `  (${q(r.id)}::uuid, array[${r.gallery.map(q).join(', ')}]::text[])`).join(',\n')}
) as v(id, gallery)
where t.id = v.id and t.id::text ~ '^d[59]000000-0000-4000-8000-';
commit;`)
}

/**
 * A demo stay's gallery: photos of the area around it (the sights its name mentions
 * first, then its city), 5 at most. The booking page labels such photos as the area's,
 * never as the property's own rooms.
 */
export function stayGalleryFor({ city, name }) {
  return city ? galleryFor({ destination: city, title: name ?? '' }).slice(0, 5) : []
}
