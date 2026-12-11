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
    oneWay: 'Một chiều', roundTrip: 'Khứ hồi', backDate: 'Ngày về', outbound: 'Lượt đi', inbound: 'Lượt về',
    roundPolicy: 'Chọn chuyến và ghế cho cả hai lượt, giữ chỗ cùng lúc và thanh toán chung một mã QR. Chuyến về phải khởi hành sau khi chuyến đi đến nơi; cả hai chuyến cần hỗ trợ QR và cùng là chuyến thật hoặc giả lập.',
    roundEstimate: 'Tổng tham khảo hai lượt từ', roundEstimateNote: 'Giá tham khảo khi chưa chọn đủ hai chuyến. Chọn hai lượt để xem tổng, chọn ghế và thanh toán chung một lần.',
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
    oneWay: 'One way', roundTrip: 'Round trip', backDate: 'Return date', outbound: 'Outbound', inbound: 'Return',
    roundPolicy: 'Choose departures and seats on both legs, hold them together and pay with one QR code. Both must support online payment and use the same real or simulated mode; the return must follow outbound arrival.',
    roundEstimate: 'Estimated round-trip total from', roundEstimateNote: 'Indicative fares before choosing both departures. Select both legs for the total, seats and a single payment.',
    idle: 'Choose your stops and travel date to see FoodTrip partner departures.',
  },
}

