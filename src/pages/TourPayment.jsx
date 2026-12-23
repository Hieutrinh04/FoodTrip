import PaymentItineraryGate from '../components/checkout/PaymentItineraryGate.jsx'
import TripOrderPaymentLink from '../components/checkout/TripOrderPaymentLink.jsx'
import { useBusResource } from '../hooks/useBusResource.js'
import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle, Compass, Lock, QrCode, SpinnerGap, Warning } from '@phosphor-icons/react'
import { getTourPayment } from '../lib/sepay.js'
import { tourDate } from '../lib/tours.js'
import CopyRow from '../components/booking/CopyRow.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const C = {
  vi: {
    back: 'Đặt chỗ của tôi', eyebrow: 'Thanh toán tour', title: 'Quét mã để thanh toán tour',
    scan: 'Mở app ngân hàng, quét mã QR — số tiền và nội dung đã được điền sẵn.',
    orManual: 'Hoặc chuyển khoản thủ công',
    bank: 'Ngân hàng', account: 'Số tài khoản', holder: 'Chủ tài khoản', amount: 'Số tiền', content: 'Nội dung chuyển khoản',
    contentNote: 'Ghi đúng nội dung này — FoodTrip dựa vào nó để nhận ra đơn tour của bạn.',
    amountNote: 'Chuyển đúng số tiền. Thiếu tiền thì đơn chưa được ghi nhận đã thanh toán.',
    copy: 'Sao chép', copied: 'Đã chép',
    waiting: 'Đang chờ tiền về tài khoản…', waitingHint: 'Trang tự cập nhật khi nhận được tiền, thường trong vòng 1 phút. Bạn có thể đóng trang và quay lại sau.',
    paidTitle: 'Đã nhận thanh toán tour!', paidBody: 'Đơn vị tour đã được báo. Hẹn gặp bạn ở điểm hẹn.',
    refundedTitle: 'Tiền tour đã được hoàn',
    cancelled: 'Đơn tour đã huỷ', refundPending: 'Đang chờ hoàn tiền tour', departed: 'Chuyến đã khởi hành — liên hệ nhà tour để đối chiếu',
    notConfirmed: 'Đơn vị tour chưa xác nhận chỗ', notConfirmedBody: 'Bạn thanh toán sau khi đơn vị tour xác nhận, nên không phải chờ hoàn tiền nếu chuyến bị từ chối.',
    operatorCollects: 'Thanh toán trực tiếp cho đơn vị tour', operatorCollectsBody: 'Đơn này không thanh toán qua FoodTrip — bạn chọn trả trực tiếp, hoặc đơn vị chưa nhận thanh toán online. Hãy trả theo hướng dẫn của đơn vị tour.',
    mockTitle: 'Thanh toán tour chưa bật ở chế độ thử', mockBody: 'Hệ thống đang chạy chế độ thử SePay, chế độ này chỉ mô phỏng thanh toán phòng.',
    noKey: 'Thanh toán chuyển khoản chưa được cấu hình trên máy chủ.', error: 'Chưa tải được thông tin thanh toán.', retry: 'Thử lại',
    loginTitle: 'Đăng nhập để thanh toán', loginCta: 'Đăng nhập',
    notFound: 'Không tìm thấy đơn tour này.', notYours: 'Đơn này thuộc về tài khoản khác.',
    viewBookings: 'Xem đặt chỗ của tôi', people: (n) => `${n} người`, lastChecked: (t) => `kiểm tra lúc ${t}`,
  },
  en: {
    back: 'My bookings', eyebrow: 'Tour payment', title: 'Scan to pay for your tour',
    scan: 'Open your banking app and scan the QR code — the amount and note are filled in.',
    orManual: 'Or transfer manually',
    bank: 'Bank', account: 'Account number', holder: 'Account holder', amount: 'Amount', content: 'Transfer note',
    contentNote: 'Use exactly this note — it is how FoodTrip recognises your tour reservation.',
    amountNote: 'Transfer the exact amount. A short payment is not recorded as paid.',
    copy: 'Copy', copied: 'Copied',
    waiting: 'Waiting for the transfer to arrive…', waitingHint: 'This page updates itself when the money arrives, usually within a minute. You can close it and come back.',
    paidTitle: 'Tour payment received!', paidBody: 'The operator has been told. See you at the meeting point.',
    refundedTitle: 'Your tour payment was refunded',
    cancelled: 'Tour reservation cancelled', refundPending: 'Tour refund pending', departed: 'Departure started — contact the operator',
    notConfirmed: 'The operator has not confirmed your seats yet', notConfirmedBody: 'You pay once the operator confirms, so a declined request never needs a refund.',
    operatorCollects: 'Pay the operator directly', operatorCollectsBody: 'This reservation is not paid through FoodTrip — you chose to pay the operator, or it does not take online payment yet. Pay as the operator explains.',
    mockTitle: 'Tour payment is off in test mode', mockBody: 'The server runs the SePay simulator, which only covers room bookings.',
    noKey: 'Bank-transfer payment is not configured on the server.', error: 'Could not load the payment details.', retry: 'Retry',
    loginTitle: 'Log in to pay', loginCta: 'Log in',
    notFound: 'This tour reservation was not found.', notYours: 'This reservation belongs to another account.',
    viewBookings: 'View my bookings', people: (n) => `${n} people`, lastChecked: (t) => `checked ${t}`,
  },
}

