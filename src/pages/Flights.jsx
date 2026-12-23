import { personalPage } from '../components/account/PersonalPage.jsx'
import { flightSeatLabel } from '../lib/flights.js'
import {usePlannerBooking} from '../hooks/usePlannerBooking.js'
import BookingProgress from '../components/booking/BookingProgress.jsx'
import {focusBookingStep} from '../lib/bookingFocus.js'
import {tripDate} from '../lib/tripOrders.js'
import { clearPageDraft, queryDraftKey } from '../lib/sessionDrafts.js'
import { useSessionDraftState } from '../hooks/useSessionDraftState.js'
import { useCallback, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AirplaneTilt, ArrowRight, ArrowsLeftRight, MagnifyingGlass } from '@phosphor-icons/react'
import { useTicketSearchParams } from '../hooks/useTicketSearchParams.js'
import { AIRPORTS } from '../lib/gettingThere.js'
import { airportName, demoFlightForRequest, flightDate, flightError, flightMoney, flightTime, getDemoFlightSeatmap, lastDemoFlightDate, reserveDemoFlightSeats, searchDemoFlights } from '../lib/flights.js'
import { useBusResource } from '../hooks/useBusResource.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLoginPrompt } from '../auth/LoginPromptContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { usePageMeta } from '../hooks/usePageMeta.js'
import FlightDemoNotice from '../components/booking/FlightDemoNotice.jsx'
import TransportTabs, { JourneyType } from '../components/booking/TransportTabs.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import FlightSeatMap from '../components/booking/FlightSeatMap.jsx'

const field = 'mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/50 px-3 py-2.5 text-base text-ink outline-none focus:border-chili focus:ring-2 focus:ring-chili/15'
const button = 'min-h-11 rounded-full bg-chili px-5 py-2.5 text-sm font-semibold text-chili-ink disabled:opacity-50'
const tomorrow = () => new Date(Date.now() + 7 * 3600e3 + 86400e3).toISOString().slice(0, 10)
const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)

export default function Flights() {
  const [params, setParams] = useTicketSearchParams('flight')
  const {user}=useAuth()
  return <FlightSearch key={`${user?.id??'guest'}:${params.toString()}`} params={params} setParams={setParams} />
}

