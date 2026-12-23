import { pricingOf } from '../../lib/tourPricing.js'
import { useLocation } from 'react-router-dom'
import TourCardMini from '../tours/TourCardMini.jsx'
import { mergeTourCatalogue } from '../../lib/tourSearch.js'
import { inDestination, withTourQuotes } from '../../lib/tourTrip.js'
import { useEffect, useRef, useState } from 'react'
import { CalendarBlank, Check, Compass, MapTrifold, Plus, Star, Users, Warning } from '@phosphor-icons/react'
import TourDetail from '../tours/TourDetail.jsx'
import Spinner from '../ui/Spinner.jsx'
import {
  tourRpc, tourDetail, tourError, tourMoney, toursForTrip, toursOverlap, tourDays, tourForItinerary, tourDurationLabel,
  budgetAfterTours, vnDate, vnTime, destinationNames,
} from '../../lib/tours.js'

const C = {
  vi: {
    selfTitle: 'Tự túc',
    selfBody: 'Tự chọn điểm đến, FoodTrip sắp xếp lộ trình.',
    tourTitle: 'Có tour dẫn đường',
    tourBody: (n) => n ? 'Chọn tour phù hợp với ngày đi.' : 'Chưa có tour vào ngày đi.',
    back: 'Quay lại danh sách tour',
    loading: 'Đang tìm tour trong những ngày bạn đi…',
    budgetLeft: (amount) => `Sau tiền tour, ngân sách còn ${amount}/người cho ăn uống, khách sạn và đi lại.`,
    overBudget: 'Tiền tour đã vượt ngân sách mỗi người — cân nhắc bỏ bớt tour hoặc tăng ngân sách.',
    otherDates: (n, city) => `${n} tour khác ở ${city} vào ngày khác — quay lại bước "Thời gian & ngân sách" để đổi ngày nếu muốn tham gia:`,
    day: (n) => `Ngày ${n}`,
    perPerson: '/người',
    forParty: (total, n) => `${total} cho ${n} người`,
    seatsLeft: (n) => `Còn ${n} chỗ`,
    notEnough: (n) => `Chỉ còn ${n} chỗ — không đủ cho nhóm bạn`,
    details: 'Xem chi tiết', choose: 'Chọn tour', chosen: 'Đã chọn',
    replaces: 'Trùng giờ với tour đã chọn — chọn tour này sẽ bỏ tour kia.',
    reviews: (n) => `${n} đánh giá`,
  },
  en: {
    selfTitle: 'On your own',
    selfBody: 'Pick your stops and let FoodTrip plan the route.',
    tourTitle: 'With a guided tour',
    tourBody: (n) => n ? 'Choose a tour for your dates.' : 'No tours on your dates yet.',
    back: 'Back to tours',
    loading: 'Looking for tours on your dates…',
    budgetLeft: (amount) => `After the tour, ${amount}/person is left for food, the hotel and getting around.`,
    overBudget: 'The tours already exceed the per-person budget — consider fewer tours or a bigger budget.',
    otherDates: (n, city) => `${n} other tour(s) in ${city} on other dates — go back to "Dates & budget" to change dates if you'd like to join:`,
    day: (n) => `Day ${n}`,
    perPerson: '/person',
    forParty: (total, n) => `${total} for ${n}`,
    seatsLeft: (n) => `${n} seats left`,
    notEnough: (n) => `Only ${n} seats left — not enough for your group`,
    details: 'View details', choose: 'Choose tour', chosen: 'Chosen',
    replaces: 'Overlaps a tour you chose — choosing this one drops the other.',
    reviews: (n) => (n === 1 ? '1 review' : `${n} reviews`),
  },
}

/**
 * The planner's "on your own or with a tour" step. On your own is the
 * default; with a tour lists guided departures in the destination during the
 * trip as cards, each opening a full tour page inside the planner (so nothing
 * typed so far is lost). Choosing only puts the tour in the itinerary — seats
 * are requested from the finished plan.
 */
