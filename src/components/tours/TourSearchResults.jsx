import { useEffect, useMemo, useState } from 'react'
import { Compass } from '@phosphor-icons/react'
import { CITIES } from '../../data/destinations.js'
import { searchTours } from '../../lib/tourSearch.js'
import TourCardMini from './TourCardMini.jsx'
import { cachedTourCatalogue, loadTourCatalogue } from '../../lib/tourCatalogue.js'

/**
 * Tours matching the Explore search box (or its city filter), shown above the
 * places. Tours still open on their own page and are reserved there or inside
 * a trip plan; this only makes them findable from search.
 */
export default function TourSearchResults({ query, cityId, lang }) {
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const active = Boolean(query.trim() || (cityId && cityId !== 'all'))
  const [tours, setTours] = useState(() => cachedTourCatalogue() ?? [])
  useEffect(() => {
    if (!active || cachedTourCatalogue()) return undefined
    let alive = true
    loadTourCatalogue().then((rows) => { if (alive) setTours(rows) }).catch(() => { /* tours are an extra on this page */ })
    return () => { alive = false }
  }, [active])
  const hits = useMemo(
    () => (active ? searchTours(tours, { query, cityId: cityId === 'all' ? null : cityId, cities: CITIES, limit: 6 }) : []),
    [active, tours, query, cityId],
  )
  if (!hits.length) return null
  return (
    <section aria-label={t('Tour phù hợp', 'Matching tours')} className="border-b border-line px-4 py-3">
      <h2 className="mb-2 flex items-center gap-1.5 font-utility text-xs font-bold uppercase tracking-wide text-herb"><Compass size={14} weight="fill" />{t(`Tour phù hợp (${hits.length})`, `Matching tours (${hits.length})`)}</h2>
      <ul className="flex gap-3 overflow-x-auto pb-1">
        {hits.map((tour) => <li key={tour.tour_id} className="w-[240px] shrink-0"><TourCardMini tour={tour} lang={lang} className="w-full" /></li>)}
      </ul>
    </section>
  )
}
