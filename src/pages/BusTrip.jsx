import { usePlannerBooking } from '../hooks/usePlannerBooking.js'
import { serviceDisplayName } from '../lib/serviceDisplayName.js'
import BookingProgress from '../components/booking/BookingProgress.jsx'
import { focusBookingStep } from '../lib/bookingFocus.js'
import { tripDate } from '../lib/tripOrders.js'
import { useSessionDraftState } from '../hooks/useSessionDraftState.js'

import { useCallback, useEffect } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Bus, Clock, MapPin, Warning } from '@phosphor-icons/react'
import SeatMap from '../components/bus/SeatMap.jsx'
import BusSimulationNotice from '../components/bus/BusSimulationNotice.jsx'
import { useBusResource } from '../hooks/useBusResource.js'
import { busJourneySearch, readBusJourney } from '../lib/busJourney.js'
import Spinner from '../components/ui/Spinner.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { busDate, busDuration, busError, busMoney, busTime, busTripDetail } from '../lib/bus.js'
import { VEHICLE_KINDS } from '../lib/busLayout.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLoginPrompt } from '../auth/LoginPromptContext.jsx'
import { usePageMeta } from '../hooks/usePageMeta.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const C = {
  vi: {
    back: 'Danh sách chuyến', pickSeats: 'Chọn ghế', pickHint: (n) => `Chọn ${n} ghế còn trống trên sơ đồ.`,
    passenger: 'Hành khách', name: 'Họ tên người đi', phone: 'Số điện thoại', phoneHint: 'Nhà xe gọi số này khi đón.',
    pay: 'Cách thanh toán', online: 'Thanh toán ngay (QR)', onlineNote: 'Ghế được giữ 15 phút để bạn chuyển khoản; vé xác nhận khi tiền về.',
    direct: 'Trả nhà xe khi lên xe', directNote: 'Vé xác nhận ngay; trả tiền mặt hoặc chuyển khoản cho nhà xe khi lên xe.',
    seats: 'Ghế', total: 'Tổng', none: 'Chưa chọn ghế', book: 'Giữ ghế', booking: 'Đang giữ ghế…',
    login: 'Đăng nhập để giữ ghế', cancelPolicy: (h) => (h ? `Huỷ miễn phí đến ${h} giờ trước giờ chạy (hoàn tiền nếu đã trả qua FoodTrip).` : 'Vé đã trả qua FoodTrip không hoàn khi huỷ.'),
    closed: 'Chuyến này không còn mở bán', notFound: 'Không tìm thấy chuyến xe này.',
    pickup: 'Điểm đón', dropoff: 'Điểm trả', maxSeats: 'Mỗi vé tối đa 10 ghế.',
  },
  en: {
    back: 'Departures', pickSeats: 'Pick seats', pickHint: (n) => `Pick ${n} free seat${n > 1 ? 's' : ''} on the map.`,
    passenger: 'Passenger', name: 'Passenger name', phone: 'Phone', phoneHint: 'The operator calls this number at pick-up.',
    pay: 'How to pay', online: 'Pay now (QR)', onlineNote: 'Seats are held 15 minutes for your transfer; the ticket is confirmed when it arrives.',
    direct: 'Pay the operator on boarding', directNote: 'Confirmed now; pay the operator in cash or by transfer when you board.',
    seats: 'Seats', total: 'Total', none: 'No seat yet', book: 'Hold seats', booking: 'Holding…',
    login: 'Log in to hold seats', cancelPolicy: (h) => (h ? `Free cancellation until ${h} hours before departure (refunded if paid through FoodTrip).` : 'Fares paid through FoodTrip are not refunded on cancellation.'),
    closed: 'This departure is no longer on sale', notFound: 'This departure was not found.',
    pickup: 'Pick-up', dropoff: 'Drop-off', maxSeats: 'Up to 10 seats per ticket.',
  },
}

const field = 'mt-1.5 w-full rounded-xl border-[1.5px] border-line-strong bg-paper px-3.5 py-2.5 font-body text-base font-normal normal-case tracking-normal text-ink outline-none focus:border-chili'
const label = 'block font-utility text-xs font-medium text-ink-muted'

/** One departure: the seat map, the passenger and how to pay. */
export default function BusTrip() {
  const { tripId } = useParams()
  return <TripForAccount key={tripId} tripId={tripId} />
}