function todayIso() {
  const d = new Date(Date.now() + 7 * 3600e3)
  return d.toISOString().slice(0, 10)
}
const lastDemoDate=()=>new Date(Date.now()+7*3600e3+365*86400e3).toISOString().slice(0,10)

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
    date: params.get('date') ?? todayIso(), back: params.get('back') || '', people: Math.min(10, Math.max(1, Number(params.get('people')) || 1)),
  })
  const [roundTrip, setRoundTrip] = useState(!!params.get('back'))
  const [state, setState] = useState({ status: 'idle', trips: [], returns: [], backStatus: 'idle' })
  const [pairs, setPairs] = useState([])
  const [attempt, setAttempt] = useState(0)
  const [sort, setSort] = useState('time')
  const [kind, setKind] = useState('all')
  const [selected, setSelected] = useState({ out: null, back: null })
  const query = useMemo(() => ({ from: params.get('from'), to: params.get('to'), date: params.get('date'), back: params.get('back') || '', people: Math.min(10, Math.max(1, Number(params.get('people')) || 1)), operator: params.get('operator') }), [params])

  useEffect(() => { busRoutePairs().then(setPairs).catch(() => setPairs([])) }, [])
  useEffect(() => {
    if (!query.from || !query.to || !query.date) return
    let live = true
    setState({ status: 'loading', trips: [], returns: [], backStatus: query.back ? 'loading' : 'idle' })
    const filter = trips => query.operator ? trips.filter(t => t.operator.id === query.operator) : trips
    searchBusTrips(query.from, query.to, query.date)
      .then(trips => { if (live) setState(s => ({ ...s, status: 'ready', trips: filter(trips) })) })
      .catch(error => { if (live) setState(s => ({ ...s, status: 'error', error })) })
    if (query.back) searchBusTrips(query.to, query.from, query.back)
      .then(trips => { if (live) setState(s => ({ ...s, backStatus: 'ready', returns: filter(trips) })) })
      .catch(backError => { if (live) setState(s => ({ ...s, backStatus: 'error', backError })) })
    return () => { live = false }
  }, [query, attempt])

  function submit(event) {
    event?.preventDefault()
    if (!form.from || !form.to || form.from === form.to || (roundTrip && (!form.back || form.back < form.date))) return
    setAttempt((n) => n + 1)
    setParams({ from: form.from, to: form.to, date: form.date, ...(roundTrip ? { back: form.back } : {}), people: String(form.people), ...(query.operator ? { operator: query.operator } : {}) })
  }
  const nameOf = (slug) => STOPS.find((s) => s.slug === slug)?.name ?? slug
  const filtered = trips => trips.filter(trip => kind === 'all' || trip.vehicle.kind === kind).sort((a, b) => {
    const byTime = Date.parse(a.departs_at) - Date.parse(b.departs_at)
    return sort === 'price' ? a.price - b.price || byTime : sort === 'duration' ? a.route.duration_minutes - b.route.duration_minutes || byTime : byTime
  })
  const visibleTrips = filtered(state.trips), visibleReturns = filtered(state.returns)
  const fare = trips => { const available = trips.filter(t => t.seats_left >= query.people); return available.length ? Math.min(...available.map(t => t.price)) : null }
  const outFare = fare(visibleTrips), backFare = fare(visibleReturns)
  const lowestFare = outFare !== null && (!query.back || backFare !== null) ? outFare + (query.back ? backFare : 0) : null
  const allTrips = [...state.trips, ...state.returns]
  const chosenOut = state.trips.find(t => t.id === selected.out)
  const chosenBack = state.returns.find(t => t.id === selected.back)
  const canCombine = chosenOut && chosenBack && chosenOut.payment.online && chosenBack.payment.online &&
    Boolean(chosenOut.operator.is_simulated) === Boolean(chosenBack.operator.is_simulated) &&
    new Date(chosenBack.departs_at) > new Date(chosenOut.arrives_at) && chosenOut.seats_left >= query.people && chosenBack.seats_left >= query.people
  const selectTrip = (direction, id) => setSelected(s => ({ ...s, [direction]: id, ...(direction === 'out' ? { back: null } : {}) }))

  return (
    <div className="mx-auto max-w-[1120px] px-5 py-10 md:px-8">
      <TransportTabs lang={lang} draft={{ ...form, back: roundTrip ? form.back : '', operator: query.operator }} />
      <span className="eyebrow">{c.eyebrow}</span>
      <h1 className="mb-3 mt-3 text-3xl font-bold md:text-4xl">{c.title}</h1>
      <p className="mt-2 max-w-[60ch] text-ink-muted">{c.sub}</p>
      <p className="mt-2 max-w-[70ch] text-sm text-ink-muted">{lang==='vi'?'Mạng nhà xe Demo phủ các điểm đi/đến trong danh sách, với lịch đặt trước tối đa 365 ngày. Giá và thời gian của tuyến Demo mang tính minh hoạ.':'Demo operators cover the listed stops with dates up to 365 days ahead. Demo fares and durations are illustrative.'}</p>
      <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-chili"><Link to="/bus/operators" className="underline">{lang === 'vi' ? 'Khám phá các nhà xe' : 'Explore operators'}</Link><Link to="/hop-tac/nha-xe" className="underline">{lang === 'vi' ? 'Nhà xe đăng ký hợp tác' : 'Become a bus partner'}</Link></div>
      {allTrips.some((trip) => trip.operator.is_simulated) && <BusSimulationNotice lang={lang} />}

      <form onSubmit={submit} className="mt-6 rounded-2xl border border-line bg-surface p-4 shadow-soft sm:p-5" aria-label={lang === 'vi' ? 'Tìm vé xe khách' : 'Bus search'}>
        <fieldset className="mb-4 flex flex-wrap gap-5"><legend className="sr-only">{lang === 'vi' ? 'Loại hành trình' : 'Trip type'}</legend>
          {[false, true].map(value => <label key={String(value)} className="flex min-h-11 items-center gap-2"><input type="radio" name="bus-journey" checked={roundTrip === value} onChange={() => { setRoundTrip(value); if (value && !form.back) setForm({ ...form, back: form.date }) }} />{value ? c.roundTrip : c.oneWay}</label>)}
        </fieldset>
        <div className={`grid gap-3 sm:grid-cols-2 ${roundTrip ? 'lg:grid-cols-[1fr_auto_1fr_150px_150px_100px]' : 'lg:grid-cols-[1fr_auto_1fr_150px_100px]'} lg:items-end`}>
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
          <input type="date" required min={todayIso()} max={lastDemoDate()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value, back: form.back && form.back < e.target.value ? e.target.value : form.back })} className={field} />
        </label>
        {roundTrip && <label className={label}>{c.backDate}<input required type="date" min={form.date} max={lastDemoDate()} value={form.back} onChange={e => setForm({ ...form, back: e.target.value })} className={field} /></label>}
        <label className={label}>{c.people}
          <input type="number" min={1} max={10} value={form.people} onChange={(e) => setForm({ ...form, people: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} className={field} />
        </label>
        </div>
        <button type="submit" disabled={!form.from || !form.to || form.from === form.to} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink disabled:opacity-50">
          <MagnifyingGlass size={18} /> {c.search}
        </button>
        {roundTrip && <p className="mt-3 text-sm text-ink-muted">{c.roundPolicy}</p>}
      </form>

      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0" aria-live="polite">
        {query.operator && <div className="mb-4 flex flex-wrap items-center gap-3 text-sm"><p>{lang === 'vi' ? 'Đang xem chuyến của nhà xe đã chọn.' : 'Showing departures from the selected operator.'}</p><button type="button" className="text-chili underline" onClick={() => { const next = new URLSearchParams(params); next.delete('operator'); setParams(next) }}>{lang === 'vi' ? 'Xem tất cả nhà xe' : 'Show all operators'}</button></div>}
        {allTrips.length > 0 && <div className="mb-4 flex flex-wrap gap-3">
          <label className="text-sm">{c.sort}<select value={sort} onChange={e => setSort(e.target.value)} className="ml-2 min-h-11 rounded-full border border-line-strong bg-surface px-3 py-2"><option value="time">{c.earliest}</option><option value="price">{c.cheapest}</option><option value="duration">{c.fastest}</option></select></label>
          <label className="text-sm">{c.kind}<select value={kind} onChange={e => setKind(e.target.value)} className="ml-2 min-h-11 rounded-full border border-line-strong bg-surface px-3 py-2"><option value="all">{c.allKinds}</option>{Object.entries(VEHICLE_KINDS).filter(([key]) => allTrips.some(trip => trip.vehicle.kind === key)).map(([key, names]) => <option key={key} value={key}>{names[lang]}</option>)}</select></label>
        </div>}
        {state.status !== 'idle' && <section aria-label={query.back ? c.outbound : undefined}>
          {query.from && query.to && query.date && <h2 className="mb-3 font-bold">{query.back ? `${c.outbound} · ` : ''}{nameOf(query.from)} → {nameOf(query.to)} · {busDate(`${query.date}T12:00:00+07:00`, lang)}{state.status === 'ready' ? ` · ${c.results(visibleTrips.length)}` : ''}</h2>}
          <BusLeg status={state.status} error={state.error} rawTrips={state.trips} trips={visibleTrips} query={query} direction="out" selected={selected} chosenOut={chosenOut} selectTrip={selectTrip} c={c} lang={lang} retry={() => setAttempt(n => n + 1)} clear={() => setKind('all')} />
        </section>}
        {query.back && <section className="mt-7" aria-label={c.inbound}>
          <h2 className="mb-3 font-bold">{c.inbound} · {nameOf(query.to)} → {nameOf(query.from)} · {busDate(`${query.back}T12:00:00+07:00`, lang)}{state.backStatus === 'ready' ? ` · ${c.results(visibleReturns.length)}` : ''}</h2>
          <BusLeg status={state.backStatus} error={state.backError} rawTrips={state.returns} trips={visibleReturns} query={query} direction="back" selected={selected} chosenOut={chosenOut} selectTrip={selectTrip} c={c} lang={lang} retry={() => setAttempt(n => n + 1)} clear={() => setKind('all')} />
        </section>}
        {state.status === 'idle' && <p className="mb-4 text-sm text-ink-muted">{c.idle}</p>}
        {state.status === 'idle' && pairs.length > 0 && (
          <>
            <h2 className="mb-3 font-bold">{c.popular}</h2>
            <div className="flex flex-wrap gap-2">
              {pairs.map((p) => (
                <button key={`${p.from_stop}-${p.to_stop}`} type="button"
                  onClick={() => { setForm({ ...form, from: p.from_stop, to: p.to_stop }); setParams({ from: p.from_stop, to: p.to_stop, date: form.date, ...(roundTrip ? { back: form.back || form.date } : {}), people: String(form.people) }) }}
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
          {query.back && <><dt className="text-ink-muted">{c.backDate}</dt><dd className="text-right font-semibold">{busDate(`${query.back}T12:00:00+07:00`, lang)}</dd></>}
          <dt className="text-ink-muted">{c.group}</dt><dd className="text-right font-semibold">{query.people}</dd>
        </dl>
        {query.back && <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm">{lang === 'vi' ? 'Chọn đủ chuyến đi và chuyến về để chọn ghế cho cả hai lượt.' : 'Choose outbound and return departures, then pick seats on both legs.'}</p>
          {canCombine && <><p className="mt-3 font-bold text-chili">{busMoney((chosenOut.price + chosenBack.price) * query.people)}</p><Link to={`/bus/roundtrip?${new URLSearchParams({ out: chosenOut.id, back: chosenBack.id, people: String(query.people), ...(query.operator ? { operator: query.operator } : {}) })}`} className="mt-3 inline-flex min-h-11 items-center rounded-full bg-chili px-5 py-2.5 font-semibold text-chili-ink">{lang === 'vi' ? 'Chọn ghế hai lượt' : 'Pick seats for both legs'}</Link></>}
        </div>}
        {!canCombine && state.status === 'ready' && (!query.back || state.backStatus === 'ready') && lowestFare !== null && <div className="mt-4 border-t border-line pt-4"><p className="text-sm text-ink-muted">{query.back ? c.roundEstimate : c.estimate}</p><p className="mt-1 text-2xl font-bold text-chili">{busMoney(lowestFare * query.people)}</p><p className="mt-2 text-xs text-ink-muted">{query.back ? c.roundEstimateNote : c.estimateNote}</p></div>}
        <h3 className="mt-5 border-t border-line pt-4 font-semibold">{c.guide}</h3>
        <ol className="mt-3 grid gap-3 text-sm text-ink-muted">{c.steps.map((step, index) => <li key={step} className="flex items-start gap-2"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-chili/10 text-xs font-bold text-chili">{index + 1}</span><span>{step}</span></li>)}</ol>
      </aside>
      </div>
    </div>
  )
}

function BusLeg({ status, error, rawTrips, trips, query, direction, selected, chosenOut, selectTrip, c, lang, retry, clear }) {
  if (status === 'loading') return <Spinner label="…" />
  if (status === 'error') return <EmptyState icon={Warning} title={c.error} body={`${busError(error, lang)} ${c.fallback}`} action={<button type="button" onClick={retry} className="min-h-11 rounded-full bg-chili px-5 py-2.5 font-semibold text-chili-ink">{c.retry}</button>} />
  if (status !== 'ready') return null
  if (!rawTrips.length) return <EmptyState icon={Bus} title={c.none} body={c.noneBody} />
  if (!trips.length) return <div className="rounded-xl border border-line p-5"><p>{c.noMatch}</p><button type="button" onClick={clear} className="mt-2 text-chili underline">{c.clear}</button></div>
  return <ul className="grid gap-3" data-testid={direction === 'out' ? 'bus-results' : 'bus-return-results'}>{trips.map(trip => {
    const incompatible = query.back && (!trip.payment.online || (direction === 'back' && chosenOut && (new Date(trip.departs_at) <= new Date(chosenOut.arrives_at) || Boolean(trip.operator.is_simulated) !== Boolean(chosenOut.operator.is_simulated))))
    return <TripRow key={trip.id} trip={trip} people={query.people} operator={query.operator} selected={query.back && selected[direction] === trip.id} onSelect={query.back ? () => selectTrip(direction, trip.id) : null} incompatible={incompatible} c={c} lang={lang} />
  })}</ul>
}

function TripRow({ trip, people, operator, selected, onSelect, incompatible, c, lang }) {
  const full = trip.seats_left < people
  const localDay=iso=>new Date(Date.parse(iso)+7*3600e3).toISOString().slice(0,10)
  const arrivesLater=localDay(trip.arrives_at)!==localDay(trip.departs_at)
  return (
    <li className={`min-w-0 rounded-2xl border bg-surface p-4 shadow-soft ${selected ? 'border-chili' : 'border-line'}`} data-testid="bus-departure">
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
          {arrivesLater && <p className="mt-1 text-xs text-ink-muted">{lang==='vi'?'Đến nơi':'Arrives'} {busDate(trip.arrives_at,lang)}</p>}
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
        {onSelect ? <button type="button" disabled={full || incompatible} aria-pressed={Boolean(selected)} onClick={onSelect} className="min-h-11 rounded-full bg-chili px-5 py-2.5 text-sm font-semibold text-chili-ink disabled:opacity-50">{full ? c.soldOut : incompatible ? (lang === 'vi' ? 'Không thể ghép' : 'Cannot combine') : selected ? (lang === 'vi' ? 'Đã chọn' : 'Selected') : (lang === 'vi' ? 'Chọn chuyến' : 'Select departure')}</button> : full
          ? <span className="rounded-full bg-line px-5 py-2.5 font-utility text-sm font-semibold text-ink-faint">{c.soldOut}</span>
          : <Link to={`/bus/trip/${trip.id}?people=${people}${operator ? `&operator=${encodeURIComponent(operator)}` : ''}`} className="inline-flex min-h-11 items-center rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{c.choose}</Link>}
      </div>
    </li>
  )
}
