import { useEffect, useState } from 'react'
import { useToast } from '../components/ui/Toast.jsx'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Bed, MapPin, X, UserCircle, QrCode, Storefront } from '@phosphor-icons/react'
import { getMyBookings, cancelBooking } from '../lib/bookings.js'
import { FULFILLMENT } from '../lib/partner.js'
import EmptyState from '../components/ui/EmptyState.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import MyTourReservations from '../components/booking/MyTourReservations.jsx'
import MyBusTickets from '../components/booking/MyBusTickets.jsx'
import MyFlightTickets from '../components/booking/MyFlightTickets.jsx'
import BookingRefund from '../components/booking/BookingRefund.jsx'
import ReviewForm from '../components/reviews/ReviewForm.jsx'
import { myReviews, stayReviewable } from '../lib/reviews.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { fadeUp, staggerContainer } from '../motion/variants.js'

const C = {
  vi: {
    eyebrow: 'Đặt chỗ của tôi', title: 'Phòng, tour và vé của bạn.',
    loginTitle: 'Đăng nhập để xem đặt phòng',
    loginHint: 'Lịch sử đặt phòng của bạn sẽ xuất hiện ở đây.',
    loginCta: 'Đăng nhập',
    emptyTitle: 'Chưa có đặt phòng nào',
    empty: 'Tạo lịch trình để tìm cơ sở lưu trú phù hợp và đặt phòng.',
    emptyCta: 'Tạo lịch trình',
    loading: 'Đang tải đặt phòng…', cancel: 'Huỷ đặt phòng', pay: 'Thanh toán',
    hotelSays: 'Khách sạn:', rejectedNote: 'Khách sạn đã từ chối đơn này — FoodTrip hoàn lại toàn bộ tiền cho bạn.',
    rejectedAtHotel: 'Khách sạn đã từ chối đơn này. Bạn chưa trả tiền nên không có gì cần hoàn.',
    payAtHotel: 'Trả tại khách sạn',
    payAtHotelNote: (amount) => `Thanh toán ${amount} trực tiếp cho khách sạn khi nhận phòng. Đọc mã đặt phòng ở quầy lễ tân.`,
    paidAtHotel: 'Đã thanh toán trực tiếp tại khách sạn.',
    loadError: 'Chưa tải được đặt phòng. Kiểm tra kết nối rồi thử lại.', retry: 'Thử lại', cancelError: 'Chưa hủy được đơn; đơn có thể vừa đổi trạng thái. Hãy kiểm tra lại trước khi thử tiếp.',
    confirmCancel: 'Huỷ đặt phòng này?',
    status: { pending: 'Chờ thanh toán', paid: 'Đã thanh toán', failed: 'Thanh toán thất bại', cancelled: 'Đã huỷ', refunded: 'Đã hoàn tiền' },
    nights: (n) => (n === 1 ? '1 đêm' : `${n} đêm`),
  },
  en: {
    eyebrow: 'My bookings', title: 'Your rooms, tours and tickets.',
    loginTitle: 'Log in to see your bookings',
    loginHint: 'Your booking history will show up here.',
    loginCta: 'Log in',
    emptyTitle: 'No bookings yet',
    empty: 'Plan a trip to find a suitable property and book a room.',
    emptyCta: 'Plan a trip',
    loading: 'Loading your bookings…', cancel: 'Cancel booking', pay: 'Pay now',
    hotelSays: 'Hotel:', rejectedNote: 'The hotel declined this booking — FoodTrip refunds you in full.',
    rejectedAtHotel: 'The hotel declined this booking. You had not paid, so there is nothing to refund.',
    payAtHotel: 'Pay at hotel',
    payAtHotelNote: (amount) => `Pay ${amount} to the hotel when you check in. Give the booking code at the front desk.`,
    paidAtHotel: 'Paid at the hotel.',
    loadError: 'Could not load bookings. Check your connection and retry.', retry: 'Retry', cancelError: 'Could not cancel; the booking may have changed. Check its latest status before retrying.',
    confirmCancel: 'Cancel this booking?',
    status: { pending: 'Payment pending', paid: 'Paid', failed: 'Payment failed', cancelled: 'Cancelled', refunded: 'Refunded' },
    nights: (n) => (n === 1 ? '1 night' : `${n} nights`),
  },
}

