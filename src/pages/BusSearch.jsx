import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, ArrowSquareOut, ArrowsLeftRight, Bus, Clock, MagnifyingGlass, MapPin, Warning } from '@phosphor-icons/react'
import { GROUND_STOPS, groundSearchUrl, openBesideUs } from '../lib/gettingThere.js'
import { busDate, busDuration, busError, busMoney, busRoutePairs, busTime, searchBusTrips } from '../lib/bus.js'
import { VEHICLE_KINDS } from '../lib/busLayout.js'
import Spinner from '../components/ui/Spinner.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import BusSimulationNotice, { SimulationBadge } from '../components/bus/BusSimulationNotice.jsx'
import { usePageMeta } from '../hooks/usePageMeta.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const C = {
  vi: {
    eyebrow: 'Vé xe khách', title: 'Đặt vé xe, chọn ghế ngay trên FoodTrip',
    sub: 'Vé của các nhà xe đối tác FoodTrip: xem sơ đồ ghế, giữ chỗ, trả qua QR hoặc trả nhà xe khi lên xe.',
    from: 'Điểm đi', to: 'Điểm đến', date: 'Ngày đi', people: 'Số khách', swap: 'Đổi chiều', search: 'Tìm chuyến',
    pick: 'Chọn điểm', results: (n) => `${n} chuyến`, none: 'Chưa có nhà xe đối tác chạy tuyến này ngày này',
    noneBody: 'Bạn có thể xem các nhà xe khác trên 12Go, hoặc chọn ngày khác.', other: 'Xem nhà xe khác trên 12Go',
    seatsLeft: (n) => (n ? `Còn ${n} ghế` : 'Hết ghế'), choose: 'Chọn ghế', soldOut: 'Hết vé',
    popular: 'Tuyến đang mở bán', fromPrice: (p) => `từ ${p}`, pickup: 'Đón', dropoff: 'Trả',
    payOnline: 'Trả QR', payDirect: 'Trả nhà xe', error: 'Chưa tải được danh sách chuyến.', retry: 'Thử lại',
    fallback: 'Bạn có thể thử lại hoặc tìm chuyến trên 12Go. Việc đặt vé và thanh toán sẽ thực hiện trên trang đối tác.',
    groupLimit: '12Go hỗ trợ tối đa 9 khách mỗi lượt tìm. Với nhóm 10 người, hãy liên hệ nhà xe để xác nhận đủ chỗ.',
  },
  en: {
    eyebrow: 'Bus tickets', title: 'Book a bus and pick your seat on FoodTrip',
    sub: 'Tickets from FoodTrip partner operators: see the seat map, hold seats, pay by QR or to the operator on boarding.',
    from: 'From', to: 'To', date: 'Date', people: 'Passengers', swap: 'Swap', search: 'Search',
    pick: 'Choose a stop', results: (n) => `${n} departures`, none: 'No partner operator runs this route on this day yet',
    noneBody: 'You can look at other operators on 12Go, or try another day.', other: 'Other operators on 12Go',
    seatsLeft: (n) => (n ? `${n} seats left` : 'Sold out'), choose: 'Pick seats', soldOut: 'Sold out',
    popular: 'Routes on sale', fromPrice: (p) => `from ${p}`, pickup: 'Pick-up', dropoff: 'Drop-off',
    payOnline: 'QR', payDirect: 'Pay operator', error: 'Could not load departures.', retry: 'Retry',
    fallback: 'Retry or search on 12Go. Booking and payment take place on the partner website.',
    groupLimit: '12Go supports up to 9 passengers per search. For a group of 10, contact the operator to confirm availability.',
  },
}

function todayIso() {
  const d = new Date(Date.now() + 7 * 3600e3)
  return d.toISOString().slice(0, 10)
}

const STOPS = [...GROUND_STOPS].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
const field = 'mt-1.5 w-full rounded-xl border-[1.5px] border-line-strong bg-surface px-3.5 py-2.5 font-body text-md normal-case tracking-normal text-ink outline-none focus:border-chili'
const label = 'block font-utility text-micro uppercase tracking-wide text-ink-faint'
let historyRevision = 0
const subscribeHistory = (notify) => {
  const pop = () => { historyRevision += 1; notify() }
  window.addEventListener('popstate', pop)
  return () => window.removeEventListener('popstate', pop)
}
const browserQuery = () => `${historyRevision}:${window.location.search}`

/** Bus departures from FoodTrip's partner operators between two stops on a day. */
export default function BusSearch() {
  const [routeParams, setParams] = useSearchParams()
  // POP can reach the browser before the router's deferred transition commits.
  // Read the native URL for queries, while router updates still drive PUSH.
  const snapshot = useSyncExternalStore(subscribeHistory, browserQuery, () => `0:?${routeParams}`)
  const search = snapshot.slice(snapshot.indexOf(':') + 1)
  const params = useMemo(() => new URLSearchParams(search), [search])
  // A submitted URL is the source of truth; draft edits stay local until submit.
  // Count POPs too: a fast Back may return to the same rendered URL before a
  // pending PUSH commits. It still needs to discard edits from that submission.
  return <SearchForQuery key={snapshot} params={params} setParams={setParams} />
}

