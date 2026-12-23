import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Compass } from '@phosphor-icons/react'
import { CITIES } from '../../data/destinations.js'
import { featuredTours } from '../../lib/tourSearch.js'
import { cachedTourCatalogue, loadTourCatalogue } from '../../lib/tourCatalogue.js'
import TourCardMini from './TourCardMini.jsx'

/**
 * "Tour nổi bật": published tours with departures ahead, for one city or (on
 * the home page) across destinations. Renders nothing when there are none or
 * they cannot be loaded — the page around it does not depend on it.
 *
 * layout="grid" lines the cards up with the other three-column sections of a
 * city page; the default horizontal rail suits the home page's longer list.
 */
export default function FeaturedTours({ cityId = null, cityName = '', lang, limit = 8, className = '', layout = 'rail' }) {
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const [tours, setTours] = useState(() => cachedTourCatalogue())
  useEffect(() => {
    if (tours) return undefined
    let alive = true
    loadTourCatalogue().then((rows) => { if (alive) setTours(rows) }).catch(() => { if (alive) setTours([]) })
    return () => { alive = false }
  }, [tours])
  const shown = tours ? featuredTours(tours, { cityId, cities: CITIES, limit }) : []
  if (!shown.length) return null
  const searchHref = cityId ? `/explore?city=${cityId}&q=tour` : '/explore?q=tour'
  return (
    <section className={className} aria-labelledby={`featured-tours-${cityId ?? 'all'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={`featured-tours-${cityId ?? 'all'}`} className="flex items-center gap-2 text-2xl font-bold"><Compass size={22} weight="duotone" className="text-herb" />
          {cityId ? t(`Tour nổi bật ở ${cityName}`, `Featured tours in ${cityName}`) : t('Tour nổi bật', 'Featured tours')}
        </h2>
        <Link to={searchHref} className="font-utility text-sm font-semibold text-chili hover:underline">{t('Xem tất cả tour', 'See all tours')} →</Link>
      </div>
      <p className="mt-1 text-sm text-ink-muted">{t('Tour đối tác · Thanh toán sau khi xác nhận chỗ.', 'Partner tours · Pay after confirmation.')}</p>
      {layout === 'grid'
        ? <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((tour) => <li key={tour.tour_id}><TourCardMini tour={tour} lang={lang} size="large" className="h-full w-full" /></li>)}
        </ul>
        : <ul className="mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
          {shown.map((tour) => <li key={tour.tour_id} className="w-[83%] shrink-0 snap-start sm:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)]"><TourCardMini tour={tour} lang={lang} className="h-full w-full" /></li>)}
        </ul>}
    </section>
  )
}
