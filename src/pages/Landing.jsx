import CityThumbnail from '../components/ui/CityThumbnail.jsx'
import JourneyTrail from '../motion/JourneyTrail.jsx'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight, CaretDown, MapTrifold, Compass,
} from '@phosphor-icons/react'
import HeroPlanner from '../components/landing/HeroPlanner.jsx'
import SmoothScrollHero from '../components/ui/smooth-scroll-hero.jsx'
import ItineraryTicket from '../components/ticket/ItineraryTicket.jsx'
import { CITIES, ITINERARY_TEMPLATES } from '../data/destinations.js'
import { fetchCityCounts } from '../lib/cityStats.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { fadeUp, staggerContainer, viewportOnce } from '../motion/variants.js'
import FeaturedTours from '../components/tours/FeaturedTours.jsx'
import CityPattern from '../components/CityPattern.jsx'

const FEATURED_COUNT = 6

const C = {
  vi: {
    h1a: 'Ăn ngon, đi vui,', h1b: 'lịch trình', h1c: 'vừa ý.',
    bridge: 'Chọn tour, phòng và vé trong một lịch trình.',
    destTitle: 'Bạn muốn đi đâu?',
    allCitiesTitle: 'Xem tất cả', collapse: 'Thu gọn',
    kept: (n) => `${n.toLocaleString('vi-VN')} địa điểm đã lưu`,
    ctaTitle: 'Lên kế hoạch chuyến đi',
    ctaPrimary: 'Tạo lịch trình',
    ctaSecondary: 'Xem bản đồ',
  },
  en: {
    h1a: 'Eat well, travel happy,', h1b: 'itinerary', h1c: 'just right.',
    bridge: 'Plan your tours, stays and tickets together.',
    destTitle: 'Where to next?',
    allCitiesTitle: 'See all', collapse: 'Show less',
    kept: (n) => `${n.toLocaleString('en-US')} kept place${n > 1 ? 's' : ''}`,
    ctaTitle: 'Plan your next trip',
    ctaPrimary: 'Plan a trip',
    ctaSecondary: 'Explore the map',
  },
}