function SearchForQuery({ params, setParams }) {
  const { lang } = useLanguage()
  const c = C[lang]
  usePageMeta({ title: c.eyebrow })
  const [form, setForm] = useState({
    from: params.get('from') ?? '', to: params.get('to') ?? '',
    date: params.get('date') ?? todayIso(), people: Math.min(10, Math.max(1, Number(params.get('people')) || 1)),
  })
  const [state, setState] = useState({ status: 'idle', trips: [] })
  const [pairs, setPairs] = useState([])
  const [attempt, setAttempt] = useState(0)
  const query = useMemo(() => ({ from: params.get('from'), to: params.get('to'), date: params.get('date'), people: Math.min(10, Math.max(1, Number(params.get('people')) || 1)), operator: params.get('operator') }), [params])

  useEffect(() => { busRoutePairs().then(setPairs).catch(() => setPairs([])) }, [])
  useEffect(() => {
    if (!query.from || !query.to || !query.date) return
    let live = true
    setState({ status: 'loading', trips: [] })
    searchBusTrips(query.from, query.to, query.date)
      .then((trips) => live && setState({ status: 'ready', trips: query.operator ? trips.filter((t) => t.operator.id === query.operator) : trips }))
      .catch((error) => live && setState({ status: 'error', trips: [], error }))
    return () => { live = false }
  }, [query, attempt])

  function submit(event) {
    event?.preventDefault()
    if (!form.from || !form.to || form.from === form.to) return
    setAttempt((n) => n + 1)
    setParams({ from: form.from, to: form.to, date: form.date, people: String(form.people), ...(query.operator ? { operator: query.operator } : {}) })
  }
  const nameOf = (slug) => STOPS.find((s) => s.slug === slug)?.name ?? slug
  const otherUrl = query.from && query.to ? groundSearchUrl({ from: query.from, to: query.to, date: query.date, people: query.people, lang }) : null
  const partnerLink = otherUrl && (
    <div>
      <a href={otherUrl} target="_blank" rel="noopener noreferrer sponsored" onClick={(e) => { if (openBesideUs(otherUrl)) e.preventDefault() }}
        className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-line-strong px-5 py-2.5 font-utility text-sm font-semibold hover:border-chili">
        {c.other} <ArrowSquareOut size={14} />
      </a>
      {query.people > 9 && <p className="mt-3 max-w-[50ch] text-sm text-ink-muted">{c.groupLimit}</p>}
    </div>
  )

  return (
    <div className="stagger-in mx-auto max-w-[980px] px-5 py-10 md:px-8 md:py-14">
      <span className="eyebrow eyebrow-tick">{c.eyebrow}</span>
      <h1 className="mt-3 text-3xl font-bold leading-[1.15] md:text-4xl">{c.title}</h1>
      <p className="mt-2 max-w-[60ch] text-ink-muted">{c.sub}</p>
      <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-chili"><Link to="/bus/operators" className="underline">{lang === 'vi' ? 'Khám phá các nhà xe' : 'Explore operators'}</Link><Link to="/hop-tac/nha-xe" className="underline">{lang === 'vi' ? 'Nhà xe đăng ký hợp tác' : 'Become a bus partner'}</Link></div>
      {state.trips.some((trip) => trip.operator.is_simulated) && <BusSimulationNotice lang={lang} />}

      <form onSubmit={submit} className="mt-7 grid gap-3 rounded-2xl border border-line-strong bg-surface p-4 shadow-soft sm:p-5 md:grid-cols-[1fr_auto_1fr_170px_110px_auto] md:items-end">
        <label className={label}>{c.from}
          <select required value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} className={field}>
            <option value="">{c.pick}</option>
            {STOPS.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </select>
        </label>
        <button type="button" aria-label={c.swap} onClick={() => setForm({ ...form, from: form.to, to: form.from })}
          className="mx-auto grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-line-strong hover:border-chili"><ArrowsLeftRight size={16} /></button>
        <label className={label}>{c.to}
          <select required value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} className={field}>
            <option value="">{c.pick}</option>
            {STOPS.filter((s) => s.slug !== form.from).map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </select>
        </label>
        <label className={label}>{c.date}
          <input type="date" required min={todayIso()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={field} />
        </label>
        <label className={label}>{c.people}
          <input type="number" min={1} max={10} value={form.people} onChange={(e) => setForm({ ...form, people: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} className={field} />
        </label>
        <button type="submit" className="press inline-flex h-[46px] items-center justify-center gap-2 rounded-full bg-chili px-5 font-utility text-md font-semibold text-chili-ink">
          <MagnifyingGlass size={16} /> {c.search}
        </button>
      </form>

      <section className="mt-8" aria-live="polite">
        {query.operator && <div className="mb-4 flex flex-wrap items-center gap-3 text-sm"><p>{lang === 'vi' ? 'Đang xem chuyến của nhà xe đã chọn.' : 'Showing departures from the selected operator.'}</p><button type="button" className="text-chili underline" onClick={() => { const next = new URLSearchParams(params); next.delete('operator'); setParams(next) }}>{lang === 'vi' ? 'Xem tất cả nhà xe' : 'Show all operators'}</button></div>}
        {state.status === 'loading' && <Spinner label="…" />}
        {state.status === 'error' && <EmptyState icon={Warning} title={c.error} body={`${busError(state.error, lang)} ${c.fallback}`} action={
          <div className="flex flex-wrap items-start justify-center gap-3">
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{c.retry}</button>
            {partnerLink}
          </div>
        } />}
        {state.status === 'ready' && state.trips.length === 0 && (
          <EmptyState icon={Bus} title={c.none} body={c.noneBody} action={partnerLink} />
        )}
        {state.status === 'ready' && state.trips.length > 0 && (
          <>
            <h2 className="mb-3 font-bold">{nameOf(query.from)} → {nameOf(query.to)} · {busDate(`${query.date}T12:00:00+07:00`, lang)} · {c.results(state.trips.length)}</h2>
            <ul className="grid gap-3">
              {state.trips.map((trip) => <TripRow key={trip.id} trip={trip} people={query.people} operator={query.operator} c={c} lang={lang} />)}
            </ul>
          </>
        )}
        {state.status === 'idle' && pairs.length > 0 && (
          <>
            <h2 className="mb-3 font-bold">{c.popular}</h2>
            <div className="flex flex-wrap gap-2">
              {pairs.map((p) => (
                <button key={`${p.from_stop}-${p.to_stop}`} type="button"
                  onClick={() => { setForm({ ...form, from: p.from_stop, to: p.to_stop }); setParams({ from: p.from_stop, to: p.to_stop, date: form.date, people: String(form.people) }) }}
                  className="rounded-full border-[1.5px] border-line-strong px-4 py-2 font-utility text-sm hover:border-chili">
                  {p.from_name} → {p.to_name} <span className="text-ink-muted">· {c.fromPrice(busMoney(p.from_price))}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function TripRow({ trip, people, operator, c, lang }) {
  const full = trip.seats_left < people
  return (
    <li className="grid gap-3 rounded-2xl border border-line bg-surface p-4 shadow-soft sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-display text-2xl font-bold tabular">{busTime(trip.departs_at, lang)}</span>
          <ArrowRight size={14} className="text-ink-faint" />
          <span className="font-display text-xl font-bold tabular text-ink-muted">{busTime(trip.arrives_at, lang)}</span>
          <span className="flex items-center gap-1 font-utility text-2xs text-ink-faint"><Clock size={12} /> {busDuration(trip.route.duration_minutes, lang)}</span>
        </div>
        <p className="mt-1 font-semibold"><Link to={`/bus/operators/${trip.operator.id}`} className="hover:text-chili hover:underline">{trip.operator.name}</Link> <span className="font-normal text-ink-muted">· {trip.vehicle.name} · {VEHICLE_KINDS[trip.vehicle.kind]?.[lang]}</span></p>
        {trip.operator.is_simulated && <div className="mt-2"><SimulationBadge lang={lang} /></div>}
        <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-muted"><MapPin size={14} className="mt-0.5 shrink-0" /> {c.pickup}: {trip.route.pickup} · {c.dropoff}: {trip.route.dropoff}</p>
        <div className="mt-2 flex flex-wrap gap-1.5 font-utility text-2xs">
          {trip.operator.is_simulated ? <span className="rounded-full bg-paper-2 px-2 py-0.5">{lang === 'vi' ? 'Không thu tiền thật' : 'No real payment'}</span> : <>
            {trip.payment.online && <span className="rounded-full bg-paper-2 px-2 py-0.5">{c.payOnline}</span>}
            {trip.payment.direct && <span className="rounded-full bg-paper-2 px-2 py-0.5">{c.payDirect}</span>}
          </>}
          <span className={`rounded-full px-2 py-0.5 ${trip.seats_left ? 'bg-herb/15 text-herb' : 'bg-line text-ink-faint'}`}>{c.seatsLeft(trip.seats_left)}</span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
        <span className="font-utility text-lg font-bold text-chili">{busMoney(trip.price)}</span>
        {full
          ? <span className="rounded-full bg-line px-5 py-2.5 font-utility text-sm font-semibold text-ink-faint">{c.soldOut}</span>
          : <Link to={`/bus/trip/${trip.id}?people=${people}${operator ? `&operator=${encodeURIComponent(operator)}` : ''}`} className="press rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{c.choose}</Link>}
      </div>
    </li>
  )
}
