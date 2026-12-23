import {serviceDisplayName} from '../lib/serviceDisplayName.js'
import PaymentItineraryGate from '../components/checkout/PaymentItineraryGate.jsx'
import {ticketItineraryRows} from '../lib/ticketItinerary.js'
import {useTripLinks} from '../hooks/useTripLinks.js'
import TripOrderPaymentLink,{TripLinkRetry} from '../components/checkout/TripOrderPaymentLink.jsx'

import { busTicketCopy } from '../lib/busTicketCopy.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { busJourneySearch, readBusJourney } from '../lib/busJourney.js'
import { ArrowLeft, ArrowRight, CheckCircle, Clock, MapPin, QrCode, SpinnerGap, Ticket, Warning, XCircle } from '@phosphor-icons/react'
import CopyRow from '../components/booking/CopyRow.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { TICKET_STATUS, busDate, busError, busMoney, busRefundQuote, busTime, cancelBusTicket, confirmSimulatedBusPayment, getBusPayment, getBusTicket, setBusRefundAccount } from '../lib/bus.js'
import BusSimulationNotice from '../components/bus/BusSimulationNotice.jsx'
import BusDemoTransferNotice from '../components/bus/BusDemoTransferNotice.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { useBusResource } from '../hooks/useBusResource.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const C = busTicketCopy

const field = 'mt-1.5 w-full rounded-xl border-[1.5px] border-line-strong bg-paper px-3.5 py-2.5 font-body text-base font-normal normal-case tracking-normal text-ink outline-none focus:border-chili'
const label = 'block font-utility text-xs font-medium text-ink-muted'

/** A bus ticket: the e-ticket itself, paying for it while held, and cancelling it. */
export default function BusTicket() {
  const { ticketId } = useParams()
  const { user } = useAuth()
  return <TicketForAccount key={`${user?.id ?? 'guest'}:${ticketId}`} ticketId={ticketId} />
}

