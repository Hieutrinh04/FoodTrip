import {usePlannerBooking} from '../hooks/usePlannerBooking.js'
import {serviceDisplayName} from '../lib/serviceDisplayName.js'
import BookingProgress from '../components/booking/BookingProgress.jsx'
import {focusBookingStep} from '../lib/bookingFocus.js'
import {tripDate} from '../lib/tripOrders.js'
import { useSessionDraftState } from '../hooks/useSessionDraftState.js'
import { clearPageDraft } from '../lib/sessionDrafts.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import SeatMap from '../components/bus/SeatMap.jsx'
import BusSimulationNotice from '../components/bus/BusSimulationNotice.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLoginPrompt } from '../auth/LoginPromptContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { useBusResource } from '../hooks/useBusResource.js'
import { busDate, busError, busMoney, busTime, busTripDetail, reserveBusRoundtrip, busRoundtripForRequest } from '../lib/bus.js'

const field = 'mt-1.5 min-h-11 w-full rounded-xl border border-line-strong bg-paper px-3 py-2.5 outline-none focus:border-chili'
export default function BusRoundtrip() {
  const [params] = useSearchParams()
  return <Checkout key={`${params.get('out')}:${params.get('back')}:${params.get('people')}`} params={params} />
}
function Checkout({ params }) {
 const planBooking = usePlannerBooking()
  function buildCartItem() {
    return ['out', 'back'].map(direction => {
      const trip = data[direction]
      const route = trip.route
      const total = trip.price * wanted
      const leg = direction === 'out' ? t('Lượt đi', 'Outbound') : t('Lượt về', 'Return')
      return {
        kind: 'bus', routes: [route.from_stop + '>' + route.to_stop],
        bundle: 'bus-roundtrip:' + data.out.id + ':' + data.back.id,
        identity: 'bus:' + trip.id, title: trip.operator.name,
        summary: [leg, route.from_name + ' → ' + route.to_name, tripDate(trip.departs_at, lang),
          t('Ghế ', 'Seats ') + seats[direction].join(', ')].join(' · '),
        total, editHref: '/bus/roundtrip?' + params.toString(),
        args: { trip: trip.id, seats: [...seats[direction]], total },
      }
    })
  }

  const { lang } = useLanguage(), t = (vi,en) => lang === 'vi' ? vi : en
  const { user } = useAuth(), login = useLoginPrompt(), navigate = useNavigate()
  const wanted = Math.min(10, Math.max(1, Number(params.get('people')) || 1))
  const fetchTrips = useCallback(async () => {
    const [out, back] = await Promise.all([busTripDetail(params.get('out')), busTripDetail(params.get('back'))])
    return { out, back }
  }, [params])
  const { data, error, refresh } = useBusResource(fetchTrips, 10000)
  const [seats, setSeats] = useSessionDraftState(`bus-roundtrip:${params.get('out')}:${params.get('back')}:${wanted}:seats`, { out: [], back: [] })
  const [name, setName] = useSessionDraftState(`bus-roundtrip:${params.get('out')}:${params.get('back')}:${wanted}:name`, ''), [phone, setPhone] = useSessionDraftState(`bus-roundtrip:${params.get('out')}:${params.get('back')}:${wanted}:phone`, '')
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState(null)
  const [savedPending, savePending] = useSessionDraftState(`bus-roundtrip:${params.get('out')}:${params.get('back')}:${wanted}:pending`, null)
  const locked = useRef(false), pending = useRef(savedPending)
  function setPending(value) { pending.current = value; savePending(value) }
  pending.current = savedPending
  const uncertain = !!savedPending
  const account = useRef(user?.id)
  account.current = user?.id
  async function deadline(action) {
    let timer
    try { return await Promise.race([action(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('read-timeout')),15000)})]) }
    finally {clearTimeout(timer)}
  }
  useEffect(() => {
    if (data && !pending.current) setSeats(s => ({ out: s.out.filter(code => !data.out.taken.includes(code)), back: s.back.filter(code => !data.back.taken.includes(code)) }))
  }, [data, setSeats])
  const valid = data && data.out.bookable && data.back.bookable && data.out.payment.online && data.back.payment.online &&
    data.out.route.from_stop === data.back.route.to_stop && data.out.route.to_stop === data.back.route.from_stop &&
    new Date(data.back.departs_at) > new Date(data.out.arrives_at) && Boolean(data.out.operator.is_simulated) === Boolean(data.back.operator.is_simulated)
  function submit(event) {
    event.preventDefault()
    if (!user) { login(t('Đăng nhập để giữ ghế khứ hồi', 'Log in to hold round-trip seats')); return }
    if (locked.current || uncertain || !valid || error || seats.out.length !== wanted || seats.back.length !== wanted) return
    planBooking(buildCartItem)
  }
  async function completeRequest() {
    if (locked.current || !pending.current || pending.current.user!==account.current) return
    const original = pending.current
    locked.current=true; setBusy(true); setFailure(null)
    try {
      const order=await deadline(()=>reserveBusRoundtrip(original.args))
      if(account.current===original.user) { clearPageDraft(original.user, `bus-roundtrip:${params.get('out')}:${params.get('back')}:${wanted}`); navigate(`/bus/roundtrip/ticket/${order.id}`) }
    } catch(err) {
      try {
        const saved=await deadline(()=>busRoundtripForRequest(original.args.key))
        if(saved?.id) { if(account.current===original.user) { clearPageDraft(original.user, `bus-roundtrip:${params.get('out')}:${params.get('back')}:${wanted}`); navigate(`/bus/roundtrip/ticket/${saved.id}`) }; return }
      } catch { /* Keep the original request for a safe retry after reconnecting. */ }
      if(account.current!==original.user) return
      const definite = /^[0-9A-Z]{5}$/.test(err?.code ?? '')
      if(definite) {setPending(null);refresh()}
      setFailure(busError(err,lang))
    } finally { locked.current=false;setBusy(false) }
  }

  function toggle(direction, code) {
    setSeats(s => ({ ...s, [direction]: s[direction].includes(code) ? s[direction].filter(c => c !== code) : s[direction].length < wanted ? [...s[direction], code] : s[direction] }))
  }
  const day = date => new Date(date).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
  const backLink = data ? `/tickets?${new URLSearchParams({ type:'bus',from:data.out.route.from_stop,to:data.out.route.to_stop,date:day(data.out.departs_at),back:day(data.back.departs_at),people:String(wanted),...(params.get('operator') ? { operator:params.get('operator') } : {}) })}` : '/tickets?type=bus'
  return <div className="service-page max-w-[1120px]">
    <Link to={backLink} className="font-semibold text-chili">← {t('Chọn lại hai chuyến', 'Choose departures again')}</Link>
    <BookingProgress stage={1} lang={lang} selectionLabel={t('Chọn hai chuyến','Choose both departures')} detailsLabel={t('Ghế & hành khách','Seats & passengers')} />
    <h1 className="my-4 text-3xl font-bold">{t('Chọn ghế khứ hồi, thanh toán một lần', 'Round-trip seats, one payment')}</h1>
    <p className="mb-5 text-ink-muted">{t(`Chọn ${wanted} ghế ở mỗi lượt. Chỉ giữ chỗ khi cả hai lượt còn đủ ghế; thời gian giữ là 15 phút.`, `Choose ${wanted} seats on each leg. Both are held together for 15 minutes only if all seats are available.`)}</p>
    {error && <div role="alert" className="mb-4 rounded-xl border border-line p-4">{busError(error,lang)} <button type="button" onClick={refresh} className="ml-2 text-chili underline">{t('Thử lại','Retry')}</button></div>}
    {!data && !error && <Spinner label="…" />}
    {data && <>
      {data.out.operator.is_simulated && <BusSimulationNotice lang={lang} />}
      {!valid && <p role="alert" className="my-4 rounded-xl border border-chili/30 p-4">{t('Hai chuyến này không thể ghép thanh toán chung. Hãy chọn chuyến hỗ trợ QR, cùng chế độ thật/giả lập và giờ về sau khi lượt đi đến nơi.', 'Choose compatible QR-enabled departures in the same payment mode, with the return after outbound arrival.')}</p>}
      <form onSubmit={submit} className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <fieldset disabled={busy || uncertain} className="contents">
        <div className="grid min-w-0 gap-5">{['out','back'].map(direction => {
          const trip = data[direction]
          return <section id={'bus-roundtrip-seats-'+direction} tabIndex={-1} key={direction} className="min-w-0 scroll-mt-28 rounded-2xl border border-line bg-surface p-4 shadow-soft outline-none sm:p-5" aria-label={direction === 'out' ? t('Ghế lượt đi','Outbound seats') : t('Ghế lượt về','Return seats')}>
            <h2 className="font-bold">{direction === 'out' ? t('Lượt đi','Outbound') : t('Lượt về','Return')} · {trip.route.from_name} → {trip.route.to_name}</h2>
            <p className="mt-1 text-sm text-ink-muted">{busDate(trip.departs_at,lang)} {busTime(trip.departs_at,lang)} · {serviceDisplayName(trip.operator.name,lang)} · {busMoney(trip.price)}/{t('khách','passenger')}</p>
            <p className="my-3 text-sm">{t('Đã chọn','Selected')}: {seats[direction].join(', ') || '—'} · {seats[direction].length}/{wanted}</p>
            <SeatMap layout={trip.layout} taken={trip.taken} selected={seats[direction]} onSeat={code => toggle(direction,code)} lang={lang} />
            {seats[direction].length===wanted&&<button type="button" onClick={()=>focusBookingStep(direction==='out'?'bus-roundtrip-seats-back':'bus-roundtrip-passengers')} className="mt-4 min-h-11 w-full rounded-full bg-chili px-4 py-2.5 font-semibold text-chili-ink">{direction==='out'?t('Tiếp tục: Chọn ghế lượt về','Continue: return seats'):t('Tiếp tục: Thông tin hành khách','Continue: passenger details')}</button>}
          </section>
        })}</div>
        <aside id="bus-roundtrip-passengers" tabIndex={-1} className="min-w-0 scroll-mt-28 outline-none rounded-2xl border border-line bg-surface p-5 shadow-soft lg:sticky lg:top-24">
          <h2 className="mb-4 text-lg font-bold">{t('Thông tin hành khách','Passenger contact')}</h2>
          <label className="block text-sm font-semibold">{t('Họ tên người đi','Passenger name')}<input required minLength={2} maxLength={150} value={name} onChange={e=>setName(e.target.value)} className={field} autoComplete="name" /></label>
          <label className="mt-3 block text-sm font-semibold">{t('Số điện thoại','Phone')}<input required type="tel" inputMode="tel" minLength={9} maxLength={25} value={phone} onChange={e=>setPhone(e.target.value)} className={field} autoComplete="tel" /></label>
          <dl className="mt-5 grid grid-cols-2 gap-2 text-sm"><dt>{t('Lượt đi','Outbound')}</dt><dd className="text-right">{busMoney(data.out.price*wanted)}</dd><dt>{t('Lượt về','Return')}</dt><dd className="text-right">{busMoney(data.back.price*wanted)}</dd></dl>
          <p className="mt-3 flex justify-between border-t border-line pt-3 font-bold"><span>{t('Tổng hai lượt','Both legs total')}</span><span className="text-chili">{busMoney((data.out.price+data.back.price)*wanted)}</span></p>
          <p className="mt-3 text-sm text-ink-muted">{data.out.operator.is_simulated ? t('Cả hai lượt tự xác nhận khi đơn hoàn tất và còn đủ ghế. Không thu tiền vé xe.','Both legs confirm automatically at checkout if seats are available. No bus fare is charged.') : t('Thanh toán bằng một QR và một nội dung chuyển khoản chung. Cả hai vé được xác nhận khi nhận đủ tiền.','One QR and transfer reference pay for both legs. Both tickets are confirmed when the full amount arrives.')}</p>
          {failure && <p role="alert" className="mt-3 text-sm text-chili">{failure}</p>}
          <button type="submit" disabled={busy || uncertain || !valid || !!error || seats.out.length !== wanted || seats.back.length !== wanted} className="mt-4 min-h-11 w-full rounded-full bg-chili px-4 py-3 font-semibold text-chili-ink disabled:opacity-50">{busy ? t('Đang giữ ghế…','Holding seats…') : t('Lưu vé & xem lịch trình','Save selection & review itinerary')}</button>
        </aside>
        </fieldset>
      </form>
      {uncertain && <div role="status" className="mt-5 rounded-xl border border-lantern/40 bg-surface p-5"><p>{t('Chưa xác định được kết quả giữ ghế. Kiểm tra lại yêu cầu này để tránh tạo thêm đơn.','The reservation result is unknown. Retry this same request to avoid duplicate orders.')}</p><button type="button" disabled={busy} onClick={completeRequest} className="mt-3 min-h-11 rounded-full bg-chili px-5 py-2 font-semibold text-chili-ink disabled:opacity-50">{t('Kiểm tra và tiếp tục đơn','Check and continue order')}</button><Link to="/bookings#bus" className="ml-4 inline-flex min-h-11 items-center text-chili underline">{t('Xem đơn đã đặt','View my bookings')}</Link></div>}
    </>}
  </div>
}