function TripForAccount({ tripId }) {
 const planBooking = usePlannerBooking()
  function buildCartItem() {
    const { route } = trip
    return {
      kind: 'bus', routes: [route.from_stop + '>' + route.to_stop],
      identity: 'bus:' + trip.id, title: trip.operator.name,
      summary: [route.from_name + ' → ' + route.to_name, tripDate(trip.departs_at, lang),
        (lang === 'vi' ? 'Ghế ' : 'Seats ') + seats.join(', ')].join(' · '),
      total, editHref: '/bus/trip/' + trip.id + '?people=' + wanted,
      args: { trip: trip.id, seats: [...seats], total },
    }
  }

  const [params] = useSearchParams()
  const wanted = Math.min(10, Math.max(1, Number(params.get('people')) || 1))
  const { lang } = useLanguage()
  const c = C[lang]
  const toast = useToast()
  const { user } = useAuth()
  const openLogin = useLoginPrompt()
  const [seats, setSeats] = useSessionDraftState(`bus-trip:${tripId}:seats`, [])
  const [form, setForm] = useSessionDraftState(`bus-trip:${tripId}:form`, { name: '', phone: '' })
  const fetchTrip = useCallback(() => busTripDetail(tripId), [tripId])
  const { data: trip, error, refresh: load } = useBusResource(fetchTrip, 10000)
  usePageMeta({ title: trip ? `${trip.route.from_name} → ${trip.route.to_name}` : null })

  useEffect(() => { if (trip) setSeats((s) => s.filter((x) => !trip.taken.includes(x))) }, [trip, setSeats])
  useEffect(() => { if (user?.user_metadata?.full_name && !form.name) setForm((f) => ({ ...f, name: user.user_metadata.full_name })) }, [user, form.name, setForm])
  const journey = trip ? readBusJourney(params, trip) : null

  function toggle(code) {
    if (!seats.includes(code) && seats.length >= 10) { toast.info({ vi: C.vi.maxSeats, en: C.en.maxSeats }); return }
    setSeats((s) => (s.includes(code) ? s.filter((x) => x !== code) : [...s, code]))
  }

  function book(event) {
    event.preventDefault()
    if (!user) { openLogin(c.login); return }
    if (!seats.length || !trip.bookable || !trip.payment.online || error) return
    planBooking(buildCartItem)
  }

  if (error && !trip) return <div className="mx-auto max-w-[700px] px-5 py-16"><EmptyState icon={Warning} title={c.notFound} body={busError(error, lang)} action={<button type="button" onClick={load} className="rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{lang === 'vi' ? 'Thử lại' : 'Retry'}</button>} /></div>
  if (!trip) return <div className="py-16"><Spinner label="…" /></div>

  const r = trip.route
  const total = trip.price * seats.length
  const operatorFilter = params.get('operator') === trip.operator.id ? `&operator=${encodeURIComponent(trip.operator.id)}` : ''
  return (
    <div className="stagger-in service-page max-w-[1080px]">
      <Link to={journey ? busJourneySearch(journey, wanted, params.get('operator') === trip.operator.id ? trip.operator.id : null) : `/bus?from=${r.from_stop}&to=${r.to_stop}&date=${new Date(trip.departs_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })}&people=${wanted}${operatorFilter}`}
        className="mb-6 flex w-fit items-center gap-2 font-utility text-md font-semibold text-ink-muted hover:text-chili"><ArrowLeft size={16} /> {c.back}</Link>
      <span className="eyebrow eyebrow-tick">{serviceDisplayName(trip.operator.name,lang)}</span>
      {journey && <p className="mt-3 rounded-xl border border-line bg-surface p-3 text-sm">{lang === 'vi' ? `Đang chọn ghế ${journey.direction === 'out' ? 'lượt đi' : 'lượt về'}. Lưu cả hai lượt vào giỏ để thanh toán chung sau khi tạo lịch trình.` : `Choosing ${journey.direction === 'out' ? 'outbound' : 'return'} seats. Save both legs to pay together after completing your itinerary.`}</p>}
      {error && <div role="alert" className="mt-4 rounded-xl border border-lantern/40 bg-lantern/10 p-3 text-sm"><p>{lang === 'vi' ? 'Chưa cập nhật được sơ đồ ghế. Hãy thử lại trước khi giữ ghế.' : 'Could not refresh the seats. Retry before reserving.'}</p><button type="button" onClick={load} className="mt-2 text-chili underline">{lang === 'vi' ? 'Thử lại' : 'Retry'}</button></div>}
      {trip.operator.is_simulated && <BusSimulationNotice lang={lang} />}
      <BookingProgress stage={1} lang={lang} selectionLabel={lang==='vi'?'Chọn chuyến':'Choose departure'} detailsLabel={lang==='vi'?'Ghế & hành khách':'Seats & passengers'} />
      <h1 className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-bold md:text-3xl">{r.from_name} <ArrowRight size={24} /> {r.to_name}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-muted">
        <span className="font-semibold text-ink">{busDate(trip.departs_at, lang)} · {busTime(trip.departs_at, lang)} → {busTime(trip.arrives_at, lang)}</span>
        <span className="flex items-center gap-1"><Clock size={14} /> {busDuration(r.duration_minutes, lang)}</span>
        <span className="flex items-center gap-1"><Bus size={14} /> {serviceDisplayName(trip.vehicle.name,lang)} · {VEHICLE_KINDS[trip.vehicle.kind]?.[lang]}</span>
      </p>
      <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-muted"><MapPin size={14} className="mt-0.5 shrink-0" /> {c.pickup}: {r.pickup} · {c.dropoff}: {r.dropoff}</p>
      {r.note && <p className="mt-1 text-sm text-ink-muted">{r.note}</p>}

      {!trip.bookable ? <div className="mt-8"><EmptyState icon={Warning} title={c.closed} /></div> : (
        <form onSubmit={book} className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-2xl border border-line bg-surface p-4 shadow-soft sm:p-5">
            <h2 className="font-bold">{c.pickSeats}</h2>
            <p className="mb-4 text-sm text-ink-muted">{c.pickHint(wanted)}</p>
            <SeatMap layout={trip.layout} taken={trip.taken} selected={seats} onSeat={toggle} lang={lang} />
            {seats.length>0&&<button type="button" onClick={()=>focusBookingStep('bus-passenger-details')} className="mt-4 min-h-11 w-full rounded-full bg-chili px-4 py-2.5 text-sm font-semibold text-chili-ink">{lang==='vi'?'Tiếp tục: Thông tin hành khách':'Continue: passenger details'} · {seats.length} {lang==='vi'?'ghế':'seats'}</button>}
          </section>
          <aside id="bus-passenger-details" tabIndex={-1} className="flex scroll-mt-28 flex-col gap-4 outline-none">
            <section className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
              <h2 className="mb-3 font-bold">{c.passenger}</h2>
              <label className={label}>{c.name}<input required minLength={2} maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} autoComplete="name" /></label>
              <label className={`${label} mt-3`}>{c.phone}<input required type="tel" inputMode="tel" pattern="[0-9 +().-]{9,20}" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={field} autoComplete="tel" /></label>
              <p className="mt-1 text-xs text-ink-muted">{trip.operator.is_simulated ? (lang === 'vi' ? 'Có thể dùng thông tin thử nghiệm. Không có cuộc gọi đón khách.' : 'You can use test contact details. There is no pick-up call.') : c.phoneHint}</p>
            </section>
            <fieldset className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
              <legend className="px-1 font-bold">{c.pay}</legend>
              <p className="mt-2 text-sm text-ink-muted">{lang==='vi'?'Lưu lựa chọn trước; xem lịch trình và thanh toán chung ở bước cuối. Chưa giữ ghế hoặc thu tiền.':'Save your selection first, then review the itinerary and pay at the final step. No seat hold or charge yet.'}</p>
            </fieldset>
            <section className="rounded-2xl border border-line-strong bg-surface p-4 shadow-soft">
              <div className="flex justify-between text-sm"><span className="text-ink-muted">{c.seats}</span><span className="font-semibold">{seats.length ? [...seats].sort().join(', ') : c.none}</span></div>
              <div className="mt-1 flex justify-between text-sm"><span className="text-ink-muted">{busMoney(trip.price)} × {seats.length}</span></div>
              <div className="mt-2 flex items-baseline justify-between border-t border-dashed border-line pt-2"><span className="font-semibold">{c.total}</span><span className="font-utility text-xl font-bold text-chili">{busMoney(total)}</span></div>
              <button type="submit" disabled={!seats.length || !trip.bookable || Boolean(error) || !trip.payment.online} className="press mt-4 w-full rounded-full bg-chili px-5 py-3 font-utility text-md font-semibold text-chili-ink disabled:opacity-50">
                {(lang==='vi'?'Lưu vé & xem lịch trình':'Save selection & review itinerary')}
              </button>
              {(!trip.payment.online)&&<p role="status" className="mt-2 text-sm text-lantern">{lang==='vi'?'Chuyến này chưa hỗ trợ đơn thanh toán chung. Vui lòng chọn chuyến hỗ trợ QR.':'This departure does not support combined checkout. Choose a QR-enabled departure.'}</p>}
              <p className="mt-2 text-xs text-ink-muted">{trip.operator.is_simulated ? (lang === 'vi' ? 'Vé tự xác nhận khi đơn hoàn tất và còn đủ ghế. Không thu tiền vé xe.' : 'Tickets confirm automatically at checkout if seats are available. No bus fare is charged.') : c.cancelPolicy(r.free_cancel_hours)}</p>
            </section>
          </aside>
        </form>
      )}
    </div>
  )
}