function TicketForAccount({ ticketId }) {
  const [params] = useSearchParams()
  const { lang } = useLanguage()
  const c = C[lang]
  const {links,error:linkError,refresh:retryLinks}=useTripLinks({ref:ticketId})
  const linked=links?.find(i=>i.kind==='bus')
  const [pollMs, setPollMs] = useState(4000)
  const fetchTicket = useCallback(() => getBusTicket(ticketId), [ticketId])
  const { data: ticket, error, refresh: load, commit: setTicket } = useBusResource(fetchTicket, pollMs)
  const lockedToOrder=ticket?.status==='held' && (!links||linkError||linked)
  useEffect(() => {
    setPollMs(ticket?.status === 'held' ? 4000 : ticket?.status === 'confirmed' || ticket?.payment_status === 'refund_pending' ? 10000 : 0)
  }, [ticket?.status, ticket?.payment_status])
  const retry = <button type="button" onClick={load} className="rounded-full border border-line-strong px-5 py-2.5 font-utility text-sm font-semibold">{c.retry}</button>
  if (error && !ticket) return <div className="mx-auto max-w-[700px] px-5 py-16"><EmptyState icon={Warning} title={c.loadError} body={busError(error, lang)} action={retry} /></div>
  if (!ticket) return <div className="py-16"><Spinner label="…" /></div>
  if (ticket.roundtrip_id) return <Navigate to={`/bus/roundtrip/ticket/${ticket.roundtrip_id}`} replace />
  const trip = ticket.trip, r = trip.route
  const journey = readBusJourney(params, trip)
  const journeyOperator = params.get('operator') === trip.operator.id ? trip.operator.id : null
  const simulated = Boolean(ticket.is_simulated)
  const status = TICKET_STATUS[ticket.status]?.[lang] ?? ticket.status
  const tone = ['confirmed', 'boarded'].includes(ticket.status) ? 'bg-herb/15 text-herb' : ticket.status === 'held' ? 'bg-lantern/15 text-lantern' : 'bg-line text-ink-muted'

  return (
    <div className="stagger-in service-page max-w-[920px]">
      <Link to="/bookings#bus" className="mb-6 flex w-fit items-center gap-2 font-utility text-md font-semibold text-ink-muted hover:text-chili"><ArrowLeft size={16} /> {c.back}</Link>
      <span className="eyebrow eyebrow-tick">{c.eyebrow}</span>
      <h1 className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-bold md:text-3xl">{r.from_name} <ArrowRight size={24} /> {r.to_name}</h1>
      {simulated && <BusSimulationNotice lang={lang} />}
      <BusDemoTransferNotice ticket={ticket} lang={lang} />
      {error && <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-lantern/40 bg-lantern/10 p-4 text-sm"><p>{c.loadError}</p>{retry}</div>}

      <article className="mt-6 overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-soft" data-testid="bus-ticket">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-line px-5 py-4">
          <div className="flex items-center gap-2 font-semibold"><Ticket size={20} className="text-chili" /> {serviceDisplayName(trip.operator.name,lang)}</div>
          <span className={`rounded-full px-3 py-1 font-utility text-2xs font-bold ${tone}`}>{status}</span>
        </div>
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          <div>
            <p className="font-display text-2xl font-bold tabular">{busTime(trip.departs_at, lang)} <span className="text-ink-faint">→</span> {busTime(trip.arrives_at, lang)}</p>
            <p className="text-ink-muted">{busDate(trip.departs_at, lang)} · {serviceDisplayName(trip.vehicle.name,lang)}</p>
            <p className="mt-2 flex items-start gap-1.5 text-sm"><MapPin size={14} className="mt-0.5 shrink-0 text-chili" /> {c.pickup}: {r.pickup}</p>
            <p className="flex items-start gap-1.5 text-sm"><MapPin size={14} className="mt-0.5 shrink-0" /> {c.dropoff}: {r.dropoff}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-ink-muted">{c.code}</dt><dd className="font-utility font-bold">{ticket.payment_code}</dd>
            <dt className="text-ink-muted">{c.seats}</dt><dd className="font-semibold">{ticket.seats.join(', ')}</dd>
            <dt className="text-ink-muted">{c.passenger}</dt><dd>{ticket.passenger_name} · {ticket.phone}</dd>
            <dt className="text-ink-muted">{c.total}</dt><dd className="font-utility font-bold text-chili">{busMoney(ticket.total_price)}</dd>
          </dl>
        </div>
        <div className="border-t border-dashed border-line px-5 py-3 text-sm">
          {ticket.payment_method === 'direct' && ticket.payment_status === 'unpaid' && ticket.status === 'confirmed' && <p>{simulated ? (lang === 'vi' ? 'Vé giả lập đã xác nhận. Không cần thanh toán hoặc đến điểm đón.' : 'Simulated ticket confirmed. No payment or travel is required.') : c.payDirect(busMoney(ticket.total_price))}</p>}
          {ticket.payment_status === 'paid' && <p className="flex items-center gap-1.5 text-herb"><CheckCircle size={16} /> {simulated ? (lang === 'vi' ? 'Đã xác nhận thanh toán giả lập · Không thu tiền thật' : 'Simulated payment confirmed · No real charge') : ticket.payment_method === 'direct' ? (lang === 'vi' ? 'Đã thanh toán trực tiếp cho nhà xe' : 'Paid directly to the operator') : c.paid}</p>}
          {ticket.payment_status === 'refund_pending' && <p>{c.refundPending(busMoney(ticket.refund_amount))}</p>}
          {ticket.payment_status === 'refunded' && <p>{simulated ? (lang === 'vi' ? `Đã hoàn ${busMoney(ticket.refund_amount)} giả lập. Không có giao dịch ngân hàng.` : `Simulated refund: ${busMoney(ticket.refund_amount)}. No bank transaction.`) : c.refunded(busMoney(ticket.refund_amount))}</p>}
          {ticket.status === 'expired' && <p className="flex items-center gap-1.5"><XCircle size={16} /> {c.expired} <Link to={`/bus/trip/${trip.id}`} className="font-semibold text-chili underline">{c.rebook}</Link></p>}
        </div>
      </article>

      {journey && <section className="mt-5 rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-bold">{lang === 'vi' ? `Vé ${journey.direction === 'out' ? 'lượt đi' : 'lượt về'} trong hành trình khứ hồi` : `${journey.direction === 'out' ? 'Outbound' : 'Return'} ticket for your round trip`}</h2>
        <p className="mt-2 text-sm text-ink-muted">{lang === 'vi' ? 'Vé này chỉ giữ ghế cho một lượt. Lượt còn lại được đặt, thanh toán và huỷ riêng theo chính sách của nhà xe.' : 'This ticket holds seats for one leg only. Book, pay and cancel the other leg separately under its operator policy.'}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          {!lockedToOrder && ['held', 'confirmed'].includes(ticket.status) && <Link to={busJourneySearch(journey, ticket.seats.length, journeyOperator, true)} className="inline-flex min-h-11 items-center rounded-full bg-chili px-5 py-2.5 text-sm font-semibold text-chili-ink">{lang === 'vi' ? `Tìm chuyến ${journey.direction === 'out' ? 'về' : 'đi'}` : `Find ${journey.direction === 'out' ? 'return' : 'outbound'} departures`}</Link>}
          <Link to={busJourneySearch(journey, ticket.seats.length, journeyOperator)} className="inline-flex min-h-11 items-center text-sm font-semibold text-chili underline">{lang === 'vi' ? 'Xem lại cả hai lượt' : 'View both legs'}</Link>
        </div>
      </section>}

      {linkError&&<TripLinkRetry retry={retryLinks}/>}
      {linked&&<TripOrderPaymentLink service={linked}/>}
      {!lockedToOrder && ticket.status === 'held' && (simulated
        ? <PaymentItineraryGate rows={ticketItineraryRows(ticket,lang)} signature={ticket.id}><SimulatedPayment ticket={ticket} c={c} lang={lang} onConfirmed={setTicket} onExpired={load} /></PaymentItineraryGate>
        : <HoldPayment ticket={ticket} c={c} onExpired={load} />)}
      {ticket.payment_status === 'refund_pending' && !ticket.refund_account_set && <RefundAccount ticket={ticket} c={c} lang={lang} onSaved={load} />}
      {!lockedToOrder && ['held', 'confirmed'].includes(ticket.status) && new Date(trip.departs_at) > new Date() && <CancelTicket ticket={ticket} c={c} lang={lang} onDone={setTicket} refreshTicket={load} />}
    </div>
  )
}

function SimulatedPayment({ ticket, c, lang, onConfirmed, onExpired }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  const left = Math.max(0, Math.floor((Date.parse(ticket.hold_until) - now) / 1000))
  useEffect(() => { if (left === 0) onExpired() }, [left, onExpired])
  async function confirm() {
    if (busy) return
    setBusy(true)
    setError(null)
    try { onConfirmed(await confirmSimulatedBusPayment(ticket.id)) }
    catch (e) { setError(busError(e, lang)) }
    finally { setBusy(false) }
  }
  return (
    <section className="mt-6 rounded-2xl border border-lantern/40 bg-surface p-5">
      <h2 className="text-xl font-bold">{lang === 'vi' ? 'Thanh toán giả lập trên FoodTrip' : 'Simulated payment on FoodTrip'}</h2>
      <p className="mt-2 text-sm text-ink-muted">{lang === 'vi' ? 'Xác nhận để hoàn tất vé thử. Không nhập thông tin ngân hàng và không chuyển khoản.' : 'Confirm to complete your test ticket. No bank details or transfer are needed.'}</p>
      <p role="status" className="mt-3 font-utility text-sm">{c.holdLeft(Math.floor(left / 60), left % 60)}</p>
      {error && <p role="alert" className="mt-3 text-sm text-chili">{error}</p>}
      <button type="button" disabled={busy || left === 0} onClick={confirm} className="mt-4 rounded-full bg-chili px-5 py-3 font-utility font-semibold text-chili-ink disabled:opacity-50">
        {busy ? (lang === 'vi' ? 'Đang xác nhận…' : 'Confirming…') : (lang === 'vi' ? 'Xác nhận thanh toán giả lập' : 'Confirm simulated payment')}
      </button>
    </section>
  )
}

export function HoldPayment(props) {
  const {lang}=useLanguage()
  const ticket=props.ticket
  return <PaymentItineraryGate rows={ticketItineraryRows(ticket,lang)} signature={JSON.stringify([ticket.id,ticket.total_price,ticket.transfer_total,ticket.payment_status])}><HeldPaymentDetails key={`${ticket.id}:${ticket.bank_received??ticket.received_amount??0}`} {...props}/></PaymentItineraryGate>
}

function HeldPaymentDetails({ ticket, c, onExpired, paymentLoader = getBusPayment }) {
  const fetchPayment = useCallback(() => paymentLoader(ticket.id), [ticket.id, paymentLoader])
  const { data: payment, error, refresh: load } = useBusResource(fetchPayment)
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const left = Math.max(0, Math.floor((Date.parse(ticket.hold_until) - now) / 1000))
  useEffect(() => { if (left === 0) onExpired() }, [left, onExpired])
  useEffect(() => {
    if (payment && !['ok', 'no-key', 'mock-unsupported', 'trip-order-only'].includes(payment.status)) onExpired()
  }, [payment, onExpired])

  if (left === 0) return <p role="status" className="mt-6 rounded-xl border border-line p-4">{c.expired}</p>
  if (!payment && !error) return <div className="mt-6"><Spinner label="…" /></div>
  if (error) return <div className="mt-6"><EmptyState icon={Warning} title={c.qrError} action={<button type="button" onClick={load} className="rounded-full border border-line px-5 py-2.5 font-utility text-sm font-semibold">{c.retry}</button>} /></div>
  if (payment.status === 'trip-order-only') return <TripOrderPaymentLink orderId={payment.tripOrderId} />
  if (payment.status === 'no-key') return <div className="mt-6"><EmptyState icon={Warning} title={c.noKey} /></div>
  if (payment.status !== 'ok') return <div className="mt-6"><EmptyState icon={Warning} title={c.qrError} action={<button type="button" onClick={load} className="rounded-full border border-line px-5 py-2.5 font-utility text-sm font-semibold">{c.retry}</button>} /></div>
  return (
    <section className="mt-6">
      <h2 className="mb-4 text-xl font-bold">{c.payTitle}</h2>
      <div className="grid gap-6 md:grid-cols-[300px_minmax(0,1fr)]">
        <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-4 text-center sm:p-5">
          <div className="mb-3 flex items-center gap-2 font-utility text-xs font-bold uppercase tracking-wide text-ink-muted"><QrCode size={16} /> VietQR</div>
          <img src={payment.qrUrl} alt={`VietQR ${busMoney(payment.amount)} ${payment.content}`} width={240} height={240} className="aspect-square w-full max-w-[240px] rounded-xl bg-white p-2" />
          <p className="mt-3 text-sm text-ink-muted">{c.scan}</p>
        </div>
        <div className="flex flex-col gap-4">
          <div role="status" aria-live="polite" className="flex items-start gap-3 rounded-2xl border border-lantern/40 bg-lantern/10 p-4">
            <SpinnerGap size={20} className="mt-0.5 shrink-0 animate-spin text-lantern" />
            <div>
              <div className="font-semibold">{c.waiting}</div>
              <p className="flex items-center gap-1.5 text-sm text-ink-muted"><Clock size={14} /> {c.holdLeft(Math.floor(left / 60), left % 60)} · {c.waitingHint}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-surface px-4 py-1 sm:px-5">
            <div className="pt-3 font-utility text-xs font-bold uppercase tracking-wide text-ink-muted">{c.orManual}</div>
            <CopyRow c={c} label={c.bank} value={payment.bank} />
            <CopyRow c={c} label={c.account} value={payment.accountNumber} />
            {payment.accountName && <CopyRow c={c} label={c.holder} value={payment.accountName} />}
            <CopyRow c={c} label={c.amount} value={payment.amount} display={busMoney(payment.amount)} note={c.amountNote} strong />
            <CopyRow c={c} label={c.content} value={payment.content} note={c.contentNote} strong />
          </div>
        </div>
      </div>
    </section>
  )
}

export function BankFields({ form, setForm, c }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className={label}>{c.refundBank}<input required value={form.bank} onChange={(e) => setForm({ ...form, bank: e.target.value })} className={field} /></label>
      <label className={label}>{c.refundAccount}<input required inputMode="numeric" pattern="[0-9]{6,20}" value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value.replace(/\D/g, '') })} className={field} /></label>
      <label className={label}>{c.refundHolder}<input required minLength={2} value={form.holder} onChange={(e) => setForm({ ...form, holder: e.target.value.toUpperCase() })} className={field} /></label>
    </div>
  )
}

