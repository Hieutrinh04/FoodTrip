import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Tag } from '@phosphor-icons/react'
import { getCity } from '../../data/destinations.js'
import { activeOffers, OFFER_TYPES } from '../../lib/offers.js'

const C = {
  vi: {
    until: (d) => `Áp dụng đến ${d}`, confirm: 'Áp dụng theo xác nhận của cơ sở — không thay đổi giá trên FoodTrip.',
    book: 'Xem phòng', tour: 'Xem tour', title: 'Ưu đãi đang áp dụng',
  },
  en: {
    until: (d) => `Valid until ${d}`, confirm: 'As the partner confirms it — FoodTrip prices do not change.',
    book: 'See rooms', tour: 'See the tour', title: 'Current offers',
  },
}
const TYPE_STYLE = { free: 'bg-herb text-herb-ink', discount: 'bg-chili text-chili-ink', combo: 'bg-lantern/20 text-lantern' }
const dmy = (iso) => iso.split('-').reverse().join('/')

/** One public offer: what, from whom, until when, and where to book. */
export function OfferCard({ offer, lang }) {
  const c = C[lang]
  const city = getCity(offer.city_id)
  const target = offer.hotel_place_id ? { to: `/booking/${encodeURIComponent(offer.hotel_place_id)}`, label: c.book } : offer.tour_id ? { to: `/tour/${offer.tour_id}`, label: c.tour } : null
  return (
    <article className="lift flex h-full min-w-0 flex-col gap-2 rounded-2xl border border-line bg-surface p-4 [overflow-wrap:anywhere] sm:p-5 hover:border-chili/50">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-[1_1_10rem]"><h3 className="text-lg font-bold leading-snug">{offer.title}</h3>
          <div className="text-xs text-ink-muted">{[offer.partner_name, offer.tour_title, city?.name[lang]].filter(Boolean).join(' · ')}</div></div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 font-utility text-2xs font-bold uppercase tracking-wide ${TYPE_STYLE[offer.offer_type]}`}>{OFFER_TYPES[offer.offer_type][lang]}</span>
      </div>
      <p className="text-sm text-ink-muted">{offer.details}</p>
      {offer.terms_note && <p className="text-sm font-semibold">{offer.terms_note}</p>}
      <div className="mt-auto border-t border-line pt-3 text-xs text-ink-muted">{c.until(dmy(offer.valid_until))}</div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-2xs text-ink-faint">{c.confirm}</span>
        {target && <Link to={target.to} className="inline-flex min-h-11 items-center text-sm font-semibold text-chili hover:underline">{target.label} →</Link>}
      </div>
    </article>
  )
}

/**
 * The current offers of one hotel or tour, on its own page. Renders nothing
 * when there are none (or before migration 20261104100000 is applied).
 */
export function OfferStrip({ hotel = null, tourId = null, lang }) {
  const c = C[lang]
  const [offers, setOffers] = useState([])
  useEffect(() => {
    let live = true
    activeOffers({ hotel, tourId }).then((rows) => { if (live) setOffers(rows ?? []) })
    return () => { live = false }
  }, [hotel, tourId])
  if (!offers.length) return null
  return (
    <section className="rounded-2xl border border-chili/30 bg-chili/5 p-4" aria-label={c.title}>
      <h2 className="flex items-center gap-2 font-bold"><Tag size={16} className="text-chili" />{c.title}</h2>
      <ul className="mt-2 space-y-2">{offers.map((o) => (
        <li key={o.id} className="text-sm"><b>{o.title}</b> — {o.details}{o.terms_note ? ` (${o.terms_note})` : ''} <span className="text-ink-faint">· {c.until(dmy(o.valid_until))}</span></li>
      ))}</ul>
      <p className="mt-2 text-2xs text-ink-faint">{c.confirm}</p>
    </section>
  )
}
