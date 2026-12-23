import { useEffect, useState } from 'react'
import SplitHeadline from '../components/ui/SplitHeadline.jsx'
import { Link, useSearchParams } from 'react-router-dom'
import { CITIES, getCity } from '../data/destinations.js'
import { activeOffers, OFFER_TYPES } from '../lib/offers.js'
import { usePageMeta } from '../hooks/usePageMeta.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { OfferCard } from '../components/offers/OfferCard.jsx'
import Spinner from '../components/ui/Spinner.jsx'

const C = {
  vi: {
    eyebrow: 'Ưu đãi', title: 'Ưu đãi từ khách sạn và đơn vị tour',
    sub: 'Do đối tác FoodTrip đăng và tự chịu trách nhiệm. Ưu đãi là thông tin — giá đặt phòng trên FoodTrip không đổi; cơ sở xác nhận ưu đãi khi bạn đặt hoặc nhận phòng.',
    allCities: 'Mọi thành phố', allTypes: 'Mọi loại', loading: 'Đang tải ưu đãi…', error: 'Chưa tải được ưu đãi. Thử lại sau.',
    empty: 'Chưa có ưu đãi nào đang áp dụng ở đây.', partner: 'Là đối tác? Đăng ưu đãi trong cổng đối tác.', partnerLink: 'Hợp tác với FoodTrip',
  },
  en: {
    eyebrow: 'Offers', title: 'Offers from hotels and tour operators',
    sub: 'Posted by FoodTrip partners, who stand behind them. An offer is information — FoodTrip booking prices do not change; the partner confirms it when you book or arrive.',
    allCities: 'All cities', allTypes: 'All types', loading: 'Loading offers…', error: 'Could not load offers. Try again later.',
    empty: 'No offers are running here right now.', partner: 'A partner? Post offers in your partner portal.', partnerLink: 'Partner with FoodTrip',
  },
}

/** /uu-dai — offers running today, by city and type. */
export default function OffersPage() {
  const { lang } = useLanguage()
  const c = C[lang]
  const [params, setParams] = useSearchParams()
  const cityId = getCity(params.get('city')) ? params.get('city') : ''
  const type = OFFER_TYPES[params.get('type')] ? params.get('type') : ''
  const [state, setState] = useState({ status: 'loading', offers: [] })
  usePageMeta({ title: c.title, description: c.sub })

  useEffect(() => {
    let live = true
    setState((s) => ({ ...s, status: 'loading' }))
    activeOffers({ cityId: cityId || null }).then((rows) => { if (live) setState(rows ? { status: 'ready', offers: rows } : { status: 'error', offers: [] }) })
    return () => { live = false }
  }, [cityId])

  // From the latest address, not this render's: two quick changes (type, then
  // city) would otherwise rebuild from the same old one and undo the first.
  const set = (key, value) => {
    const next = new URLSearchParams(window.location.search)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const shown = state.offers.filter((o) => !type || o.offer_type === type)

  return (
    <div className="stagger-in mx-auto max-w-[1180px] px-4 py-6 md:px-8 md:py-10">
      <span className="eyebrow eyebrow-tick">{c.eyebrow}</span>
      <SplitHeadline text={c.title} className="mt-2 text-3xl font-bold md:text-4xl" />
      <p className="mt-2 max-w-[65ch] text-ink-muted">{c.sub}</p>
      <div className="mt-5 grid grid-cols-1 gap-2 rounded-2xl border border-line bg-surface p-3 sm:grid-cols-2 sm:[&>select]:w-full">
        <select value={cityId} onChange={(e) => set('city', e.target.value)} aria-label={c.allCities} className="min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/60 px-3 py-2 text-base font-medium sm:w-auto sm:text-sm">
          <option value="">{c.allCities}</option>{CITIES.map((city) => <option key={city.id} value={city.id}>{city.name[lang]}</option>)}
        </select>
        <select value={type} onChange={(e) => set('type', e.target.value)} aria-label={c.allTypes} className="min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/60 px-3 py-2 text-base font-medium sm:w-auto sm:text-sm">
          <option value="">{c.allTypes}</option>{Object.entries(OFFER_TYPES).map(([id, label]) => <option key={id} value={id}>{label[lang]}</option>)}
        </select>
      </div>
      <section className="mt-5" aria-live="polite">
        {state.status === 'loading' && <Spinner label={c.loading} />}
        {state.status === 'error' && <p role="alert" className="text-sm text-chili">{c.error}</p>}
        {state.status === 'ready' && !shown.length && <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-ink-muted">{c.empty}<br />{c.partner} <Link to="/hop-tac" className="font-semibold text-chili hover:underline">{c.partnerLink} →</Link></p>}
        {shown.length > 0 && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((o) => <OfferCard key={o.id} offer={o} lang={lang} />)}</div>}
      </section>
    </div>
  )
}