function FlightSearch({ params, setParams }) {
 const planBooking = usePlannerBooking()
 const buildCartItem=()=>{
          if(names.some(n=>n.trim().length<2))throw Error(lang==='vi'?'Nhập đầy đủ họ tên hành khách trước khi thêm.':'Enter all passenger names first.')
          const legs = back ? [out, back] : [out]
          const summary = legs.map((leg, index) => {
            const seats = index ? seatPick.back : seatPick.out
            return [leg.number, leg.origin + ' → ' + leg.destination, tripDate(leg.departs_at, lang),
              t('Ghế ', 'Seats ') + seats.map(flightSeatLabel).join(', ')].join(' · ')
          }).join(' / ')
          return {
            kind: 'flight', identity: 'flight:' + out.id + ':' + (back?.id ?? ''), title: 'FoodTrip Air',
            routes: legs.map(leg => leg.origin + '>' + leg.destination), summary, total,
            editHref: '/flights?' + params.toString(),
            args: { out: out.id, back: back?.id ?? null, names: names.map(n => n.trim()),
              outSeats: [...seatPick.out], backSeats: back ? [...seatPick.back] : [], total },
          }
        }

  const { lang } = useLanguage(), { user } = useAuth()
  const t = (vi, en) => lang === 'vi' ? vi : en
  usePageMeta({ title: t("Đặt vé máy bay trên FoodTrip", "Book Flights on FoodTrip") })
  const navigate = useNavigate(), openLogin = useLoginPrompt()
  const query = useMemo(() => ({ from: params.get('from')?.trim().toUpperCase() || 'SGN', to: params.get('to')?.trim().toUpperCase() || 'DAD', date: params.get('date') || tomorrow(), back: params.get('back') || '', people: Math.min(9, Math.max(1, Number(params.get('people')) || 1)) }), [params])
  const [form, setForm] = useSessionDraftState(`flight-search:${queryDraftKey(params)}:form`, query)
  const [roundTrip, setRoundTrip] = useSessionDraftState(`flight-search:${queryDraftKey(params)}:roundTrip`, !!query.back)
  const searchChanged=form.from!==query.from||form.to!==query.to||form.date!==query.date||Number(form.people)!==query.people||roundTrip!==!!query.back||(roundTrip&&form.back!==query.back)
  const fetchFlights = useCallback(async () => {
    const [out, back] = await Promise.all([searchDemoFlights(query.from, query.to, query.date), query.back ? searchDemoFlights(query.to, query.from, query.back) : Promise.resolve([])])
    return { out, back }
  }, [query])
  const { data, error, refresh } = useBusResource(fetchFlights, 15000)
  const [selected, setSelected] = useSessionDraftState(`flight-search:${queryDraftKey(params)}:selected`, { out: null, back: null })
  const [seatPick,setSeatPick]=useSessionDraftState(`flight-search:${queryDraftKey(params)}:seatPick`, {out:[],back:[]})
  const loadOutMap=useCallback(()=>selected.out?getDemoFlightSeatmap(selected.out):Promise.resolve(null),[selected.out])
  const loadBackMap=useCallback(()=>selected.back?getDemoFlightSeatmap(selected.back):Promise.resolve(null),[selected.back])
  const outResource=useBusResource(loadOutMap,selected.out?5000:0)
  const backResource=useBusResource(loadBackMap,selected.back?5000:0)
  const outMap=outResource.data?.id===selected.out?outResource.data:null
  const backMap=backResource.data?.id===selected.back?backResource.data:null
  const [names, setNames] = useSessionDraftState(`flight-search:${queryDraftKey(params)}:names`, () => Array(query.people).fill(''))
  const [phone, setPhone] = useSessionDraftState(`flight-search:${queryDraftKey(params)}:phone`, ''), [failure, setFailure] = useState(null), [busy, setBusy] = useState(false)
  const [sort, setSort] = useSessionDraftState(`flight-search:${queryDraftKey(params)}:sort`, 'time')
  const [pendingRequest,setPendingRequest]=useSessionDraftState(`flight-search:${queryDraftKey(params)}:pendingRequest`, null)
  const lockedForm=busy||!!pendingRequest
  const submitting = useRef(false)
  const out = data?.out.find(f => f.id === selected.out)
  const back = data?.back.find(f => f.id === selected.back)
  const total = ((out?.price || 0) + (back?.price || 0)) * query.people
  const validSeats=(map,error,seats)=>map&&!error&&seats.length===query.people&&seats.every(s=>!map.taken.includes(s))
  const ready = !searchChanged && !!out && validSeats(outMap,outResource.error,seatPick.out) && (!query.back || (!!back && new Date(back.departs_at) > new Date(out.arrives_at)&&validSeats(backMap,backResource.error,seatPick.back)))
  function chooseFlight(direction,id){
    if(lockedForm||searchChanged||selected[direction]===id)return
    setSelected(s=>({...s,[direction]:id,...(direction==='out'?{back:null}:{})}))
    setSeatPick(s=>({...s,[direction]:[],...(direction==='out'?{back:[]}:{})}));setFailure(null)
  }
  function chooseSeat(direction,seat){
    if(lockedForm||searchChanged)return
    const map=direction==='out'?outMap:backMap
    setSeatPick(s=>({...s,[direction]:s[direction].includes(seat)?s[direction].filter(n=>n!==seat):map&&!map.taken.includes(seat)&&s[direction].length<query.people?[...s[direction],seat]:s[direction]}))
  }

  function search(event) {
    event.preventDefault()
    if (lockedForm || form.from === form.to || (roundTrip && form.back < form.date)) return
    const next = { from: form.from, to: form.to, date: form.date, people: String(form.people), ...(roundTrip ? { back: form.back } : {}), ...(params.get('source')==='planner'?{source:'planner'}:{}) }
    const nextParams = new URLSearchParams(next)
    if (nextParams.toString() === params.toString()) refresh()
    else setParams(next)
  }
  async function sendReservation(payload){
    if(submitting.current)return
    submitting.current=true;setBusy(true);setFailure(null);setPendingRequest(payload)
    try{
      const ticket=await reserveDemoFlightSeats(payload)
      setPendingRequest(null);clearPageDraft(user?.id, `flight-search:${queryDraftKey(params)}`);navigate(`/flights/ticket/${ticket.id}`)
    }catch(err){
      if(!/^[0-9A-Z]{5}$/.test(err?.code??'')){
        try{const saved=await demoFlightForRequest(payload.key);if(saved){setPendingRequest(null);clearPageDraft(user?.id, `flight-search:${queryDraftKey(params)}`);navigate(`/flights/ticket/${saved.id}`);return}}catch{/* Retry exactly the same request. */}
        setPendingRequest(payload)
      }else{setPendingRequest(null);setFailure(flightError(err,lang))}
      refresh();outResource.refresh();backResource.refresh()
    }finally{submitting.current=false;setBusy(false)}
  }
  function reserve(event) {
    event.preventDefault()
    if (!user) { openLogin(t("Đăng nhập để giữ chỗ mô phỏng", "Log in to hold simulated seats")); return }
    if (!ready || lockedForm || submitting.current || error || out.seats_left < query.people || (back && back.seats_left < query.people)) return
    planBooking(buildCartItem)
  }
  const ordered = flights => [...flights].sort((a, b) => sort === 'price' ? a.price - b.price || Date.parse(a.departs_at) - Date.parse(b.departs_at) : Date.parse(a.departs_at) - Date.parse(b.departs_at))
  return <div className={personalPage}>
    <BookingProgress stage={out?1:0} lang={lang} selectionLabel={t('Chọn chuyến bay','Choose flights')} detailsLabel={t('Ghế & hành khách','Seats & passengers')} />
    <TransportTabs title={t('Tìm chuyến bay', 'Find a flight')} lang={lang} draft={{ ...form, back: roundTrip ? form.back : '', source: params.get('source') }} />
    <form id="flight-search-form" onSubmit={search} className="rounded-2xl border border-line bg-surface p-4 sm:p-5"><fieldset disabled={lockedForm} className="contents">
      <JourneyType lang={lang} name="journey" roundTrip={roundTrip} onChange={value => {
        setRoundTrip(value)
        if (value && !form.back) setForm({ ...form, back: form.date })
      }} />
      <div className="route-fields" data-return={roundTrip}>
        <label className="min-w-0 text-sm font-semibold">{t('Sân bay đi', 'From airport')}<select className={field} value={form.from} onChange={e => setForm({ ...form, from: e.target.value })}>{AIRPORTS.map(a => <option key={a.iata} value={a.iata}>{a.iata} · {a.name[lang]}</option>)}</select></label>
        <button type="button" aria-label={t('Đổi sân bay', 'Swap airports')} className="mx-auto grid h-11 w-11 place-items-center rounded-full border border-line-strong" onClick={() => setForm({ ...form, from: form.to, to: form.from })}><ArrowsLeftRight size={18} /></button>
        <label className="min-w-0 text-sm font-semibold">{t('Sân bay đến', 'To airport')}<select className={field} value={form.to} onChange={e => setForm({ ...form, to: e.target.value })}>{AIRPORTS.map(a => <option key={a.iata} value={a.iata}>{a.iata} · {a.name[lang]}</option>)}</select></label>
        <label className="text-sm font-semibold">{t('Ngày đi', 'Departure')}<input required type="date" min={today()} max={lastDemoFlightDate()} className={field} value={form.date} onChange={e => setForm({ ...form, date: e.target.value, back: form.back && form.back < e.target.value ? e.target.value : form.back })} /></label>
        {roundTrip && <label className="text-sm font-semibold">{t('Ngày về', 'Return')}<input required type="date" min={form.date} max={lastDemoFlightDate()} className={field} value={form.back} onChange={e => setForm({ ...form, back: e.target.value })} /></label>}
        <label className="text-sm font-semibold">{t('Hành khách', 'Passengers')}<input required type="number" min={1} max={9} className={field} value={form.people} onChange={e => setForm({ ...form, people: Math.min(9, Math.max(1, Number(e.target.value) || 1)) })} /></label>
      </div>
      {form.from === form.to && <p role="alert" className="mt-3 text-sm text-chili">{t('Chọn hai sân bay khác nhau.', 'Choose different airports.')}</p>}
      <button type="submit" disabled={form.from === form.to} className={`${button} mt-4 inline-flex items-center gap-2`}><MagnifyingGlass size={18} />{t('Tìm chuyến bay', 'Search flights')}</button>
    </fieldset></form>
    <div className="mt-4">
      <FlightDemoNotice lang={lang} />
    </div>
    <p className="mt-3 text-sm text-ink-muted">{t(`${AIRPORTS.length} sân bay mô phỏng. Đặt trước tối đa 365 ngày. Giá và giờ bay minh hoạ.`,`Flights cover all ${AIRPORTS.length} listed airports, up to 365 days ahead. Fares and schedules are illustrative.`)}</p>
    {searchChanged&&<div role="status" className="mt-4 rounded-xl border border-lantern/40 p-4 text-sm"><p>{t('Bạn đã thay đổi tìm kiếm. Cập nhật chuyến trước khi chọn ghế hoặc đặt vé.','Search details changed. Update results before choosing seats or booking.')}</p><button type="button" onClick={()=>document.getElementById('flight-search-form')?.requestSubmit()} className="mt-2 min-h-11 font-semibold text-chili underline">{t('Cập nhật tìm kiếm','Update search')}</button></div>}
    {error && <div role="alert" className="mt-5 rounded-xl border border-chili/30 p-4"><p>{flightError(error, lang)}</p><button type="button" onClick={refresh} className={`${button} mt-3`}>{t('Thử lại', 'Retry')}</button></div>}
    {!data && !error && <div className="py-10"><Spinner label={t("Đang tìm chuyến mô phỏng…", "Finding Flights…")} /></div>}
    {data && <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{query.from} → {query.to} · {query.people} {t('hành khách', 'passengers')}</h2><label className="text-sm">{t('Sắp xếp', 'Sort')}<select value={sort} onChange={e => setSort(e.target.value)} className="ml-2 rounded-full border border-line-strong bg-surface px-3 py-2"><option value="time">{t('Giờ bay', 'Departure time')}</option><option value="price">{t('Giá thấp nhất', 'Lowest fare')}</option></select></label></div>
        {['out', ...(query.back ? ['back'] : [])].map(direction => {
          const flights = ordered(data[direction]).filter(f => direction === 'out' || !out || new Date(f.departs_at) > new Date(out.arrives_at))
          return <section id={'flight-leg-'+direction} tabIndex={-1} key={direction} className="mb-6 scroll-mt-28 outline-none" aria-label={direction === 'out' ? t('Chọn lượt đi', 'Choose outbound') : t('Chọn lượt về', 'Choose return')}>
            <h3 className="mb-3 font-bold">{direction === 'out' ? t('Lượt đi', 'Outbound') : t('Lượt về', 'Return')} · {flightDate(`${direction === 'out' ? query.date : query.back}T12:00:00+07:00`, lang)}</h3>
            {!flights.length && <p className="rounded-xl border border-line p-5">{t("Không có chuyến mô phỏng phù hợp. Hãy đổi ngày hoặc giờ lượt đi.", "No suitable simulated departures. Change the date or outbound flight.")}</p>}
            <ul className="grid gap-3">{flights.map(f => <li key={f.id} className={`rounded-2xl border bg-surface p-4 shadow-soft ${selected[direction] === f.id ? 'border-chili' : 'border-line'}`}>
              <p className="flex items-center gap-2 text-sm font-semibold"><AirplaneTilt size={18} />FoodTrip Air <span className="ml-auto rounded-full bg-lantern/15 px-2 py-1 text-xs">{t('Mô phỏng','Simulation')}</span></p>
              <div className="my-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xl font-bold tabular">{flightTime(f.departs_at, lang)} → {flightTime(f.arrives_at, lang)}</p><p className="text-sm text-ink-muted">{airportName(f.origin, lang)} → {airportName(f.destination, lang)}</p><p className="mt-1 text-xs text-ink-muted">{t('Đến nơi','Arrives')} {flightDate(f.arrives_at,lang)}</p></div><p className="font-bold text-chili">{flightMoney(f.price)}<span className="block text-xs font-normal text-ink-muted">{t("/khách · Giá mô phỏng", "/passenger · simulated fare")}</span></p></div>
              <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-ink-muted">{f.number} · {t("Bay thẳng · Phổ thông", "Nonstop · Economy")} · {f.seats_left} {t('chỗ trống', 'seats left')}</p><button type="button" aria-pressed={selected[direction] === f.id} disabled={lockedForm||searchChanged||f.seats_left < query.people} onClick={() => chooseFlight(direction,f.id)} className={button}>{f.seats_left < query.people ? t('Không đủ chỗ', 'Not enough seats') : selected[direction] === f.id ? t('Đã chọn', 'Selected') : t('Chọn chuyến', 'Select flight')}</button></div>
            </li>)}</ul>
            {selected[direction] && (()=>{
              const resource=direction==='out'?outResource:backResource,map=direction==='out'?outMap:backMap
              return resource.error?<div role="alert" className="mt-4 rounded-xl border border-line p-4"><p>{t('Chưa cập nhật được sơ đồ ghế. Thử lại trước khi giữ chỗ.','Could not refresh seats. Retry before reserving.')}</p><button type="button" onClick={resource.refresh} className={`${button} mt-2`}>{t('Tải lại ghế','Reload seats')}</button></div>:map?<FlightSeatMap flight={map} selected={seatPick[direction]} names={names} onSeat={seat=>chooseSeat(direction,seat)} disabled={lockedForm||searchChanged} lang={lang} direction={direction}/>:<Spinner label={t('Đang tải sơ đồ ghế…','Loading seat map…')}/>
            })()}
            {!searchChanged&&seatPick[direction].length===query.people&&<button type="button" onClick={()=>focusBookingStep(direction==='out'&&query.back?'flight-leg-back':'flight-passengers')} className={button+' mt-4 w-full'}>{direction==='out'&&query.back?t('Tiếp tục: Chọn chuyến về','Continue: return flight'):t('Tiếp tục: Thông tin hành khách','Continue: passenger details')}</button>}
          </section>
        })}
      </div>
      <form id="flight-passengers" tabIndex={-1} onSubmit={reserve} className="scroll-mt-28 outline-none min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-soft lg:sticky lg:top-24">
        <h2 className="mb-3 text-lg font-bold">{t("Thông tin đặt chỗ", "Booking details")}</h2>
        <p className="mb-4 text-sm text-ink-muted">{t("Chọn ghế cho từng hành khách ở mỗi lượt. Lưu vé vào lịch trình để kiểm tra trước khi thanh toán chung. Không nhập hộ chiếu hoặc thẻ ngân hàng.", "Choose each passenger’s seat on every leg. Save your selection to review it with your itinerary before checkout. No passport or bank card is needed.")}</p>
        <fieldset disabled={lockedForm} className="contents">
        {names.map((name, index) => <label key={index} className="mb-3 block text-sm font-semibold">{t(`Họ tên hành khách ${index + 1}`, `Passenger ${index + 1} name`)}<input required minLength={2} maxLength={100} value={name} onChange={e => setNames(old => old.map((n, i) => i === index ? e.target.value : n))} className={field} autoComplete="off" /></label>)}
        <label className="block text-sm font-semibold">{t('Số điện thoại liên hệ', 'Contact phone')}<input required type="tel" inputMode="tel" minLength={9} maxLength={25} value={phone} onChange={e => setPhone(e.target.value)} className={field} autoComplete="tel" /></label>
        <p className="mt-4 flex justify-between gap-2 font-bold"><span>{t("Tổng tiền", "Total")}</span><span>{flightMoney(total)}</span></p>
        {!ready && <p className="mt-2 text-sm text-ink-muted">{query.back ? t('Chọn chuyến và đủ ghế cho cả lượt đi, lượt về.', 'Choose flights and seats for both legs.') : t('Chọn chuyến bay và đủ ghế để tiếp tục.', 'Select a flight and seats to continue.')}</p>}
        {failure && <p role="alert" className="mt-3 text-sm text-chili">{failure}</p>}
        <button type="submit" disabled={!ready || busy || !!pendingRequest || !!error || out?.seats_left < query.people || (back && back.seats_left < query.people)} className={`${button} mt-4 inline-flex w-full items-center justify-center gap-2`}>{busy ? t('Đang giữ chỗ…', 'Holding…') : t('Lưu vé & xem lịch trình','Save selection & review itinerary')}<ArrowRight size={16} /></button>
        </fieldset>
        {pendingRequest&&<div role="alert" className="mt-3 rounded-xl border border-lantern/40 p-3 text-sm"><p>{t('Chưa nhận được kết quả đặt vé. Kiểm tra lại cùng yêu cầu để tránh giữ ghế trùng.','Booking response is uncertain. Retry the same request to avoid duplicate holds.')}</p><button type="button" disabled={busy} onClick={()=>sendReservation(pendingRequest)} className={`${button} mt-3`}>{t('Kiểm tra lại yêu cầu đặt vé','Recover booking request')}</button></div>}
        {(failure||pendingRequest)&&<Link to="/bookings#flights" className="mt-3 inline-block text-sm font-semibold text-chili underline">{t('Kiểm tra Vé máy bay của tôi','Check My flight tickets')}</Link>}
      </form>
    </div>}
  </div>
}
