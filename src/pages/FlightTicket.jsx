import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { useBusResource } from '../hooks/useBusResource.js'
import { airportName, cancelDemoFlightChecked, confirmDemoFlight, flightDate, flightError, flightMoney, flightServerNow, flightTime, getDemoFlightTicket, stampFlightRead } from '../lib/flights.js'
import FlightDemoNotice from '../components/booking/FlightDemoNotice.jsx'
import FlightBankPayment from '../components/booking/FlightBankPayment.jsx'
import FlightNotifications from '../components/booking/FlightNotifications.jsx'
import Spinner from '../components/ui/Spinner.jsx'

const flightStatus = (status, lang = 'vi') => ({ held: ['Đang giữ chỗ', 'Seats held'], confirmed: ['Đã xác nhận Demo', 'Demo confirmed'], cancelled: ['Đã huỷ', 'Cancelled'], expired: ['Hết hạn giữ chỗ', 'Hold expired'] }[status]?.[lang === 'vi' ? 0 : 1] || status)
const button = 'min-h-11 rounded-full border border-line-strong px-5 py-2.5 font-utility text-sm font-semibold disabled:opacity-50'
export default function FlightTicket() {
  const { ticketId } = useParams(), { user } = useAuth()
  return <Ticket key={`${user?.id}:${ticketId}`} id={ticketId} />
}
function Ticket({ id }) {
  const { lang } = useLanguage(), t = (vi, en) => lang === 'vi' ? vi : en
  const fetchTicket = useCallback(async() => stampFlightRead(await getDemoFlightTicket(id)), [id])
  const [poll, setPoll] = useState(4000)
  const { data: ticket, error, refresh, commit } = useBusResource(fetchTicket, poll)
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState(null), [cancelOpen, setCancelOpen] = useState(false)
  const [cancelToken,setCancelToken]=useState(null)
  const [now, setNow] = useState(Date.now()), locked = useRef(false)
  useEffect(() => { setPoll(ticket?.status === 'held' ? 4000 : ticket?.status === 'confirmed' ? 10000 : 0) }, [ticket?.status])
  useEffect(() => { if (!['held','confirmed'].includes(ticket?.status)) return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [ticket?.status])
  const serverNow=flightServerNow(ticket,now)
  const left = ticket?.hold_until ? Math.max(0, Math.floor((Date.parse(ticket.hold_until) - serverNow) / 1000)) : 0
  useEffect(()=>{if(cancelOpen&&ticket?.state_token!==cancelToken){setCancelOpen(false);setFailure(flightError(new Error('flight-booking-changed'),lang))}},[cancelOpen,ticket?.state_token,cancelToken,lang])
  useEffect(() => { if (ticket?.status === 'held' && left === 0) refresh() }, [left, ticket?.status, refresh])
  async function act(action) {
    if (locked.current) return
    locked.current = true; setBusy(true); setFailure(null)
    try { commit(stampFlightRead(await action(id))); setCancelOpen(false) }
    catch (err) { setFailure(flightError(err, lang)); refresh() }
    finally { locked.current = false; setBusy(false) }
  }
  return <div className="mx-auto max-w-[880px] px-5 py-10 md:px-8">
    <Link to="/bookings#flights" aria-label={t('Vé máy bay của tôi', 'My flight tickets')} className="mb-6 inline-block font-semibold text-chili">← {t('Vé máy bay của tôi', 'My flight tickets')}</Link>
    <h1 className="mb-4 text-3xl font-bold">{t('Vé máy bay Demo của bạn', 'Your Demo flight ticket')}</h1>
    <FlightDemoNotice lang={lang} bankPayment={ticket?.payment_mode==='bank_demo'} />
    {error && <div role="alert" className="mt-4 rounded-xl border border-line p-4"><p>{flightError(error, lang)}</p><button type="button" onClick={refresh} className={`${button} mt-2`}>{t('Thử lại', 'Retry')}</button></div>}
    {!ticket && !error && <div className="py-8"><Spinner label="…" /></div>}
    {ticket && <>
      <article data-testid="flight-ticket" className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-soft">
        <div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{t('Mã giữ chỗ Demo', 'Demo booking reference')}: FTD-{ticket.id.slice(0, 8).toUpperCase()}</p><p className="font-bold text-chili">{flightStatus(ticket.status, lang)}</p></div>
        <p className="mt-2 text-sm text-ink-muted">{ticket.passengers.join(' · ')} · {ticket.phone}</p>
        {ticket.legs.map((leg, index) => <div key={leg.id} className="mt-4 border-t border-dashed border-line pt-4">
          <h2 className="font-bold">{index === 0 ? t('Lượt đi', 'Outbound') : t('Lượt về', 'Return')}: {leg.origin} → {leg.destination}</h2>
          <p>{airportName(leg.origin, lang)} → {airportName(leg.destination, lang)}</p>
          <p className="mt-1 font-semibold tabular">{flightDate(leg.departs_at, lang)} · {flightTime(leg.departs_at, lang)} → {flightTime(leg.arrives_at, lang)}</p>
          <p className="text-sm text-ink-muted">{leg.number} · FoodTrip Air Demo</p>
          <ul className="mt-2 text-sm">{ticket.passengers.map((name, i) => <li key={i}>{name} · {t('Ghế', 'Seat')} {leg.seats[i]}</li>)}</ul>
        </div>)}
        <p className="mt-4 border-t border-line pt-4 font-bold">{t('Tổng giá Demo', 'Demo total')}: {flightMoney(ticket.total_price)}</p>
        {ticket.payment_mode!=='bank_demo'&&ticket.payment_status === 'paid' && <p className="mt-2 text-sm text-herb">{t('Đã xác nhận thanh toán Demo. Không có giao dịch ngân hàng.', 'Demo payment confirmed. No bank transaction occurred.')}</p>}
        {ticket.payment_mode!=='bank_demo'&&ticket.payment_status === 'refunded' && <p className="mt-2 text-sm text-herb">{t(`Đã hoàn ${flightMoney(ticket.refund_amount)} Demo. Không có tiền thật được chuyển.`, `${flightMoney(ticket.refund_amount)} in Demo funds refunded. No real money was moved.`)}</p>}
      </article>
      {ticket.payment_mode!=='bank_demo'&&ticket.status === 'held' && <section className="mt-5 rounded-2xl border border-lantern/40 bg-surface p-5">
        <h2 className="text-xl font-bold">{t('Thanh toán Demo', 'Demo payment')}</h2>
        <p role="status" className="mt-2 text-sm">{t('Còn giữ chỗ', 'Hold remaining')} {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
        <p className="mt-2 text-sm text-ink-muted">{t('Bấm xác nhận để thử luồng xuất vé Demo. Không quét QR hoặc chuyển khoản.', 'Confirm to try the Demo ticket flow. No QR or bank transfer is required.')}</p>
        <button type="button" disabled={busy || !!error || left === 0} onClick={() => act(confirmDemoFlight)} className={`${button} mt-4 bg-chili text-chili-ink`}>{t('Xác nhận thanh toán Demo', 'Confirm Demo payment')}</button>
      </section>}
      {failure && <p role="alert" className="mt-4 text-chili">{failure}</p>}
      {ticket.payment_mode!=='bank_demo'&&['held', 'confirmed'].includes(ticket.status) && new Date(ticket.legs[0].departs_at) > new Date(serverNow) && <div className="mt-5">
        {!cancelOpen ? <button type="button" disabled={busy||!!error} onClick={() => {setCancelToken(ticket.state_token);setCancelOpen(true)}} className={button}>{t('Huỷ vé Demo', 'Cancel Demo ticket')}</button> : <section className="rounded-xl border border-line p-4">
          <h2 className="font-bold">{t('Huỷ toàn bộ vé Demo này?', 'Cancel this entire Demo booking?')}</h2>
          <p className="mt-2 text-sm">{ticket.payment_status === 'paid' ? t(`Hoàn tự động ${flightMoney(ticket.total_price)} Demo; mở lại ghế cho cả hành trình.`, `Automatically refund ${flightMoney(ticket.total_price)} in Demo funds and release all itinerary seats.`) : t('Vé chưa thanh toán; huỷ miễn phí và mở lại ghế.', 'This unpaid Demo booking can be cancelled for free.')}</p>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy||!!error} onClick={() => act(()=>cancelDemoFlightChecked(id,cancelToken))} className={button}>{t('Xác nhận huỷ Demo', 'Confirm Demo cancellation')}</button><button type="button" disabled={busy} onClick={() => setCancelOpen(false)} className={button}>{t('Giữ vé', 'Keep ticket')}</button></div>
        </section>}
      </div>}
      {['expired', 'cancelled'].includes(ticket.status) && <Link to="/tickets?type=flight" className={`${button} mt-5 inline-block`}>{t('Tìm chuyến Demo khác', 'Find another Demo flight')}</Link>}
      {ticket.payment_mode==='bank_demo'&&<FlightBankPayment ticket={ticket} left={left} serverNow={serverNow} lang={lang} busy={busy} blocked={!!error} act={act} refresh={refresh}/>}
      <FlightNotifications id={id} version={ticket.state_token??`${ticket.status}:${ticket.payment_status}`} lang={lang}/>
    </>}
  </div>
}
