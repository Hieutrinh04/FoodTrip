import { useBusResource } from '../../hooks/useBusResource.js'
import { useTourReservationFocus } from '../../hooks/useTourReservationFocus.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowSquareOut, CalendarBlank, Compass, MapPin, QrCode, Storefront, X } from '@phosphor-icons/react'
import { tourRpc, tourError, tourMoney, tourDate, tourStatusLabel, tourCanPay, tourCancelMode, tourPaymentLabel, cancelPaidTour, setTourRefundAccount, chooseTourPayment } from '../../lib/tours.js'
import { tourReviewable } from '../../lib/reviews.js'
import ReviewForm from '../reviews/ReviewForm.jsx'
import { partyLabel } from '../../lib/tourPricing.js'

const STATUS_STYLE = {
  requested: 'bg-lantern/20 text-lantern',
  confirmed: 'bg-herb/15 text-herb',
  cancelled: 'bg-paper-2 text-ink-muted',
  completed: 'bg-paper-2 text-ink-muted',
}

const C = {
  vi: {
    title: 'Tour đã giữ chỗ',
    hint: 'Bạn thanh toán sau khi đơn vị tour xác nhận chỗ. Tour đã thanh toán được hoàn đủ nếu đơn vị huỷ, hoặc nếu bạn huỷ trước giờ khởi hành ít nhất 48 giờ.',
    pay: 'Thanh toán', payOffline: 'Đơn vị tour tự thu tiền — làm theo hướng dẫn của đơn vị.',
    payDirect: (amount) => `Bạn trả ${amount} trực tiếp cho đơn vị tour (theo hướng dẫn của đơn vị hoặc vào ngày đi).`,
    toDirect: 'Đổi sang trả trực tiếp cho đơn vị', toOnline: 'Đổi sang thanh toán online qua FoodTrip',
    tooLate: 'Đã thanh toán và còn dưới 48 giờ: liên hệ đơn vị tour để huỷ.',
    refundTitle: 'Tài khoản nhận hoàn tiền', bank: 'Ngân hàng', account: 'Số tài khoản', holder: 'Chủ tài khoản', sendRefund: 'Huỷ và nhận hoàn tiền', saveAccount: 'Lưu tài khoản', confirmPaidCancel: 'Huỷ tour đã thanh toán? Bạn được hoàn đủ tiền vào tài khoản đã nhập.', refundPending: 'Đang chờ hoàn tiền', needAccount: 'Nhập tài khoản để FoodTrip hoàn tiền cho bạn.', paidCancelNote: 'Khách huỷ tour đã thanh toán',
    empty: 'Chưa giữ chỗ tour nào. Tour được chọn ngay trong bước "Tour & trải nghiệm" khi tạo lịch trình.',
    plan: 'Tạo lịch trình',
    people: (n) => `${n} người`,
    cancel: 'Huỷ giữ chỗ', confirmCancel: 'Huỷ giữ chỗ tour này? Chỗ sẽ được trả lại cho chuyến.',
    loading: 'Đang tải tour đã đặt…', retry: 'Tải lại danh sách tour',
    tourPage: 'Trang tour', cancelNote: 'Khách hủy yêu cầu chưa thanh toán',
    acceptedTerms: 'Nội dung tại thời điểm giữ chỗ', programme: 'Lịch trình', included: 'Bao gồm', notIncluded: 'Không bao gồm', policy: 'Chính sách',
  },
  en: {
    title: 'Reserved tours',
    hint: 'You pay once the operator confirms. A paid tour is refunded in full if the operator cancels, or if you cancel at least 48 hours before it starts.',
    pay: 'Pay', payOffline: 'This operator takes payment itself — follow its instructions.',
    payDirect: (amount) => `You pay ${amount} directly to the operator (as they explain, or on the day).`,
    toDirect: 'Switch to paying the operator', toOnline: 'Switch to paying online through FoodTrip',
    tooLate: 'Paid and less than 48 hours to go: contact the operator to cancel.',
    refundTitle: 'Refund account', bank: 'Bank', account: 'Account number', holder: 'Account holder', sendRefund: 'Cancel and get a refund', saveAccount: 'Save account', confirmPaidCancel: 'Cancel this paid tour? You get a full refund to the account entered.', refundPending: 'Refund pending', needAccount: 'Enter an account so FoodTrip can refund you.', paidCancelNote: 'Guest cancelled a paid tour',
    empty: 'No tour reservations yet. Tours are chosen in the "Tours & experiences" step when you plan a trip.',
    plan: 'Plan a trip',
    people: (n) => `${n} people`,
    cancel: 'Cancel reservation', confirmCancel: 'Cancel this tour reservation? The seats go back to the departure.',
    loading: 'Loading reserved tours…', retry: 'Reload tour reservations',
    tourPage: 'Tour page', cancelNote: 'Guest cancelled an unpaid request',
    acceptedTerms: 'Terms accepted when reserved', programme: 'Programme', included: 'Included', notIncluded: 'Not included', policy: 'Policies',
  },
}