const POLL_MS = 4000
const formatVnd = (n) => `${Number(n).toLocaleString('vi-VN')}đ`

/**
 * Paying a confirmed tour reservation by bank transfer. The SePay webhook marks
 * it paid on the server; this page only shows the transfer details and polls.
 */
export default function TourPayment() {
  const { reservationId } = useParams()
  const { user } = useAuth()
  return <TourPaymentForAccount key={`${user?.id ?? 'guest'}-${reservationId}`} reservationId={reservationId} />
}

function TourPaymentForAccount({ reservationId }) {
  const { lang } = useLanguage()
  const c = C[lang]
  const { user, loading: authLoading } = useAuth()
  const [authOpen,setAuthOpen]=useState(false)
  const loader=useCallback(async()=>{
    if(!user)return {status:'auth-required'}
    return {...await getTourPayment(reservationId),checkedAt:Date.now()}
  },[reservationId,user])
  const {data,error,refresh:load}=useBusResource(loader,user?POLL_MS:0)
  const lastChecked=data?.checkedAt?new Date(data.checkedAt):null
  const state=error ? {status:error.message} : !data ? {status:'loading'} : data.status==='ok' ? {status:'waiting',payment:data,tour:data.tour} : data

  const viewBookings = <Link to="/bookings#tours" className="inline-flex items-center gap-2 rounded-full bg-chili px-6 py-[13px] font-utility text-md font-semibold text-chili-ink shadow-soft">{c.viewBookings}</Link>

  let body
  if (state.status === 'loading' || authLoading) body = <Spinner label="…" />
  else if (state.status === 'trip-order-only') body = <TripOrderPaymentLink orderId={state.tripOrderId} />
  else if (state.status === 'auth-required') {
    body = <EmptyState icon={Lock} title={c.loginTitle} action={<button type="button" onClick={() => setAuthOpen(true)} className="rounded-full bg-chili px-6 py-[13px] font-utility text-md font-semibold text-chili-ink">{c.loginCta}</button>} />
  } else if (state.status === 'paid') body = <EmptyState icon={CheckCircle} title={c.paidTitle} body={c.paidBody} action={viewBookings} />
  else if (state.status === 'refunded') body = <EmptyState icon={CheckCircle} title={c.refundedTitle} action={viewBookings} />
  else if (state.status === 'cancelled') body=<EmptyState icon={Compass} title={c.cancelled} action={viewBookings} />
  else if (state.status === 'refund-pending') body=<EmptyState icon={Compass} title={c.refundPending} action={viewBookings} />
  else if (state.status === 'departure-started') body=<EmptyState icon={Compass} title={c.departed} action={viewBookings} />
  else if (state.status === 'not-confirmed') body = <EmptyState icon={Compass} title={c.notConfirmed} body={c.notConfirmedBody} action={viewBookings} />
  else if (state.status === 'operator-collects') body = <EmptyState icon={Compass} title={c.operatorCollects} body={c.operatorCollectsBody} action={viewBookings} />
  else if (state.status === 'mock-unsupported') body = <EmptyState icon={Warning} title={c.mockTitle} body={c.mockBody} action={viewBookings} />
  else if (state.status === 'no-key') body = <EmptyState icon={Warning} title={c.noKey} action={viewBookings} />
  else if (state.status === 'not-found' || state.status === 'not-your-booking') {
    body = <EmptyState icon={Compass} title={state.status === 'not-found' ? c.notFound : c.notYours} action={viewBookings} />
  } else if (state.status !== 'waiting') {
    body = <EmptyState icon={Warning} title={c.error} action={<button type="button" onClick={load} className="rounded-full border border-line px-5 py-2.5 font-utility text-sm font-semibold">{c.retry}</button>} />
  } else {
    const { payment, tour } = state
    body = (
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(260px,320px)_minmax(0,1fr)]">
        <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-4 text-center sm:p-5">
          <div className="mb-3 flex items-center gap-2 font-utility text-xs font-bold uppercase tracking-wide text-ink-muted"><QrCode size={16} /> VietQR</div>
          <img src={payment.qrUrl} alt={`VietQR ${formatVnd(payment.amount)} ${payment.content}`} width={260} height={260} className="aspect-square w-full max-w-[260px] rounded-xl bg-white p-2" />
          <p className="mt-3 text-sm text-ink-muted">{c.scan}</p>
          <div className="mt-4 w-full rounded-xl bg-paper-2 px-3 py-2.5 text-left">
            <div className="font-display text-md font-bold">{tour?.title}</div>
            <div className="mt-1 font-utility text-xs text-ink-muted">{tour?.startsAt ? tourDate(tour.startsAt, lang) : ''} · {c.people(tour?.seats ?? 0)}</div>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <div role="status" aria-live="polite" className="flex items-start gap-3 rounded-2xl border border-lantern/40 bg-lantern/10 p-4">
            <SpinnerGap size={20} className="mt-0.5 shrink-0 animate-spin text-lantern" />
            <div>
              <div className="font-semibold">{c.waiting}</div>
              <p className="text-sm text-ink-muted">{payment.receivedAmount>0 && <span className="mb-1 block font-semibold">{lang==='vi'?`Đã nhận ${formatVnd(payment.receivedAmount)}. Còn cần thanh toán ${formatVnd(payment.amount)}.`:`Received ${formatVnd(payment.receivedAmount)}. Remaining ${formatVnd(payment.amount)}.`}</span>}{c.waitingHint}{lastChecked && <span className="text-ink-faint"> · {c.lastChecked(lastChecked.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-GB'))}</span>}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-surface px-4 py-1 sm:px-5">
            <div className="pt-3 font-utility text-xs font-bold uppercase tracking-wide text-ink-muted">{c.orManual}</div>
            <CopyRow c={c} label={c.bank} value={payment.bank} />
            <CopyRow c={c} label={c.account} value={payment.accountNumber} />
            {payment.accountName && <CopyRow c={c} label={c.holder} value={payment.accountName} />}
            <CopyRow c={c} label={c.amount} value={payment.amount} display={formatVnd(payment.amount)} note={c.amountNote} strong />
            <CopyRow c={c} label={c.content} value={payment.content} note={c.contentNote} strong />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="stagger-in service-page max-w-[920px]">
      <Link to="/bookings#tours" className="mb-6 flex w-fit items-center gap-2 font-utility text-md font-semibold text-ink-muted transition-colors hover:text-chili">
        <ArrowLeft size={16} /> {c.back}
      </Link>
      <span className="eyebrow eyebrow-tick">{c.eyebrow}</span>
      <h1 className="mb-6 mt-2 text-3xl font-bold">{c.title}</h1>
      {state.status==='waiting'?<PaymentItineraryGate signature={JSON.stringify([reservationId,state.payment?.totalAmount])} rows={[{title:state.tour?.title??c.title,summary:[state.tour?.startsAt?tourDate(state.tour.startsAt,lang):'',c.people(state.tour?.seats??0)].filter(Boolean).join(' · '),total:state.payment?.catalogueAmount??state.payment?.totalAmount??state.payment?.amount}]}>{body}</PaymentItineraryGate>:body}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  )
}
