import { personalPage } from '../components/account/PersonalPage.jsx'
import {serviceDisplayName} from '../lib/serviceDisplayName.js'
import BookingProgress from '../components/booking/BookingProgress.jsx'
import {focusBookingStep} from '../lib/bookingFocus.js'
import {busPairProblem,busPairMessage} from '../lib/busPairSelection.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { draftPrefix, sessionDrafts, queryDraftKey } from '../lib/sessionDrafts.js'
import { useSessionDraftState } from '../hooks/useSessionDraftState.js'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowsLeftRight, Bus, Clock, MagnifyingGlass, MapPin, Warning } from '@phosphor-icons/react'
import { useTicketSearchParams } from '../hooks/useTicketSearchParams.js'
import { GROUND_STOPS } from '../lib/gettingThere.js'
import { busDate, busDuration, busError, busMoney, busRoutePairs, busTime, searchBusTrips } from '../lib/bus.js'
import { VEHICLE_KINDS } from '../lib/busLayout.js'
import Spinner from '../components/ui/Spinner.jsx'
import TransportTabs, { JourneyType } from '../components/booking/TransportTabs.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import BusSimulationNotice, { SimulationBadge } from '../components/bus/BusSimulationNotice.jsx'
import { usePageMeta } from '../hooks/usePageMeta.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const C = {
  vi: {
    eyebrow: 'Vé xe khách', title: 'Tìm chuyến xe',
    from: 'Điểm đi', to: 'Điểm đến', date: 'Ngày đi', people: 'Số khách', swap: 'Đổi chiều', search: 'Tìm chuyến',
    pick: 'Chọn điểm', results: (n) => `${n} chuyến`, none: 'Chưa có chuyến phù hợp',
    noneBody: 'Thử đổi ngày hoặc tuyến xe.',
    seatsLeft: (n) => (n ? `Còn ${n} ghế` : 'Hết ghế'), choose: 'Chọn ghế', soldOut: 'Hết vé',
    popular: 'Tuyến đang mở bán', fromPrice: (p) => `từ ${p}`, pickup: 'Đón', dropoff: 'Trả',
    payOnline: 'Trả QR', payDirect: 'Trả nhà xe', error: 'Chưa tải được danh sách chuyến.', retry: 'Thử lại',
    fallback: 'Các lựa chọn tìm kiếm vẫn được giữ. Hãy thử tải lại danh sách chuyến.',
    sort: 'Sắp xếp', earliest: 'Giờ khởi hành', cheapest: 'Giá thấp nhất', fastest: 'Thời gian ngắn nhất',
    kind: 'Loại xe', allKinds: 'Tất cả loại xe', noMatch: 'Không có chuyến phù hợp với bộ lọc.', clear: 'Bỏ bộ lọc',
    summary: 'Thông tin tìm vé', perPerson: '/khách', group: 'Hành khách', estimate: 'Tổng tham khảo từ',
    estimateNote: 'Giá thấp nhất cho cả nhóm. Chọn ghế để xem tổng tiền.',
    guide: 'Đặt vé ngay trên FoodTrip', steps: ['Chọn chuyến phù hợp', 'Chọn ghế và nhập hành khách', 'Tạo lịch trình và thanh toán chung'],
    backDate: 'Ngày về', outbound: 'Lượt đi', inbound: 'Lượt về',
    roundPolicy: 'Chọn ghế cho cả hai lượt. Chuyến về phải khởi hành sau khi chuyến đi đến nơi. Cả hai lượt được thanh toán chung sau khi tạo lịch trình.',
    roundEstimate: 'Tổng tham khảo hai lượt từ', roundEstimateNote: 'Giá tham khảo khi chưa chọn đủ hai chuyến. Chọn hai lượt để xem tổng, chọn ghế và thanh toán chung một lần.',
    idle: 'Chọn điểm đi, điểm đến và ngày đi để xem chuyến của các nhà xe FoodTrip.',
  },
  en: {
    eyebrow: 'Bus tickets', title: 'Find a bus',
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
    backDate: 'Return date', outbound: 'Outbound', inbound: 'Return',
    roundPolicy: 'Select seats on both legs. The return must depart after arrival. Pay together after completing your itinerary.',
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
const field = 'mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/50 px-3 py-2.5 text-base text-ink outline-none focus:border-chili focus:ring-2 focus:ring-chili/15'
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
  const params = useMemo(() => {
    const native = new URLSearchParams(search)
    return ['from', 'to', 'date', 'back', 'people', 'operator'].some(key => native.has(key)) ? native : routeParams
  }, [search, routeParams])
  // A submitted URL is the source of truth; draft edits stay local until submit.
  // Count POPs too: a fast Back may return to the same rendered URL before a
  // pending PUSH commits. It still needs to discard edits from that submission.
  return <SearchForQuery key={snapshot} params={params} setParams={setParams} />
}

