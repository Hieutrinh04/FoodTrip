import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowsLeftRight, Bus, Clock, MagnifyingGlass, MapPin, Warning } from '@phosphor-icons/react'
import { useTicketSearchParams } from '../hooks/useTicketSearchParams.js'
import { GROUND_STOPS } from '../lib/gettingThere.js'
import { busDate, busDuration, busError, busMoney, busRoutePairs, busTime, searchBusTrips } from '../lib/bus.js'
import { VEHICLE_KINDS } from '../lib/busLayout.js'
import Spinner from '../components/ui/Spinner.jsx'
import TransportTabs from '../components/booking/TransportTabs.jsx'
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
    noneBody: 'Chọn ngày khác hoặc tuyến khác để tìm chuyến của nhà xe FoodTrip.',
    seatsLeft: (n) => (n ? `Còn ${n} ghế` : 'Hết ghế'), choose: 'Chọn ghế', soldOut: 'Hết vé',
    popular: 'Tuyến đang mở bán', fromPrice: (p) => `từ ${p}`, pickup: 'Đón', dropoff: 'Trả',
    payOnline: 'Trả QR', payDirect: 'Trả nhà xe', error: 'Chưa tải được danh sách chuyến.', retry: 'Thử lại',
    fallback: 'Các lựa chọn tìm kiếm vẫn được giữ. Hãy thử tải lại danh sách chuyến.',
    sort: 'Sắp xếp', earliest: 'Giờ khởi hành', cheapest: 'Giá thấp nhất', fastest: 'Thời gian ngắn nhất',
    kind: 'Loại xe', allKinds: 'Tất cả loại xe', noMatch: 'Không có chuyến phù hợp với bộ lọc.', clear: 'Bỏ bộ lọc',
    summary: 'Thông tin tìm vé', perPerson: '/khách', group: 'Hành khách', estimate: 'Tổng tham khảo từ',
    estimateNote: 'Giá cho cả nhóm theo chuyến rẻ nhất còn đủ chỗ đang hiển thị. Chọn chuyến và ghế để xem số tiền chính xác.',
    guide: 'Đặt vé ngay trên FoodTrip', steps: ['Chọn chuyến phù hợp', 'Chọn ghế và nhập hành khách', 'Giữ vé, thanh toán và nhận vé'],
    idle: 'Chọn điểm đi, điểm đến và ngày đi để xem chuyến của các nhà xe FoodTrip.',
  },
  en: {
    eyebrow: 'Bus tickets', title: 'Book a bus and pick your seat on FoodTrip',
    sub: 'Tickets from FoodTrip partner operators: see the seat map, hold seats, pay by QR or to the operator on boarding.',
    from: 'From', to: 'To', date: 'Date', people: 'Passengers', swap: 'Swap', search: 'Search',
    pick: 'Choose a stop', results: (n) => `${n} departures`, none: 'No partner operator runs this route on this day yet',
    noneBody: 'Choose another day or route to find FoodTrip partner departures.',
    seatsLeft: (n) => (n ? `${n} seats left` : 'Sold out'), choose: 'Pick seats', soldOut: 'Sold out',
    popular: 'Routes on sale', fromPrice: (p) => `from ${p}`, pickup: 'Pick-up', dropoff: 'Drop-off',
    payOnline: 'QR', payDirect: 'Pay operator', error: 'Could not load departures.', retry: 'Retry',
    fallback: 'Your search is preserved. Retry loading departures.',
    sort: 'Sort', earliest: 'Departure time', cheapest: 'Lowest fare', fastest: 'Shortest duration',
    kind: 'Coach type', allKinds: 'All coach types', noMatch: 'No departures match these filters.', clear: 'Clear filters',
    summary: 'Search details', perPerson: '/passenger', group: 'Passengers', estimate: 'Estimated party total from',
    estimateNote: 'Based on the lowest displayed fare with enough seats for your party. Choose a departure and seats for the exact total.',
    guide: 'Book on FoodTrip', steps: ['Choose a departure', 'Pick seats and enter passengers', 'Hold, pay and receive your ticket'],
    idle: 'Choose your stops and travel date to see FoodTrip partner departures.',
  },
}

function todayIso() {
  const d = new Date(Date.now() + 7 * 3600e3)
  return d.toISOString().slice(0, 10)
}

const STOPS = [...GROUND_STOPS].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
const field = 'mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper px-3 py-2.5 text-ink outline-none focus:border-chili'
const label = 'block min-w-0 text-sm font-semibold'
let historyRevision = 0
const subscribeHistory = (notify) => {
  const pop = () => { historyRevision += 1; notify() }
  window.addEventListener('popstate', pop)
  return () => window.removeEventListener('popstate', pop)
}
const browserQuery = () => `${historyRevision}:${window.location.search}`