/** Bank, account and holder for a refund; the server validates them again. */
function RefundAccountForm({ c, submitLabel, hint, onSubmit, onError }) {
  const [acc, setAcc] = useState({ bank: '', account: '', holder: '' })
  const [busy, setBusy] = useState(false)
  const submitting=useRef(false)
  const field = (key, label, extra = {}) => (
    <label className="block text-2xs text-ink-muted">{label}
      <input value={acc[key]} onChange={(e) => setAcc((a) => ({ ...a, [key]: e.target.value }))} required className="mt-0.5 w-full rounded-lg border border-line bg-paper px-2 py-1.5 text-sm text-ink" {...extra} />
    </label>
  )
  async function submit(e) {
    e.preventDefault()
    if(submitting.current)return
    submitting.current=true
    setBusy(true)
    try { await onSubmit(acc) } catch (err) { onError(err) } finally {submitting.current=false;setBusy(false)}
  }
  return (
    <form onSubmit={submit} className="space-y-1.5 rounded-lg border border-line bg-paper-2 p-3">
      <div className="text-sm font-semibold">{c.refundTitle}</div>
      {hint && <p className="text-2xs text-ink-muted">{hint}</p>}
      {field('bank', c.bank, { minLength: 2 })}
      {field('account', c.account, { inputMode: 'numeric', pattern: '[0-9]{6,20}' })}
      {field('holder', c.holder, { minLength: 2 })}
      <button type="submit" disabled={busy} className="rounded-full bg-chili px-4 py-1.5 font-utility text-2xs font-semibold text-chili-ink disabled:opacity-50">{submitLabel}</button>
    </form>
  )
}