function SearchForQuery({ params, setParams }) {
  const { lang } = useLanguage()
  const c = C[lang]
  usePageMeta({ title: c.eyebrow })
  const { user } = useAuth()
  const initialForm = {
    from: params.get('from') ?? '', to: params.get('to') ?? '',
    date: params.get('date') ?? todayIso(), back: params.get('back') || '', people: Math.min(10, Math.max(1, Number(params.get('people')) || 1)),
  }
  const [form, setForm] = useSessionDraftState(`bus-search:${queryDraftKey(params)}:form`, initialForm)
  const [roundTrip, setRoundTrip] = useSessionDraftState(`bus-search:${queryDraftKey(params)}:roundTrip`, !!params.get('back'))
  const [state, setState] = useState({ status: 'idle', trips: [], returns: [], backStatus: 'idle' })
  const [pairs, setPairs] = useState([])
  const [attempt, setAttempt] = useState(0)
  const [sort, setSort] = useSessionDraftState(`bus-search:${queryDraftKey(params)}:sort`, 'time')
  const [kind, setKind] = useSessionDraftState(`bus-search:${queryDraftKey(params)}:kind`, 'all')
  const [legacySelected] = useSessionDraftState(`bus-search:${queryDraftKey(params)}:selected`, { out: null, back: null })
  const selectionParams=new URLSearchParams(params);selectionParams.delete('back')
  const selectionKey=queryDraftKey(selectionParams)
  const [selected,setSelected]=useSessionDraftState(`bus-selection:${selectionKey}:selected`,()=>legacySelected)
  const [activeLeg,setActiveLeg]=useSessionDraftState(`bus-selection:${selectionKey}:leg`,'out')
  const [focusTarget,setFocusTarget]=useState(null)
  const query = useMemo(() => ({ from: params.get('from'), to: params.get('to'), date: params.get('date'), back: params.get('back') || '', people: Math.min(10, Math.max(1, Number(params.get('people')) || 1)), operator: params.get('operator'), source: params.get('source') }), [params])
  const searchChanged=!!query.from&&!!query.to&&!!query.date&&(form.from!==query.from||form.to!==query.to||form.date!==query.date||Number(form.people)!==query.people||roundTrip!==!!query.back||(roundTrip&&form.back!==query.back))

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
    // Submitted edits now belong to the new URL. Back should restore the previous search.
    if (searchChanged) {
      const previous = draftPrefix(user?.id, 'bus-search:' + queryDraftKey(params))
      sessionDrafts.removeKeys([previous + ':form', previous + ':roundTrip'])
    }
    setAttempt((n) => n + 1)
    setParams({ from: form.from, to: form.to, date: form.date, ...(roundTrip ? { back: form.back } : {}), people: String(form.people), ...(query.operator ? { operator: query.operator } : {}), ...(query.source==='planner'?{source:'planner'}:{}) })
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
  const pairProblem=busPairProblem(chosenOut,chosenBack,query.people)
  const canCombine=!pairProblem&&!searchChanged
  const showingLeg=query.back&&activeLeg==='back'&&chosenOut?'back':'out'
  const seatsHref=canCombine?`/bus/roundtrip?${new URLSearchParams({out:chosenOut.id,back:chosenBack.id,people:String(query.people),...(query.operator?{operator:query.operator}:{}),...(query.source==='planner'?{source:'planner'}:{})})}`:null
  function selectTrip(direction,id){
    if(searchChanged)return
    setSelected(previous=>({...previous,[direction]:id,...(direction==='out'&&previous.out!==id?{back:null}:{})}))
    if(direction==='out')setActiveLeg('back')
    setFocusTarget(direction==='out'?'bus-leg-back':'bus-selection-next')
  }
  function changeLeg(direction){setActiveLeg(direction);setFocusTarget('bus-leg-'+direction)}
  useEffect(()=>{
    if(!focusTarget)return undefined
    const frame=requestAnimationFrame(()=>{focusBookingStep(focusTarget);setFocusTarget(null)})
    return()=>cancelAnimationFrame(frame)
  },[focusTarget,showingLeg])


  return (
    <div className={personalPage}>
      <BookingProgress stage={0} lang={lang} selectionLabel={lang==='vi'?'Chọn chuyến':'Choose departures'} detailsLabel={lang==='vi'?'Ghế & hành khách':'Seats & passengers'} />
      <TransportTabs title={c.title} lang={lang} draft={{ ...form, back: roundTrip ? form.back : '', operator: query.operator, source: params.get('source') }} />
      <form id="bus-search-form" onSubmit={submit} className="rounded-2xl border border-line bg-surface p-4 sm:p-5" aria-label={lang === 'vi' ? 'Tìm vé xe khách' : 'Bus search'}>
        <JourneyType lang={lang} name="bus-journey" roundTrip={roundTrip} onChange={value => {
          setRoundTrip(value)
          if (value && !form.back) setForm({ ...form, back: form.date })
        }} />
        <div className="route-fields" data-return={roundTrip}>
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
        {roundTrip && <label className={label}>{c.backDate}<input id="bus-return-date" required type="date" min={form.date} max={lastDemoDate()} value={form.back} onChange={e => setForm({ ...form, back: e.target.value })} className={field} /></label>}
        <label className={label}>{c.people}
          <input type="number" min={1} max={10} value={form.people} onChange={(e) => setForm({ ...form, people: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} className={field} />
        </label>
        </div>
        <button type="submit" disabled={!form.from || !form.to || form.from === form.to} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-chili px-5 py-2.5 text-sm font-semibold text-chili-ink disabled:opacity-50">
          <MagnifyingGlass size={18} /> {c.search}
        </button>
        {roundTrip && <p className="mt-3 text-sm text-ink-muted">{c.roundPolicy}</p>}
      </form>
      {allTrips.some((trip) => trip.operator.is_simulated) && <BusSimulationNotice lang={lang} />}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
        <p className="text-sm text-ink-muted">{lang === 'vi' ? 'Chuyến mô phỏng có thể đặt trước tối đa 365 ngày.' : 'Simulated trips can be booked up to 365 days ahead.'}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-chili"><Link to="/bus/operators" className="inline-flex min-h-11 items-center hover:underline">{lang === 'vi' ? 'Khám phá các nhà xe' : 'Explore operators'}</Link><Link to="/hop-tac/nha-xe" className="inline-flex min-h-11 items-center hover:underline">{lang === 'vi' ? 'Nhà xe đăng ký hợp tác' : 'Become a bus partner'}</Link></div>
      </div>

      {searchChanged && <div className="mt-4 rounded-xl border border-lantern/40 bg-lantern/5 p-4 text-sm">
        <p role="status">{lang === 'vi' ? 'Thông tin đã đổi. Cập nhật kết quả trước khi chọn ghế.' : 'Details changed. Update results before picking seats.'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => document.getElementById('bus-search-form')?.requestSubmit()} className="min-h-11 rounded-full bg-chili px-4 font-semibold text-chili-ink">
            {lang === 'vi' ? 'Cập nhật tìm kiếm' : 'Update search'}
          </button>
          <button type="button" onClick={() => { setForm(initialForm); setRoundTrip(!!initialForm.back) }} className="min-h-11 rounded-full border border-line-strong bg-surface px-4 font-semibold">
            {lang === 'vi' ? 'Dùng lại tìm kiếm cũ' : 'Restore previous search'}
          </button>
        </div>
      </div>}
      {query.back&&<section aria-label={lang==='vi'?'Lựa chọn khứ hồi':'Round-trip choices'} className="mt-6 rounded-2xl border border-chili/30 bg-surface p-4 sm:p-5">
        <h2 id="bus-selection-next" tabIndex={-1} className="scroll-mt-28 font-bold outline-none">{canCombine?(lang==='vi'?'Đã chọn đủ hai chuyến — tiếp tục chọn ghế':'Both departures selected — continue to seats'):chosenOut?(lang==='vi'?'Đã chọn chuyến đi — tiếp theo chọn chuyến về':'Outbound selected — choose your return next'):(lang==='vi'?'Bước tiếp theo: chọn chuyến đi':'Next: choose outbound departure')}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">{[['out',c.outbound,chosenOut],['back',c.inbound,chosenBack]].map(([direction,label,trip])=><div key={direction} className="rounded-xl border border-line p-3 text-sm"><p className="font-semibold">{label}</p>{trip?<><p className="mt-1">{serviceDisplayName(trip.operator.name,lang)}</p><p>{busDate(trip.departs_at,lang)} · {busTime(trip.departs_at,lang)}</p><button type="button" onClick={()=>changeLeg(direction)} className="mt-2 min-h-11 font-semibold text-chili underline">{lang==='vi'?`Đổi chuyến ${direction==='out'?'đi':'về'}`:`Change ${direction==='out'?'outbound':'return'}`}</button></>:<p className="mt-1 text-ink-muted">{lang==='vi'?'Chưa chọn chuyến':'No departure selected'}</p>}</div>)}</div>
        {canCombine&&<p className="mt-3 font-bold text-chili">{busMoney((chosenOut.price+chosenBack.price)*query.people)}</p>}
        <div className="mt-3 flex flex-wrap gap-3">{canCombine?<Link to={seatsHref} className="inline-flex min-h-11 items-center rounded-full bg-chili px-5 py-2.5 font-semibold text-chili-ink">{lang==='vi'?'Chọn ghế hai lượt':'Pick seats for both legs'}</Link>:<button type="button" disabled={searchChanged} onClick={()=>changeLeg(chosenOut?'back':'out')} className="min-h-11 rounded-full bg-chili px-5 py-2.5 font-semibold text-chili-ink">{chosenOut?(lang==='vi'?'Tiếp tục: Chọn chuyến về':'Continue: choose return'):(lang==='vi'?'Chọn chuyến đi':'Choose outbound')}</button>}</div>
        {chosenOut&&chosenBack&&pairProblem&&<p role="alert" className="mt-3 text-sm text-chili">{busPairMessage(pairProblem,lang)}</p>}
        {chosenOut&&!chosenBack&&state.backStatus==='ready'&&state.returns.length>0&&state.returns.every(trip=>Date.parse(trip.departs_at)<=Date.parse(chosenOut.arrives_at))&&<p role="alert" className="mt-3 text-sm text-chili">{busPairMessage('return-too-early',lang)} <button type="button" onClick={()=>focusBookingStep('bus-return-date')} className="min-h-11 font-semibold underline">{lang==='vi'?'Đổi ngày về':'Change return date'}</button></p>}
      </section>}
      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0" aria-live="polite">
        {query.operator && <div className="mb-4 flex flex-wrap items-center gap-3 text-sm"><p>{lang === 'vi' ? 'Đang xem chuyến của nhà xe đã chọn.' : 'Showing departures from the selected operator.'}</p><button type="button" className="text-chili underline" onClick={() => { const next = new URLSearchParams(params); next.delete('operator'); setParams(next) }}>{lang === 'vi' ? 'Xem tất cả nhà xe' : 'Show all operators'}</button></div>}
        {allTrips.length > 0 && <div className="mb-4 flex flex-wrap gap-3">
          <label className="text-sm">{c.sort}<select value={sort} onChange={e => setSort(e.target.value)} className="ml-2 min-h-11 rounded-full border border-line-strong bg-surface px-3 py-2"><option value="time">{c.earliest}</option><option value="price">{c.cheapest}</option><option value="duration">{c.fastest}</option></select></label>
          <label className="text-sm">{c.kind}<select value={kind} onChange={e => setKind(e.target.value)} className="ml-2 min-h-11 rounded-full border border-line-strong bg-surface px-3 py-2"><option value="all">{c.allKinds}</option>{Object.entries(VEHICLE_KINDS).filter(([key]) => allTrips.some(trip => trip.vehicle.kind === key)).map(([key, names]) => <option key={key} value={key}>{names[lang]}</option>)}</select></label>
        </div>}
        {state.status !== 'idle' && (!query.back||showingLeg==='out') && <section aria-label={query.back ? c.outbound : undefined}>
          {query.from && query.to && query.date && <h2 id="bus-leg-out" tabIndex={-1} className="mb-3 scroll-mt-28 font-bold outline-none">{query.back ? `${c.outbound} · ` : ''}{nameOf(query.from)} → {nameOf(query.to)} · {busDate(`${query.date}T12:00:00+07:00`, lang)}{state.status === 'ready' ? ` · ${c.results(visibleTrips.length)}` : ''}</h2>}
          <BusLeg status={state.status} error={state.error} rawTrips={state.trips} trips={visibleTrips} query={query} direction="out" selected={selected} blocked={searchChanged} chosenOut={chosenOut} selectTrip={selectTrip} c={c} lang={lang} retry={() => setAttempt(n => n + 1)} clear={() => setKind('all')} />
        </section>}
        {query.back && showingLeg==='back' && <section className="mt-7" aria-label={c.inbound}>
          <h2 id="bus-leg-back" tabIndex={-1} className="mb-3 scroll-mt-28 font-bold outline-none">{c.inbound} · {nameOf(query.to)} → {nameOf(query.from)} · {busDate(`${query.back}T12:00:00+07:00`, lang)}{state.backStatus === 'ready' ? ` · ${c.results(visibleReturns.length)}` : ''}</h2>
          <BusLeg status={state.backStatus} error={state.backError} rawTrips={state.returns} trips={visibleReturns} query={query} direction="back" selected={selected} blocked={searchChanged} chosenOut={chosenOut} selectTrip={selectTrip} c={c} lang={lang} retry={() => setAttempt(n => n + 1)} clear={() => setKind('all')} />
        </section>}
        {state.status === 'idle' && <p className="mb-4 text-sm text-ink-muted">{c.idle}</p>}
        {state.status === 'idle' && pairs.length > 0 && (
          <>
            <h2 className="mb-3 font-bold">{c.popular}</h2>
            <div className="flex flex-wrap gap-2">
              {pairs.map((p) => (
                <button key={`${p.from_stop}-${p.to_stop}`} type="button"
                  onClick={() => { setForm({ ...form, from: p.from_stop, to: p.to_stop }); setParams({ from: p.from_stop, to: p.to_stop, date: form.date, ...(roundTrip ? { back: form.back || form.date } : {}), people: String(form.people) }) }}
                  className="rounded-full border-[1.5px] border-line-strong px-4 py-2 text-sm hover:border-chili">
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
          <p className="text-sm">{canCombine?(lang==='vi'?'Hai chuyến đã chọn. Bấm “Chọn ghế hai lượt” ở khung lựa chọn để tiếp tục.':'Both departures are selected. Use the seat-selection button above.'):(lang==='vi'?'Chọn chuyến đi, chọn chuyến về, rồi chọn ghế ở bước tiếp theo.':'Choose outbound, then return, then select your seats.')}</p>

        </div>}
        {!canCombine && state.status === 'ready' && (!query.back || state.backStatus === 'ready') && lowestFare !== null && <div className="mt-4 border-t border-line pt-4"><p className="text-sm text-ink-muted">{query.back ? c.roundEstimate : c.estimate}</p><p className="mt-1 text-2xl font-bold text-chili">{busMoney(lowestFare * query.people)}</p><p className="mt-2 text-xs text-ink-muted">{query.back ? c.roundEstimateNote : c.estimateNote}</p></div>}
        <h3 className="mt-5 border-t border-line pt-4 font-semibold">{c.guide}</h3>
        <p className="mt-3 text-sm text-ink-muted">{lang==='vi'?'Chọn đủ ghế và thông tin khách, thêm vào giỏ để đặt cùng các dịch vụ khác, rồi kiểm tra đơn trước khi thanh toán.':'Select seats and passenger details, add them to the cart with other services, then review before payment.'}</p>
      </aside>
      </div>
    </div>
  )
}

function BusLeg({ status, error, rawTrips, trips, query, direction, selected, blocked, chosenOut, selectTrip, c, lang, retry, clear }) {
  if (status === 'loading') return <Spinner label="…" />
  if (status === 'error') return <EmptyState icon={Warning} title={c.error} body={`${busError(error, lang)} ${c.fallback}`} action={<button type="button" onClick={retry} className="min-h-11 rounded-full bg-chili px-5 py-2.5 font-semibold text-chili-ink">{c.retry}</button>} />
  if (status !== 'ready') return null
  if (!rawTrips.length) return <EmptyState icon={Bus} title={c.none} body={c.noneBody} />
  if (!trips.length) return <div className="rounded-xl border border-line p-5"><p>{c.noMatch}</p><button type="button" onClick={clear} className="mt-2 text-chili underline">{c.clear}</button></div>
  return <ul className="grid gap-3" data-testid={direction === 'out' ? 'bus-results' : 'bus-return-results'}>{trips.map(trip => {
    const incompatible=query.back?(direction==='back'?busPairProblem(chosenOut,trip,query.people):!trip.payment.online?'online-required':null):null
    return <TripRow key={trip.id} trip={trip} people={query.people} operator={query.operator} source={query.source} selected={query.back && selected[direction] === trip.id} onSelect={query.back ? () => selectTrip(direction, trip.id) : null} incompatible={incompatible} blocked={blocked} c={c} lang={lang} />
  })}</ul>
}

function TripRow({ trip, people, operator, source, selected, onSelect, incompatible, blocked, c, lang }) {
  const full = trip.seats_left < people
  const localDay=iso=>new Date(Date.parse(iso)+7*3600e3).toISOString().slice(0,10)
  const arrivesLater=localDay(trip.arrives_at)!==localDay(trip.departs_at)
  return (
    <li className={`min-w-0 rounded-2xl border bg-surface p-4 shadow-soft ${selected ? 'border-chili' : 'border-line'}`} data-testid="bus-departure">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <Bus size={18} className="shrink-0" />
        <Link to={`/bus/operators/${trip.operator.id}`} className="hover:text-chili hover:underline">{serviceDisplayName(trip.operator.name,lang)}</Link>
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
        <p className="flex items-start gap-1.5"><MapPin size={14} className="mt-0.5 shrink-0 text-chili" /><span>{c.pickup}: {serviceDisplayName(trip.route.pickup,lang)}</span></p>
        <p className="flex items-start gap-1.5"><MapPin size={14} className="mt-0.5 shrink-0" /><span>{c.dropoff}: {serviceDisplayName(trip.route.dropoff,lang)}</span></p>
      </div>
      {incompatible&&<p className="mt-3 text-sm text-chili">{busPairMessage(incompatible,lang)}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">{serviceDisplayName(trip.vehicle.name,lang)} · {VEHICLE_KINDS[trip.vehicle.kind]?.[lang]}</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {trip.operator.is_simulated ? <span className="rounded-full bg-paper-2 px-2 py-1">{lang === 'vi' ? 'Không thu tiền thật' : 'No real payment'}</span> : <>
              {trip.payment.online && <span className="rounded-full bg-paper-2 px-2 py-1">{c.payOnline}</span>}
            </>}
          </div>
        </div>
        {!trip.payment.online
          ? <span className="text-sm text-ink-muted">{lang==='vi'?'Chưa hỗ trợ thanh toán chung':'Combined payment unavailable'}</span>
          : blocked?<button type="button" disabled className="min-h-11 rounded-full bg-line px-5 py-2.5 text-sm text-ink-muted">{lang==='vi'?'Cập nhật tìm kiếm để chọn':'Update search to select'}</button>:onSelect ? <button type="button" disabled={full || incompatible} aria-pressed={Boolean(selected)} onClick={onSelect} className="min-h-11 rounded-full bg-chili px-5 py-2.5 text-sm font-semibold text-chili-ink disabled:opacity-50">{full ? c.soldOut : incompatible ? (lang === 'vi' ? 'Không thể ghép' : 'Cannot combine') : selected ? (lang === 'vi' ? 'Đã chọn' : 'Selected') : (lang === 'vi' ? 'Chọn chuyến' : 'Select departure')}</button> : full
          ? <span className="rounded-full bg-line px-5 py-2.5 text-sm font-semibold text-ink-faint">{c.soldOut}</span>
          : <Link to={`/bus/trip/${trip.id}?people=${people}${operator ? `&operator=${encodeURIComponent(operator)}` : ''}${source==='planner'?'&source=planner':''}`} className="inline-flex min-h-11 items-center rounded-full bg-chili px-5 py-2.5 text-sm font-semibold text-chili-ink">{c.choose}</Link>}
      </div>
    </li>
  )
}