export default function TourPicker({ city, cityId, startDate, duration, people, budget, mode, onModeChange, selected, onChange, cartItems, lang }) {
  const c = C[lang]
  const [rows, setRows] = useState(null)
  const [directory,setDirectory] = useState([])
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [editing, setEditing] = useState(false)
  const [selectionNotice, setSelectionNotice] = useState(false)
  const [detail, setDetail] = useState(null) // { status: 'loading' | 'ready' | 'error', tourId, tour?, error? }
  const topRef = useRef(null)
  const syncTours = useRef(onChange)
  syncTours.current = onChange
  const { hash } = useLocation()

  useEffect(() => {
    if (!ready || !hash.startsWith('#tour-card-')) return
    const card = document.getElementById(hash.slice(1))
    if (!card) return
    card.focus({ preventScroll: true })
    card.scrollIntoView({ block: 'center' })
  }, [ready, hash])

  useEffect(() => {
    let active = true
    setError('')
    setReady(false)
    if(!startDate || !Number.isFinite(Date.parse(startDate+'T00:00:00Z')))return ()=>{active=false}
    Promise.all([tourRpc('tour_catalog_for_dates',{p_from:startDate,p_to:new Date(Date.parse(startDate+'T00:00:00Z')+(duration-1)*86400000).toISOString().slice(0,10)}),tourRpc('tour_directory')])
      .then(([data,entries]) => { if (active) {setRows(data ?? []);setDirectory(entries ?? []);setReady(true)} })
      .catch((e) => { if (active) { setError(tourError(e, lang)); setRows([]) } })
    return () => { active = false }
  }, [lang,startDate,duration])

  useEffect(() => {
    if (!ready || error || !selected.length) return
    const available = toursForTrip(rows, {names:destinationNames(city,cityId),startDate,duration}).onTrip
    const fresh = []
    for (const old of selected) {
      const row = available.find(row => row.id === old.id)
      if (row?.payment?.online && row.available >= people && !fresh.some(tour => toursOverlap(tour,row))) fresh.push(tourForItinerary(row))
    }
    const changed = JSON.stringify(fresh) !== JSON.stringify(selected)
    if (syncTours.current(fresh) && changed) setSelectionNotice(true)
  }, [ready,error,rows,selected,people,city,cityId,startDate,duration])

  const fitsTrip = (row) => {
    const { first, last } = tourDays(row, startDate)
    return first >= 0 && last < duration
  }
  const cityName = city.name[lang]
  const { onTrip, otherDates } = rows ? toursForTrip(rows, { names: destinationNames(city, cityId), startDate, duration }) : { onTrip: [], otherDates: [] }
  // One card per tour, showing its earliest departure in the trip.
  const cards = [...new Map(onTrip.map((row) => [row.tour_id ?? row.id, row])).values()]
  // A tour already shown as a card lists its other dates on its own page.
  const elsewhere = [...new Map(otherDates.filter((row) => !cards.some((card) => (card.tour_id ?? card.id) === (row.tour_id ?? row.id)))
    .map((row) => [row.tour_id ?? row.id, row])).values()]
  const waiting = mergeTourCatalogue(rows,directory).filter(t=>t.departures===0 && !t.has_departures && inDestination(t,destinationNames(city,cityId)))
  const chosenFor = (tourId) => selected.find((tour) => (tour.tour_id ?? tour.id) === tourId) ?? null
  const showList = editing || !selected.length
  const visibleCards = showList ? cards : selected.map(tour => onTrip.find(row => row.id === tour.id) ?? tour)
  const left = budgetAfterTours(budget, toursForTrip(withTourQuotes(selected, cartItems, people),{names:destinationNames(city,cityId),startDate,duration}).onTrip)

  function choose(row) {
    setSelectionNotice(false)
    const tourId = row.tour_id ?? row.id
    const rest = selected.filter((tour) => (tour.tour_id ?? tour.id) !== tourId && !toursOverlap(tour, row))
    if (onChange([...rest, tourForItinerary(row)])) {
      setEditing(false)
      setDetail(null)
      requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start' }))
    }
  }
  function unchoose(tourId) {
    if (onChange(selected.filter((tour) => (tour.tour_id ?? tour.id) !== tourId))) {
      setEditing(true)
      setDetail(null)
    }
  }

  async function openDetail(row) {
    const tourId = row.tour_id ?? row.id
    setDetail({ status: 'loading', tourId })
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    try {
      setDetail({ status: 'ready', tourId, tour: await tourDetail(tourId) })
    } catch (e) {
      setDetail({ status: 'error', tourId, error: tourError(e, lang) })
    }
  }
  function closeDetail() {
    const tourId = detail?.tourId
    setDetail(null)
    requestAnimationFrame(() => document.getElementById(`tour-card-${tourId}`)?.scrollIntoView({ block: 'center' }))
  }

  if (detail) {
    return (
      <div ref={topRef} className="scroll-mt-24">
        {detail.status === 'loading' && <Spinner label={c.loading} />}
        {detail.status === 'error' && (
          <div>
            <p className="mb-3 flex items-start gap-2 text-md text-chili"><Warning size={16} className="mt-0.5 shrink-0" />{detail.error}</p>
            <button type="button" onClick={closeDetail} className="font-utility text-sm font-semibold text-chili hover:underline">← {c.back}</button>
          </div>
        )}
        {detail.status === 'ready' && (
          <TourDetail
            tour={detail.tour}
            lang={lang}
            people={people}
            fits={fitsTrip}
            chosenId={chosenFor(detail.tour.id)?.id ?? null}
            onChoose={(departure) => {
              if (!departure) unchoose(detail.tour.id)
              else choose({ ...departure, tour_id: detail.tour.id, title: detail.tour.title, destination: detail.tour.destination, operator_name: detail.tour.operator_name, meeting_point: detail.tour.meeting_point, cover_url: detail.tour.cover_url,pricing:detail.tour.pricing,payment:departure.payment ?? detail.tour.payment })
            }}
            onBack={closeDetail}
            pageLink
          />
        )}
      </div>
    )
  }

  return (
    <div ref={topRef} className="flex scroll-mt-24 flex-col gap-4">
      <div role="radiogroup" aria-label={lang === 'vi' ? 'Hình thức du lịch' : 'Trip style'} className="grid grid-cols-2 gap-2 sm:gap-4">
        <ModeCard active={mode === 'self'} onClick={() => { if (onChange([])) onModeChange('self') }} icon={MapTrifold} title={c.selfTitle} body={c.selfBody} />
        <ModeCard
          active={mode === 'tour'}
          onClick={() => onModeChange('tour')}
          icon={Compass}
          title={c.tourTitle}
          body={rows ? c.tourBody(cards.length) : c.loading}
          badge={rows && cards.length > 0 ? cards.length : null}
        />
      </div>

      {mode === 'tour' && (
        <>
          {selectionNotice && <p role="status" className="mb-3 rounded-xl bg-paper-2 p-3 text-sm text-ink-muted">{lang==='vi'?'Thông tin tour vừa cập nhật. Các tour còn phù hợp đã được cập nhật giá; tour hết chỗ, trùng giờ hoặc ngoài ngày đi đã bỏ khỏi lựa chọn. Bạn kiểm tra lại trước khi tiếp tục.':'Tour details changed. Prices were refreshed; unavailable, overlapping or out-of-date departures were removed. Review your choices before continuing.'}</p>}
          {!rows && <Spinner label={c.loading} />}
          {error && <p className="flex items-start gap-2 text-md text-lantern"><Warning size={16} className="mt-0.5 shrink-0" />{error}</p>}
          {selected.length > 0 && (
            <p className={`max-w-[70ch] rounded-xl px-4 py-3 text-sm ${left > 0 ? 'bg-paper-2 text-ink-muted' : 'bg-chili/10 text-chili'}`}>
              {left > 0 ? c.budgetLeft(tourMoney(left)) : c.overBudget}
            </p>
          )}
          {selected.length > 0 && (
            <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}
              className="min-h-11 self-start rounded-full bg-chili/10 px-4 text-sm font-semibold text-chili">
              {editing ? (lang === 'vi' ? 'Giữ lựa chọn' : 'Keep selection') : (lang === 'vi' ? 'Sửa lựa chọn' : 'Edit selection')}
            </button>
          )}
          {visibleCards.length > 0 && (
            <div className={!showList ? "grid gap-4" : "planner-offers"}>
              {visibleCards.map((row) => {
                const tourId = row.tour_id ?? row.id
                const chosen = chosenFor(tourId)
                return (
                  <TourCard
                    key={tourId}
                    compact={!showList}
                    row={chosen ? onTrip.find(departure => departure.id === chosen.id) ?? row : row}
                    item={chosen && cartItems.find(item => item.identity === 'tour:' + chosen.id)}
                    onOptions={values => onChange(selected, { id: chosen.id, values })}
                    c={c}
                    lang={lang}
                    people={people}
                    dayNumber={tourDays(chosen ?? row, startDate).first + 1}
                    chosen={Boolean(chosen)}
                    clashes={!chosen && selected.some((tour) => toursOverlap(tour, row))}
                    onChoose={() => (chosen ? unchoose(tourId) : choose(row))}
                    onDetails={() => openDetail(row)}
                  />
                )
              })}
            </div>
          )}
          {showList && waiting.length>0 && <section aria-label={lang==='vi'?'Tour đang chờ lịch mới':'Tours awaiting dates'}>
            <h3 className="font-bold">{lang==='vi'?'Các tour khác tại điểm đến':'More tours at your destination'}</h3>
            <p className="mb-3 mt-1 text-sm text-ink-muted">{lang==='vi'?'Nội dung tour vẫn có đầy đủ. Nhà tổ chức chưa mở lịch khởi hành mới; bạn có thể xem chương trình trước.':'The tour programmes remain available. Browse them while operators prepare new departure dates.'}</p>
            <div className={!showList ? "grid gap-4" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>{waiting.map(tour=><TourCardMini key={tour.tour_id} tour={tour} lang={lang} className="w-full" size="large" />)}</div>
          </section>}
          {showList && elsewhere.length > 0 && (
            <div className="text-sm text-ink-muted">
              <p>{c.otherDates(elsewhere.length, cityName)}</p>
              <ul className="mt-2 flex flex-col gap-1">
                {elsewhere.slice(0, 5).map((row) => (
                  <li key={row.id} className="flex flex-wrap gap-x-2">
                    <button type="button" onClick={() => openDetail(row)} className="font-semibold text-ink hover:text-chili hover:underline">{row.title}</button>
                    <span className="tabular">{new Date(`${vnDate(row.starts_at)}T12:00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US')} · {vnTime(row.starts_at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function ModeCard({ active, onClick, icon: Icon, title, body, badge }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`flex min-h-14 items-center gap-2 rounded-2xl border-[1.5px] p-2.5 sm:gap-3 sm:p-4 text-left transition-colors ${active ? 'border-chili bg-surface shadow-soft' : 'border-line bg-surface/60 hover:border-chili'}`}
    >
      <span className={`hidden h-11 w-11 shrink-0 items-center justify-center rounded-full sm:flex ${active ? 'bg-chili text-chili-ink' : 'bg-paper-2 text-ink-muted'}`}><Icon size={22} /></span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 text-sm font-bold sm:text-base">
          {title}
          {badge != null && <span className="hidden sm:inline rounded-full bg-herb px-2 py-0.5 text-xs font-bold text-herb-ink">{badge}</span>}
        </span>
        <span className="mt-0.5 sr-only text-sm text-ink-muted sm:not-sr-only sm:block">{body}</span>
      </span>
      <span className={`ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-chili bg-chili text-chili-ink' : 'border-line-strong'}`}>{active && <Check size={11} weight="bold" />}</span>
    </button>
  )
}

function TourCard({ compact, row, item, onOptions, c, lang, people, dayNumber, chosen, clashes, onChoose, onDetails }) {
  const enough = row.available >= people
  return (
    <article tabIndex={-1} id={`tour-card-${row.tour_id ?? row.id}`} className={`scroll-mt-24 flex flex-col overflow-hidden rounded-2xl border-[1.5px] bg-surface ${chosen ? 'border-chili shadow-soft' : 'border-line'}`}>
      {!compact && <div className="planner-offer-image relative block text-left">
        {row.cover_url ? (
          <img src={row.cover_url} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-32 sm:h-40 w-full object-cover" />
        ) : (
          <div className="flex h-32 sm:h-40 items-center justify-center bg-gradient-to-br from-herb/25 via-paper-2 to-chili/20"><Compass size={44} className="text-herb/70" /></div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-bold text-white">{tourDurationLabel(row, lang)}</span>
        {chosen && <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-herb px-2.5 py-1 text-xs font-bold text-herb-ink"><Check size={11} weight="bold" />{c.chosen}</span>}
      </div>}
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3.5 sm:p-4">
        <h3 className="break-words text-lg font-bold leading-snug">
          {row.title}
        </h3>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
          <span className="font-semibold text-herb">{row.destination}</span><span>{row.operator_name}</span>
          {Number(row.review_count) > 0 && <span className="inline-flex items-center gap-1 font-semibold text-chili"><Star size={12} weight="fill" />{Number(row.rating).toFixed(1)} <span className="font-normal text-ink-muted">({c.reviews(Number(row.review_count))})</span></span>}
        </div>
        {!compact && (row.summary || row.description) && <p className="line-clamp-2 text-sm text-ink-muted">{row.summary || row.description}</p>}
        {!compact && row.highlights?.length > 0 && <details className="text-sm text-ink-muted">
          <summary className="min-h-11 py-2.5 font-semibold text-herb">{lang === 'vi' ? 'Điểm nổi bật' : 'Highlights'} ({row.highlights.length})</summary>
          <ul className="list-disc space-y-1 pb-2 pl-5">{row.highlights.map((highlight, i) => <li key={i}>{highlight}</li>)}</ul>
        </details>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-paper px-3 py-2 text-sm text-ink-muted">
          <span className="flex items-center gap-1"><CalendarBlank size={13} className="text-herb" />{c.day(dayNumber)} · {vnTime(row.starts_at)}–{vnTime(row.ends_at)}</span>
          {compact ? <span className="font-semibold text-herb">{c.chosen}</span> : <span className="flex items-center gap-1"><Users size={13} className="text-herb" />{c.seatsLeft(row.available)}</span>}
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 py-1">
          <div className="text-xl font-bold tabular-nums text-chili">{tourMoney(row.price)}<span className="text-xs font-medium text-ink-muted">{c.perPerson}</span></div>
          <div className="text-sm font-semibold text-ink-muted">{c.forParty(tourMoney(item?.total ?? Number(row.price) * people), people)}</div>
        </div>
        {chosen && item && <TourOptions row={row} item={item} people={people} lang={lang} onChange={onOptions} />}
        {!chosen && !row.payment?.online && <p className="text-xs text-lantern">{lang === 'vi' ? 'Tour chưa hỗ trợ thanh toán chung.' : 'Combined checkout unavailable.'}</p>}
        {!enough && !chosen && <p className="text-xs text-lantern">{c.notEnough(row.available)}</p>}
        {clashes && enough && <p className="text-xs text-lantern">{c.replaces}</p>}
        <div className="flex gap-2 sm:max-w-md">
          <button type="button" onClick={onDetails} className="flex-1 rounded-full border-[1.5px] border-line-strong min-h-11 px-2 py-2 text-sm font-semibold hover:border-chili hover:text-chili">{c.details}</button>
          <button
            type="button"
            onClick={onChoose}
            disabled={!chosen && (!enough || !row.payment?.online)}
            aria-pressed={chosen}
            className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full min-h-11 px-2 py-2 text-sm font-semibold disabled:opacity-50 ${chosen ? 'bg-herb text-herb-ink' : 'bg-chili text-chili-ink'}`}
          >
            {chosen ? <Check size={13} /> : <Plus size={13} />}{chosen ? (lang === 'vi' ? 'Bỏ chọn' : 'Remove tour') : c.choose}
          </button>
        </div>
      </div>
    </article>
  )
}

function TourOptions({ row, item, people, lang, onChange }) {
  const { adults, children, infants, lodging, singles } = item.args
  const { lodgingOptions } = pricingOf(row)
  const vi = lang === 'vi'
  const field = 'mt-1 block min-h-11 w-full rounded-lg border border-line bg-surface px-2'
  function count(label, value, max, update) {
    return <label>{label}
      <select className={field} value={value} onChange={event => update(Number(event.target.value))}>
        {Array.from({ length: max + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  }
  function changeGuests(kids, babies) {
    const adults = people - kids - babies
    onChange({ adults, children: kids, infants: babies, singleRooms: Math.min(singles, adults) })
  }
  return <div className="space-y-2 rounded-xl bg-paper-2 p-3 text-sm">
    <p className="font-semibold text-herb">{vi ? 'Đã thêm vào giỏ' : 'In cart'} · {adults} {vi ? 'người lớn' : 'adult(s)'}</p>
    {people > 1 && <div className="grid grid-cols-2 gap-2">
      {count(vi ? 'Trẻ em' : 'Children', children, people - infants - Math.max(1, infants), n => changeGuests(n, infants))}
      {count(vi ? 'Em bé' : 'Infants', infants, Math.floor((people - children) / 2), n => changeGuests(children, n))}
    </div>}
    {lodgingOptions.length > 0 && <>
      <label className="block">{vi ? 'Hạng phòng' : 'Accommodation'}
        <select className={field} value={lodging ?? 0} onChange={event => onChange({ lodging: Number(event.target.value) })}>
          {lodgingOptions.map((option, index) => <option key={index} value={index}>{option.name}</option>)}
        </select>
      </label>
      {count(vi ? 'Phòng đơn' : 'Single rooms', singles, adults, n => onChange({ singleRooms: n }))}
    </>}
  </div>
}