export default function Landing() {
  const { lang } = useLanguage()
  const c = C[lang]

  // Real kept-venue counts per city; no figure is shown until they arrive, or if they cannot.
  const [counts, setCounts] = useState(null)
  useEffect(() => {
    let live = true
    fetchCityCounts().then((result) => { if (live) setCounts(result) })
    return () => { live = false }
  }, [])

  const hoianCity = CITIES.find((ci) => ci.id === 'hoian')
  const hoianDays = ITINERARY_TEMPLATES.hoian

  const { hash } = useLocation()
  const [showAll, setShowAll] = useState(hash === '#thanh-pho')
  useEffect(() => {
    if (hash === '#thanh-pho') setShowAll(true)
  }, [hash])
  const cities = showAll ? CITIES : CITIES.slice(0, FEATURED_COUNT)

  return (
    <>
      <div className="mx-auto max-w-[1180px] px-4 pt-4 font-display md:px-8 md:pt-7">
      <SmoothScrollHero
        scrollHeight={320}
        desktopVideo="/media/hero-travel.mp4"
        mobileImage="/media/hero-travel.png"
        poster="/media/hero-travel.png"
      >
        <motion.div
          variants={staggerContainer(0.12)}
          initial="hidden"
          animate="show"
          className="max-w-[660px] px-5 py-8 text-left sm:px-10 md:px-12"
        >
          <motion.h1 variants={fadeUp} className="text-3xl sm:text-4xl md:text-5xl tracking-tight font-bold text-white [text-shadow:0_2px_20px_rgba(0,0,0,0.4)]">
            {c.h1a}<br />
            <span>{c.h1b} </span>
            <em className="relative inline-block text-[#ffb98c]">{c.h1c}
              <svg aria-hidden="true" className="ft-underline absolute -bottom-2 left-0 w-full" viewBox="0 0 180 12" fill="none">
                <path d="M3 9 Q80 -2 177 6" stroke="currentColor" strokeWidth="4" strokeLinecap="round" pathLength="1" />
              </svg>
            </em>
          </motion.h1>
          <motion.p variants={fadeUp} className="mt-3 max-w-[44ch] text-sm leading-relaxed text-white sm:text-base">{c.bridge}</motion.p>
          <motion.div variants={fadeUp} className="pointer-events-auto mt-6 flex flex-wrap gap-2">
            <Link to="/plan" className="ft-forward inline-flex min-h-11 items-center gap-2 rounded-full bg-[#cb4016] px-4 text-sm font-bold text-white hover:bg-[#922b0b] sm:px-5">
              {c.ctaPrimary}<ArrowRight size={16} />
            </Link>
            <Link to="/explore" className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm font-bold text-[#29211a] hover:bg-orange-100 sm:px-5">
              {c.ctaSecondary}
            </Link>
          </motion.div>
        </motion.div>
        <JourneyTrail className="absolute right-[5%] top-[20%] hidden w-[34%] text-white md:block" />
      </SmoothScrollHero>
      <HeroPlanner />
      </div>

      <section id="thanh-pho" aria-labelledby="destination-title" className="mx-auto max-w-[1180px] scroll-mt-24 px-4 py-7 font-display md:px-8 md:py-9">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2">
          <h2 id="destination-title" className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
            <Compass size={22} weight="duotone" className="hidden text-herb sm:block" />{c.destTitle}
          </h2>
          {CITIES.length > FEATURED_COUNT && (
            <button type="button" aria-expanded={showAll} aria-controls="destination-list" onClick={() => setShowAll(!showAll)}
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-chili hover:underline">
              {showAll ? c.collapse : c.allCitiesTitle}<CaretDown aria-hidden size={15} className={showAll ? 'rotate-180' : ''} />
            </button>
          )}
        </div>
        <ul id="destination-list" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4">
          {cities.map(city => (
            <li key={city.id}>
              <Link to={`/thanh-pho/${city.id}`} className="ft-city group relative isolate flex aspect-[4/3] items-end justify-between gap-1 overflow-hidden rounded-2xl p-2.5 text-white sm:aspect-[2/1] md:p-4">
                {city.image
                  ? <CityThumbnail src={city.image} alt="" className="absolute inset-0 -z-10 size-full object-cover ft-city-photo" />
                  : <CityPattern pattern={city.pattern} accent={city.accent} className="absolute inset-0 -z-10 size-full" />}
                <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                <span>
                  <span className="block text-sm font-bold leading-tight sm:text-base md:text-xl">{city.name[lang]}</span>
                  {counts?.[city.id] > 0 && <span className="mt-1 block text-xs font-medium sm:text-sm">{c.kept(counts[city.id])}</span>}
                </span>
                <ArrowRight aria-hidden size={19} className="ft-city-arrow hidden shrink-0 sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="mx-auto max-w-[1180px] px-4 pb-8 font-display md:px-8">
        <FeaturedTours lang={lang} limit={12} />
        <details className="group mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <summary className="flex min-h-11 list-none items-center gap-3 text-base font-bold sm:text-lg">
            <MapTrifold size={24} weight="duotone" className="shrink-0 text-herb" />
            {lang === 'vi' ? 'Lịch trình mẫu Hội An 2 ngày 1 đêm' : 'Sample itinerary for two days in Hoi An'}
            <CaretDown className="ml-auto shrink-0 group-open:rotate-180" size={20} />
          </summary>
          <div className="mt-4">
            <ItineraryTicket city={hoianCity} days={hoianDays} people={2} budget={1500000} transport="bike" />
          </div>
        </details>
      </div>

      <section className="max-w-[1180px] mx-auto px-4 md:px-8 font-display pb-10 md:pb-14">
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={viewportOnce}
          variants={fadeUp}
          className="bg-herb/10 text-ink rounded-2xl px-5 py-6 text-center flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <h2 className="text-xl md:text-2xl font-bold">{c.ctaTitle}</h2>
          <div className="flex gap-3 flex-wrap justify-center">
            <Link to="/plan" className="ft-forward inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full bg-chili text-chili-ink shadow-soft">
              {c.ctaPrimary}
            </Link>
            <Link to="/explore" className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full border-[1.5px] border-herb/30 bg-surface text-herb">
              {c.ctaSecondary}
            </Link>
          </div>
        </motion.div>
      </section>
    </>
  )
}