function CancelTicket({ ticket, c, lang, onDone, refreshTicket }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ reason: '', bank: '', account: '', holder: '' })

  if (!open) {
    return (
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className="rounded-full border-[1.5px] border-line-strong px-5 py-2.5 font-utility text-sm font-semibold hover:border-chili hover:text-chili">{c.cancel}</button>
        {ticket.payment_status === 'paid' && <span className="text-sm text-ink-muted">{c.freeUntil(`${busTime(ticket.free_cancel_until, lang)} ${busDate(ticket.free_cancel_until, lang)}`)}</span>}
      </div>
    )
  }
  return <CancelTicketForm key={`${ticket.id}:${ticket.payment_status}:${ticket.status}`} ticket={ticket} c={c} lang={lang} onDone={onDone} refreshTicket={refreshTicket} form={form} setForm={setForm} close={() => setOpen(false)} />
}

function CancelTicketForm({ ticket, c, lang, onDone, refreshTicket, form, setForm, close }) {
  const toast = useToast()
  const fetchQuote = useCallback(() => busRefundQuote(ticket.id), [ticket.id])
  const { data: quote, error, refresh } = useBusResource(fetchQuote, 10000)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  async function submit(event) {
    event.preventDefault()
    if (submitting.current || !quote?.cancellable || error) return
    submitting.current = true
    setBusy(true)
    try {
      onDone(await cancelBusTicket(ticket.id, form, quote.quote_token))
      toast.success({ vi: C.vi.cancelled, en: C.en.cancelled })
    } catch (failure) {
      toast.error({ vi: busError(failure, 'vi'), en: busError(failure, 'en') })
      refresh()
      refreshTicket()
    } finally { submitting.current = false; setBusy(false) }
  }
  const refund = quote?.refund ?? 0
  return (
    <form onSubmit={submit} className="mt-6 rounded-2xl border border-chili/40 bg-surface p-5">
      <h2 className="font-bold">{c.cancelTitle}</h2>
      {error && <div role="alert" className="mt-3 text-sm"><p>{c.quoteError}</p><button type="button" onClick={refresh} className="mt-2 text-chili underline">{c.retry}</button></div>}
      <p className="mt-1 text-sm text-ink-muted">{!quote ? (error ? '' : '…') : !quote.cancellable ? quote.reason==='payment-in-progress'?busError({message:quote.reason},lang):c.cannotCancel : ticket.is_simulated
        ? (lang === 'vi' ? 'Huỷ vé thử và mở lại ghế. Nếu còn trong hạn hoàn, số tiền giả lập được hoàn tự động; không cần tài khoản ngân hàng.' : 'Cancel the test ticket and release the seats. Eligible simulated refunds are automatic; no bank account is needed.')
        : quote.unpaid ? c.unpaid : refund > 0 ? c.refund(busMoney(refund)) : c.noRefund}</p>
      <label className={`${label} mt-4`}>{c.reason}<input value={form.reason} maxLength={500} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={field} /></label>
      {refund > 0 && !ticket.is_simulated && <div className="mt-3"><BankFields form={form} setForm={setForm} c={c} /></div>}
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={busy || !quote?.cancellable || Boolean(error)} className="rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink disabled:opacity-50">{c.confirmCancel}</button>
        <button type="button" onClick={close} className="rounded-full border border-line px-5 py-2.5 font-utility text-sm font-semibold">{c.keep}</button>
      </div>
    </form>
  )
}

function RefundAccount({ ticket, c, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({ bank: '', account: '', holder: '' })
  async function submit(event) {
    event.preventDefault()
    try {
      await setBusRefundAccount(ticket.id, form)
      toast.success({ vi: C.vi.saved, en: C.en.saved })
      onSaved()
    } catch (error) {
      toast.error({ vi: busError(error, 'vi'), en: busError(error, 'en') })
    }
  }
  return (
    <form onSubmit={submit} className="mt-6 rounded-2xl border border-lantern/40 bg-surface p-5">
      <h2 className="mb-3 font-bold">{c.needAccount}</h2>
      <BankFields form={form} setForm={setForm} c={c} />
      <button type="submit" className="mt-4 rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{c.save}</button>
    </form>
  )
}