/** Bus departures from FoodTrip's partner operators between two stops on a day. */
export default function BusSearch() {
  const [routeParams, setParams] = useTicketSearchParams('bus')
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
  const [sort, setSort] = useState('time')
  const [kind, setKind] = useState('all')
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
  const visibleTrips = useMemo(() => state.trips.filter(trip => kind === 'all' || trip.vehicle.kind === kind).sort((a, b) => {
    const byTime = Date.parse(a.departs_at) - Date.parse(b.departs_at)
    return sort === 'price' ? a.price - b.price || byTime : sort === 'duration' ? a.route.duration_minutes - b.route.duration_minutes || byTime : byTime
  }), [state.trips, sort, kind])
  const availableTrips = visibleTrips.filter(trip => trip.seats_left >= query.people)
  const lowestFare = availableTrips.length ? Math.min(...availableTrips.map(trip => trip.price)) : null

  return (
    <div className="mx-auto max-w-[1120px] px-5 py-10 md:px-8">
      <TransportTabs lang={lang} draft={{ ...form, operator: query.operator }} />
      <span className="eyebrow">{c.eyebrow}</span>
      <h1 className="mb-3 mt-3 text-3xl font-bold md:text-4xl">{c.title}</h1>
      <p className="mt-2 max-w-[60ch] text-ink-muted">{c.sub}</p>
      <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-chili"><Link to="/bus/operators" className="underline">{lang === 'vi' ? 'Khám phá các nhà xe' : 'Explore operators'}</Link><Link to="/hop-tac/nha-xe" className="underline">{lang === 'vi' ? 'Nhà xe đăng ký hợp tác' : 'Become a bus partner'}</Link></div>
      {state.trips.some((trip) => trip.operator.is_simulated) && <BusSimulationNotice lang={lang} />}

      <form onSubmit={submit} className="mt-6 rounded-2xl border border-line bg-surface p-4 shadow-soft sm:p-5" aria-label={lang === 'vi' ? 'Tìm vé xe khách' : 'Bus search'}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr_150px_100px] lg:items-end">
        <label className={label}>{c.from}
          <select required value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} className={field}>
            <option value="">{c.pick}</option>
            {STOPS.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </select>
        </label>
        <button type="button" aria-label={c.swap} onClick={() => setForm({ ...form, from: form.to, to: form.from })}
          className="mx-auto grid h-11 w-11 place-items-center rounded-full border border-line-strong hover:border-chili"><ArrowsLeftRight size={18} /></button>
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
        </div>
        <button type="submit" disabled={!form.from || !form.to || form.from === form.to} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink disabled:opacity-50">
          <MagnifyingGlass size={18} /> {c.search}
        </button>
      </form>

      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0" aria-live="polite">
        {query.operator && <div className="mb-4 flex flex-wrap items-center gap-3 text-sm"><p>{lang === 'vi' ? 'Đang xem chuyến của nhà xe đã chọn.' : 'Showing departures from the selected operator.'}</p><button type="button" className="text-chili underline" onClick={() => { const next = new URLSearchParams(params); next.delete('operator'); setParams(next) }}>{lang === 'vi' ? 'Xem tất cả nhà xe' : 'Show all operators'}</button></div>}
        {state.status === 'loading' && <Spinner label="…" />}
        {state.status === 'error' && <EmptyState icon={Warning} title={c.error} body={`${busError(state.error, lang)} ${c.fallback}`} action={
          <div className="flex flex-wrap items-start justify-center gap-3">
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{c.retry}</button>
          </div>
        } />}
        {state.status === 'ready' && state.trips.length === 0 && (
          <EmptyState icon={Bus} title={c.none} body={c.noneBody}  />
        )}
        {state.status === 'ready' && state.trips.length > 0 && (
          <>
            <h2 className="mb-3 font-bold">{nameOf(query.from)} → {nameOf(query.to)} · {busDate(`${query.date}T12:00:00+07:00`, lang)} · {c.results(visibleTrips.length)}</h2>
            <div className="mb-4 flex flex-wrap gap-3">
              <label className="text-sm">{c.sort}<select value={sort} onChange={e => setSort(e.target.value)} className="ml-2 min-h-11 rounded-full border border-line-strong bg-surface px-3 py-2"><option value="time">{c.earliest}</option><option value="price">{c.cheapest}</option><option value="duration">{c.fastest}</option></select></label>
              <label className="text-sm">{c.kind}<select value={kind} onChange={e => setKind(e.target.value)} className="ml-2 min-h-11 rounded-full border border-line-strong bg-surface px-3 py-2"><option value="all">{c.allKinds}</option>{Object.entries(VEHICLE_KINDS).filter(([key]) => state.trips.some(trip => trip.vehicle.kind === key)).map(([key, names]) => <option key={key} value={key}>{names[lang]}</option>)}</select></label>
            </div>
            {!visibleTrips.length && <div className="rounded-xl border border-line p-5"><p>{c.noMatch}</p><button type="button" onClick={() => setKind('all')} className="mt-2 text-chili underline">{c.clear}</button></div>}
            <ul className="grid gap-3" data-testid="bus-results">
              {visibleTrips.map((trip) => <TripRow key={trip.id} trip={trip} people={query.people} operator={query.operator} c={c} lang={lang} />)}
            </ul>
          </>
        )}
        {state.status === 'idle' && <p className="mb-4 text-sm text-ink-muted">{c.idle}</p>}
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
      <aside aria-label={c.summary} className="min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-soft lg:sticky lg:top-24">
        <h2 className="mb-4 text-lg font-bold">{c.summary}</h2>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
          <dt className="text-ink-muted">{c.from}</dt><dd className="text-right font-semibold">{query.from ? nameOf(query.from) : '—'}</dd>
          <dt className="text-ink-muted">{c.to}</dt><dd className="text-right font-semibold">{query.to ? nameOf(query.to) : '—'}</dd>
          <dt className="text-ink-muted">{c.date}</dt><dd className="text-right font-semibold">{query.date ? busDate(`${query.date}T12:00:00+07:00`, lang) : '—'}</dd>
          <dt className="text-ink-muted">{c.group}</dt><dd className="text-right font-semibold">{query.people}</dd>
        </dl>
        {state.status === 'ready' && lowestFare !== null && <div className="mt-4 border-t border-line pt-4"><p className="text-sm text-ink-muted">{c.estimate}</p><p className="mt-1 text-2xl font-bold text-chili">{busMoney(lowestFare * query.people)}</p><p className="mt-2 text-xs text-ink-muted">{c.estimateNote}</p></div>}
        <h3 className="mt-5 border-t border-line pt-4 font-semibold">{c.guide}</h3>
        <ol className="mt-3 grid gap-3 text-sm text-ink-muted">{c.steps.map((step, index) => <li key={step} className="flex items-start gap-2"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-chili/10 text-xs font-bold text-chili">{index + 1}</span><span>{step}</span></li>)}</ol>
      </aside>
      </div>
    </div>
  )
}

function TripRow({ trip, people, operator, c, lang }) {
  const full = trip.seats_left < people
  return (
    <li className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-soft" data-testid="bus-departure">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <Bus size={18} className="shrink-0" />
        <Link to={`/bus/operators/${trip.operator.id}`} className="hover:text-chili hover:underline">{trip.operator.name}</Link>
        <span className={`ml-auto rounded-full px-2.5 py-1 text-xs ${full ? 'bg-line text-ink-faint' : 'bg-herb/15 text-herb'}`}>{c.seatsLeft(trip.seats_left)}</span>
      </div>
      {trip.operator.is_simulated && <div className="mt-2"><SimulationBadge lang={lang} /></div>}
      <div className="my-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xl font-bold tabular">{busTime(trip.departs_at, lang)}<ArrowRight size={16} className="text-ink-faint" />{busTime(trip.arrives_at, lang)}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-muted"><Clock size={14} />{busDuration(trip.route.duration_minutes, lang)}</p>
        </div>
        <p className="font-bold text-chili">{busMoney(trip.price)}<span className="block text-xs font-normal text-ink-muted">{c.perPerson}</span></p>
      </div>
      <div className="grid gap-1 text-sm text-ink-muted">
        <p className="flex items-start gap-1.5"><MapPin size={14} className="mt-0.5 shrink-0 text-chili" /><span>{c.pickup}: {trip.route.pickup}</span></p>
        <p className="flex items-start gap-1.5"><MapPin size={14} className="mt-0.5 shrink-0" /><span>{c.dropoff}: {trip.route.dropoff}</span></p>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">{trip.vehicle.name} · {VEHICLE_KINDS[trip.vehicle.kind]?.[lang]}</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {trip.operator.is_simulated ? <span className="rounded-full bg-paper-2 px-2 py-1">{lang === 'vi' ? 'Không thu tiền thật' : 'No real payment'}</span> : <>
              {trip.payment.online && <span className="rounded-full bg-paper-2 px-2 py-1">{c.payOnline}</span>}
              {trip.payment.direct && <span className="rounded-full bg-paper-2 px-2 py-1">{c.payDirect}</span>}
            </>}
          </div>
        </div>
        {full
          ? <span className="rounded-full bg-line px-5 py-2.5 font-utility text-sm font-semibold text-ink-faint">{c.soldOut}</span>
          : <Link to={`/bus/trip/${trip.id}?people=${people}${operator ? `&operator=${encodeURIComponent(operator)}` : ''}`} className="inline-flex min-h-11 items-center rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{c.choose}</Link>}
      </div>
    </li>
  )
}