const STATUS_STYLE = {
  pending: 'bg-lantern/20 text-lantern',
  paid: 'bg-herb text-herb-ink',
  failed: 'bg-chili/15 text-chili',
  cancelled: 'bg-paper-2 text-ink-faint',
  refunded: 'bg-ink/10 text-ink-muted',
}

function formatVnd(n) {
  return n.toLocaleString('vi-VN') + 'đ'
}

export default function MyBookings() {
  const { user } = useAuth()
  return <BookingsForAccount key={user?.id ?? 'guest'} />
}

function BookingsForAccount() {
  const toast = useToast()
  const { lang } = useLanguage()
  const c = C[lang]
  const { user, hasAuth } = useAuth()
  const [status, setStatus] = useState('loading') // loading | ready
  const [bookings, setBookings] = useState([])
  const [authOpen, setAuthOpen] = useState(false)
  const [revision, setRevision] = useState(0)
  const [cancelError, setCancelError] = useState(false)
  const [cancelling, setCancelling] = useState(null)
  // The traveller's reviews, by booking / reservation id (shared with the tour list below).
  const [reviews, setReviews] = useState(() => new Map())
  const [reviewTick, setReviewTick] = useState(0)

  useEffect(() => {
    if (!user) return undefined
    let active = true
    myReviews().then((map) => { if (active) setReviews(map) }).catch(() => { /* reviews are optional on this page */ })
    return () => { active = false }
  }, [user, reviewTick])

  useEffect(() => {
    if (!user) {
      setStatus('ready')
      setBookings([])
      return
    }
    setStatus('loading')
    let active = true
    getMyBookings(user.id).then((data) => {
      if (!active) return
      setBookings(data)
      setStatus('ready')
    }).catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [user, revision])

  async function handleCancel(id) {
    if (!window.confirm(c.confirmCancel)) return
    if (cancelling) return
    setCancelling(id); setCancelError(false)
    try {
      await cancelBooking(id)
      toast.success({ vi: 'Đã huỷ đơn đặt phòng.', en: 'Booking cancelled.' })
      setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, payment_status: 'cancelled' } : b)))
    } catch {
      // Already paid or cancelled elsewhere: show what the database has.
      setCancelError(true); setRevision((n) => n + 1)
    } finally { setCancelling(null) }
  }

  return (
    <div className="max-w-[1180px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <motion.div initial="hidden" animate="show" variants={staggerContainer(0.08)} className="max-w-[700px] mb-10">
        <motion.span variants={fadeUp} className="eyebrow eyebrow-tick">
          {c.eyebrow}
        </motion.span>
        <motion.h1 variants={fadeUp} className="text-3xl md:text-4xl font-bold leading-[1.15] mt-3">{c.title}</motion.h1>
      </motion.div>

      {!user && (
        <EmptyState
          icon={UserCircle}
          title={c.loginTitle}
          body={c.loginHint}
          action={hasAuth && (
            <button
              onClick={() => setAuthOpen(true)}
              className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[13px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow"
            >
              <UserCircle size={16} /> {c.loginCta}
            </button>
          )}
        />
      )}
      {user && status === 'loading' && <Spinner label={c.loading} />}
      {user && status === 'error' && <div role="alert" className="rounded-xl border border-line p-5"><p>{c.loadError}</p><button className="mt-3 text-chili underline" onClick={() => setRevision((n) => n + 1)}>{c.retry}</button></div>}
      {cancelError && <p role="alert" className="mb-4 text-chili">{c.cancelError}</p>}

      {user && status === 'ready' && (
        bookings.length === 0 ? (
          <EmptyState
            icon={Bed}
            title={c.emptyTitle}
            body={c.empty}
            action={(
              <Link
                to="/plan"
                className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[13px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow"
              >
                {c.emptyCta}
              </Link>
            )}
          />
        ) : (
          <motion.div initial="hidden" animate="show" variants={staggerContainer(0.06)} className="grid gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-3">
            {bookings.map((b) => (
              <motion.div key={b.id} variants={fadeUp} className="rounded-xl border border-line bg-surface p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-base truncate">{b.hotel_name}</div>
                    <div className="flex items-center gap-1 font-utility text-xs text-ink-faint mt-1 truncate">
                      <MapPin size={12} className="shrink-0" /> {b.hotel_address}
                    </div>
                  </div>
                  <span className={`shrink-0 font-utility text-2xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-full ${STATUS_STYLE[b.payment_status]}`}>
                    {b.payment_method === 'at_property' && b.payment_status === 'pending' ? c.payAtHotel : c.status[b.payment_status]}
                  </span>
                </div>
                {/* The hotel's answer, once the booking is paid: confirmed, in house… */}
                {b.payment_txn_ref === 'DEMO' && <p className="rounded-lg bg-lantern/10 px-3 py-2 text-xs text-ink-muted">{lang === 'vi' ? 'SePay mocktest · Không có tiền thật. Đơn thử không được đối soát hoặc hoàn tiền thật.' : 'SePay mock test · No real funds. Test orders cannot receive real payouts or refunds.'}</p>}
                {b.payment_method === 'at_property' && ['pending', 'paid'].includes(b.payment_status) && (
                  <p className="flex items-start gap-1.5 rounded-lg bg-herb/10 px-3 py-2 text-xs text-ink-muted">
                    <Storefront size={13} className="mt-0.5 shrink-0 text-herb" />
                    {b.payment_status === 'paid' ? c.paidAtHotel : c.payAtHotelNote(formatVnd(b.total_price))}
                  </p>
                )}
                {(b.payment_status === 'paid' || (b.payment_method === 'at_property' && (b.payment_status === 'pending' || b.fulfillment_status === 'rejected'))) && FULFILLMENT[b.fulfillment_status] && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-ink-faint">{c.hotelSays}</span>
                    <span className={`rounded-full px-2 py-0.5 font-utility text-micro font-semibold ${FULFILLMENT[b.fulfillment_status].style}`}>{FULFILLMENT[b.fulfillment_status][lang]}</span>
                    {b.fulfillment_status === 'rejected' && <span className="w-full text-chili">{b.payment_method === 'at_property' ? c.rejectedAtHotel : c.rejectedNote}{b.hotel_note ? ` — ${b.hotel_note}` : ''}</span>}
                  </div>
                )}
                <div className="flex items-center gap-1.5 text-md">
                  <Bed size={14} className="text-herb shrink-0" /> {b.room_name}
                </div>
                {/* The code the front desk asks for, and whose name the room is under. */}
                {b.payment_code && (
                  <div className="font-utility text-xs text-ink-muted">
                    {lang === 'vi' ? 'Mã đặt phòng' : 'Booking code'}: <span className="font-bold tracking-wide text-ink">{b.payment_code}</span>
                    {b.guest_name ? ` · ${b.guest_name}` : ''}
                  </div>
                )}
                <div className="font-utility text-sm text-ink-faint">
                  {b.check_in} → {b.check_out} · {c.nights(b.nights)}
                </div>
                <div className="font-bold text-lg text-chili tabular">{formatVnd(b.total_price)}</div>
                {/* Only a pending booking can be cancelled here — the database
                    refuses it for a paid one, which needs a refund instead. */}
                <BookingRefund booking={b} lang={lang} onChanged={() => setRevision((n) => n + 1)} />
                {(reviews.has(b.id) || stayReviewable(b)) && (
                  <ReviewForm kind="stay" refId={b.id} review={reviews.get(b.id)} lang={lang} onSaved={() => setReviewTick((n) => n + 1)} />
                )}
                {b.payment_status === 'pending' && b.payment_method !== 'at_property' && (
                  <div className="mt-auto flex flex-wrap gap-2">
                    <Link
                      to={`/pay/${b.id}`}
                      className="inline-flex items-center justify-center gap-1.5 font-utility font-semibold text-sm px-4 py-2 rounded-full bg-chili text-chili-ink"
                    >
                      <QrCode size={14} /> {c.pay}
                    </Link>
                    <button
                      disabled={Boolean(cancelling)}
                      onClick={() => handleCancel(b.id)}
                      className="inline-flex items-center justify-center gap-1.5 font-utility font-semibold text-sm px-4 py-2 rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors"
                    >
                      <X size={13} /> {c.cancel}
                    </button>
                  </div>
                )}
              </motion.div>
            ))}
          </motion.div>
        )
      )}

      {user && <MyTourReservations lang={lang} reviews={reviews} onReviewed={() => setReviewTick((n) => n + 1)} />}
      {user && <MyBusTickets lang={lang} />}
      {user && <MyFlightTickets />}

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  )
}