/** The signed-in traveller's tour requests, inside "My bookings". */
export default function MyTourReservations({ lang, reviews = new Map(), onReviewed }) {
  const c = C[lang]
  const loader=useCallback(()=>tourRpc('tour_my_reservations'),[])
  const {data:rows,error:readError,refresh}=useBusResource(loader,10000)
  const {selected,prefix}=useTourReservationFocus(rows)
  const [error,setError]=useState('')
  const [busyId,setBusyId]=useState(null)
  const mutation=useRef(false)
  const [cancelling,setCancelling]=useState(null)
  const {hash}=useLocation()
  const setTick=refresh
  const jumped=useRef(false)
  useEffect(()=>{jumped.current=false},[hash])

  // Arriving from the planner at /bookings#tours: the section only exists once
  // the list has loaded, so the browser cannot jump to it by itself.
  useEffect(() => {
    if(rows && hash==='#tours' && !selected && !jumped.current){jumped.current=true;document.getElementById('tours')?.scrollIntoView({behavior:'smooth'})}
  }, [rows, hash, selected])

  async function cancel(id) {
    if(mutation.current || !window.confirm(c.confirmCancel))return
    mutation.current=true
    setError('')
    setBusyId(id)
    try {
      await tourRpc('tour_set_reservation', { p_booking: id, p_status: 'cancelled', p_note: c.cancelNote })
      setTick((n) => n + 1)
    } catch (e) {
      setError(tourError(e, lang));refresh()
    } finally {
      mutation.current=false
      setBusyId(null)
    }
  }

  async function switchPayment(r, method) {
    if(mutation.current)return
    mutation.current=true
    setError('')
    setBusyId(r.id)
    try {
      await chooseTourPayment(r.id, method)
      setTick((n) => n + 1)
    } catch (e) {
      setError(tourError(e, lang));refresh()
    } finally {
      mutation.current=false
      setBusyId(null)
    }
  }

  return (
    <section id="tours" className="mt-14 scroll-mt-24">
      <h2 className="flex items-center gap-2 text-2xl font-bold"><Compass size={22} className="text-herb" />{c.title}</h2>
      <p className="mt-1 mb-5 text-sm text-ink-muted">{c.hint}</p>
      {!rows && !error && !readError && <p role="status">{c.loading}</p>}
      {(error || readError) && <div role="alert" className="mb-4 text-sm text-chili"><p>{error || tourError(readError,lang)}</p><button className="mt-2 underline" onClick={()=>{setError('');refresh()}}>{c.retry}</button></div>}
      {rows && rows.length === 0 && !error && !readError && (
        <p className="text-md text-ink-muted">
          {c.empty} <Link to="/plan" className="font-semibold text-chili hover:underline">{c.plan} →</Link>
        </p>
      )}
      {rows && rows.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {rows.map((r) => (
            <article key={r.id} id={prefix+r.id} className={`flex scroll-mt-24 flex-col gap-2.5 rounded-xl border border-line bg-surface p-5 ${selected===r.id?'ring-2 ring-chili':''}`}>
              {selected===r.id && <p className="text-xs font-semibold text-chili">{lang==='vi'?'Đơn tour từ thông báo':'Tour booking from notification'}</p>}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {r.tour_id ? <Link to={`/tour/${r.tour_id}`} className="text-base font-bold hover:text-chili">{r.title}</Link> : <div className="text-base font-bold">{r.title}</div>}
                  <div className="mt-0.5 text-xs text-ink-faint">{r.operator_name}</div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 font-utility text-2xs font-bold uppercase tracking-wide ${STATUS_STYLE[r.status] ?? ''}`}>{tourStatusLabel(r.status, lang)}</span>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-ink-muted"><CalendarBlank size={14} className="shrink-0 text-herb" />{tourDate(r.starts_at, lang)}</div>
              <div className="flex items-start gap-1.5 text-sm text-ink-muted"><MapPin size={14} className="mt-0.5 shrink-0 text-chili" />{r.meeting_point}</div>
              <div className="text-sm">{partyLabel(r, (vi, en) => (lang === 'vi' ? vi : en))} · <span className="font-bold tabular text-chili">{tourMoney(r.total_price)}</span>
                {r.status !== 'requested' && <span className={`ml-2 rounded-full px-2 py-0.5 font-utility text-micro font-semibold ${r.payment_status === 'paid' ? 'bg-herb/15 text-herb' : 'bg-paper-2 text-ink-muted'}`}>{tourPaymentLabel(r, lang)}</span>}
              </div>
              {tourCanPay(r) && (r.online_payment
                ? <Link to={`/pay/tour/${r.id}`} className="inline-flex items-center gap-1.5 self-start rounded-full bg-chili px-4 py-2 font-utility text-sm font-semibold text-chili-ink shadow-soft"><QrCode size={14} />{c.pay} {tourMoney(r.total_price)}</Link>
                : <p className="flex items-start gap-1.5 text-2xs text-ink-muted"><Storefront size={12} className="mt-0.5 shrink-0 text-herb" />{r.payment_method === 'direct' ? c.payDirect(tourMoney(r.total_price)) : c.payOffline}</p>)}
              {r.status === 'requested' && r.payment_method === 'direct' && <p className="flex items-start gap-1.5 text-2xs text-ink-muted"><Storefront size={12} className="mt-0.5 shrink-0 text-herb" />{c.payDirect(tourMoney(r.total_price))}</p>}
              {/* While nothing is paid, the traveller may switch between the ways the operator offers. */}
              {['requested', 'confirmed'].includes(r.status) && (r.payment_status ?? 'unpaid') === 'unpaid' && r.payment_options?.online && r.payment_options?.direct && new Date(r.starts_at) > new Date() && (
                <button type="button" disabled={busyId === r.id} onClick={() => switchPayment(r, r.online_payment ? 'direct' : 'online')}
                  className="self-start font-utility text-xs font-semibold text-chili hover:underline disabled:opacity-60">
                  {r.online_payment ? c.toDirect : c.toOnline}
                </button>
              )}
              {r.refund_status === 'pending' && !r.refund_account && (
                <RefundAccountForm c={c} submitLabel={c.saveAccount} hint={c.needAccount}
                  onSubmit={async (acc) => {setError(''); await setTourRefundAccount(r.id, acc); setTick((n) => n + 1) }} onError={(e) => {setError(tourError(e,lang));refresh()}} />
              )}
              {r.refund_amount>0 && ['pending','completed'].includes(r.refund_status) && <p className="text-sm font-semibold">{lang==='vi'?'Tiền hoàn':'Refund amount'}: {tourMoney(r.refund_amount)}</p>}
              {r.note && <p className="text-sm text-ink-muted">{r.note}</p>}
              {r.tour_snapshot && Object.keys(r.tour_snapshot).length > 0 && (
                <details className="rounded-lg bg-paper-2 px-3 py-2 text-sm text-ink-muted">
                  <summary className="cursor-pointer font-semibold text-ink">{c.acceptedTerms}</summary>
                  <div className="mt-2 space-y-2">
                    {r.tour_snapshot.summary && <p>{r.tour_snapshot.summary}</p>}
                    {r.tour_snapshot.schedule?.length > 0 && <div><b className="text-ink">{c.programme}:</b>{r.tour_snapshot.schedule.map((item, index) => <p key={`${item.title}-${index}`} className="mt-1">{item.title}{item.meals ? ` · ${item.meals}` : ''}{item.body ? ` — ${item.body}` : ''}</p>)}</div>}
                    {r.tour_snapshot.includes?.length > 0 && <p><b className="text-ink">{c.included}:</b> {r.tour_snapshot.includes.join(', ')}</p>}
                    {r.tour_snapshot.excludes?.length > 0 && <p><b className="text-ink">{c.notIncluded}:</b> {r.tour_snapshot.excludes.join(', ')}</p>}
                    {(r.tour_snapshot.child_policy || r.tour_snapshot.cancel_policy || r.tour_snapshot.notes) && <div><b className="text-ink">{c.policy}:</b>{[r.tour_snapshot.child_policy, r.tour_snapshot.cancel_policy, r.tour_snapshot.notes].filter(Boolean).map((text) => <p key={text} className="mt-1">{text}</p>)}</div>}
                  </div>
                </details>
              )}
              {(reviews.has(r.id) || tourReviewable(r)) && (
                <ReviewForm kind="tour" refId={r.id} review={reviews.get(r.id)} lang={lang} onSaved={onReviewed} />
              )}
              {r.tour_id && <Link to={`/tour/${r.tour_id}`} className="inline-flex items-center gap-1 self-start font-utility text-xs font-semibold text-chili hover:underline">{c.tourPage}<ArrowSquareOut size={12} /></Link>}
              {tourCancelMode(r) === 'too-late' && <p className="mt-auto text-2xs text-ink-muted">{c.tooLate}</p>}
              {tourCancelMode(r) === 'refund' && (cancelling === r.id
                ? <RefundAccountForm c={c} submitLabel={c.sendRefund}
                    onSubmit={async (acc) => {setError(''); if (!window.confirm(c.confirmPaidCancel)) return; await cancelPaidTour(r.id, acc, c.paidCancelNote); setCancelling(null); setTick((n) => n + 1) }}
                    onError={(e) => {setError(tourError(e,lang));refresh()}} />
                : <button type="button" onClick={() => setCancelling(r.id)} className="mt-auto inline-flex items-center gap-1.5 self-start rounded-full border-[1.5px] border-line-strong px-4 py-2 font-utility text-sm font-semibold transition-colors hover:border-chili hover:text-chili"><X size={13} /> {c.cancel}</button>)}
              {tourCancelMode(r) === 'free' && (
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => cancel(r.id)}
                  className="mt-auto inline-flex items-center gap-1.5 self-start rounded-full border-[1.5px] border-line-strong px-4 py-2 font-utility text-sm font-semibold transition-colors hover:border-chili hover:text-chili disabled:opacity-60"
                >
                  <X size={13} /> {c.cancel}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
