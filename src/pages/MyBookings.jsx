import { personalPage, PersonalHeader, personalAction } from '../components/account/PersonalPage.jsx'
import { BookingPrice, BookingSchedule, BookingSection, BookingStatus, BookingTitle, listGrid, bookingCard } from '../components/booking/BookingList.jsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '../components/ui/Toast.jsx'
import {useTripLinks} from '../hooks/useTripLinks.js'
import TripOrderPaymentLink,{TripLinkRetry} from '../components/checkout/TripOrderPaymentLink.jsx'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Ticket, CalendarBlank, Compass, Bus, Airplane, ShoppingBag, Bed, MapPin, X, UserCircle, QrCode, Storefront } from '@phosphor-icons/react'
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
import { useBusResource } from '../hooks/useBusResource.js'
import JourneyTimeline from '../components/booking/JourneyTimeline.jsx'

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
  const userId = user?.id
  const loadBookings = useCallback(() => userId ? getMyBookings(userId) : Promise.resolve([]), [userId])
  const resource = useBusResource(loadBookings, user ? 10000 : 0)
  const bookings = resource.data ?? []
  const {links,error:linkError,refresh:retryLinks}=useTripLinks({enabled:!!userId})
  const linksReady=!!links&&!linkError
  const hotelLinks=new Map(links?.filter(i=>i.kind==='hotel').map(i=>[i.ref_id,i]))
  const tourLinks=new Map(links?.filter(i=>i.kind==='tour').map(i=>[i.ref_id,i]))
  const { hash } = useLocation()
  const [params]=useSearchParams()
  const focusId=params.get('hotelBooking')
  const focused=useRef(null)
  useEffect(()=>{
    if(!focusId || focused.current===focusId) return
    const card=document.getElementById('hotel-'+focusId)
    if(card){
      card.scrollIntoView({block:'center'})
      focused.current=focusId
    }
  },[focusId,resource.data])
  const bookingsRef = useRef(bookings)
  bookingsRef.current = bookings
  const cancelLock = useRef(false)
  const status = resource.data === null ? (resource.error ? 'error' : 'loading') : 'ready'
  const [authOpen, setAuthOpen] = useState(false)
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

  async function handleCancel(id) {
    if (cancelLock.current) return
    if (!window.confirm(c.confirmCancel)) return
    cancelLock.current = true
    setCancelling(id); setCancelError(false)
    try {
      await cancelBooking(id)
      toast.success({ vi: 'Đã huỷ đơn đặt phòng.', en: 'Booking cancelled.' })
      resource.commit(bookingsRef.current.map((b) => (b.id === id ? { ...b, payment_status: 'cancelled' } : b)))
    } catch {
      // Already paid or cancelled elsewhere: show what the database has.
      setCancelError(true)
    } finally { cancelLock.current = false; setCancelling(null); resource.refresh() }
  }

  return (
    <div className={personalPage}>
      <PersonalHeader icon={Ticket} tone="chili" title={c.eyebrow}>
        {user && <div className="grid w-full grid-cols-2 items-center gap-2 text-sm font-semibold sm:flex sm:w-auto sm:flex-wrap">
          <Link className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-1 hover:text-chili sm:px-3" to="/plan"><CalendarBlank size={18} />{lang === 'vi' ? 'Lên lịch trình' : 'Plan a trip'}</Link>
          <Link className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-1 hover:text-chili sm:px-3" to="/tickets"><Ticket size={18} />{lang === 'vi' ? 'Đặt vé mới' : 'Book tickets'}</Link>
          <Link className={personalAction + ' col-span-full'} to="/checkout">
            <ShoppingBag size={18} />{lang === 'vi' ? 'Đơn chuyến đi & giỏ chung' : 'Trip orders & cart'}
          </Link>
        </div>}
      </PersonalHeader>
      {user && <nav aria-label={lang === 'vi' ? 'Dịch vụ trong chuyến đi' : 'Travel services'} className="mb-4 grid grid-cols-5 gap-0.5 rounded-2xl border border-line bg-surface p-1 sm:gap-1 sm:p-1.5">
        {[
          ['#journey', CalendarBlank, 'Lịch chung', 'Timeline', 'Lịch'],
          ['#hotels', Bed, 'Khách sạn', 'Hotels', 'Phòng'], ['#tours', Compass, 'Tour', 'Tours'],
          ['#bus', Bus, 'Vé xe', 'Bus tickets'], ['#flights', Airplane, 'Vé máy bay', 'Flights', 'Máy bay'],
        ].map(([to,Icon,vi,en,short]) => <Link key={to} aria-label={lang === 'vi' ? vi : en} to={to} aria-current={(hash || '#journey') === to ? 'location' : undefined}
          className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-center text-xs font-semibold sm:min-h-11 sm:flex-row sm:gap-2 sm:text-sm hover:bg-paper aria-[current=location]:bg-herb aria-[current=location]:text-herb-ink">
          <Icon size={19} weight="duotone" className="shrink-0" />
          <span className="sm:hidden">{lang === 'vi' ? short || vi : to === '#bus' ? 'Bus' : en}</span>
          <span className="hidden sm:inline">{lang === 'vi' ? vi : en}</span>
        </Link>)}
      </nav>}
      {user && <JourneyTimeline lang={lang} />}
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
      {linkError&&<TripLinkRetry retry={retryLinks}/>}
      {user && <BookingSection id="hotels" kind="hotel" title={lang === 'vi' ? 'Khách sạn' : 'Hotels'} count={resource.data?.length}>
        {status === 'loading' && <Spinner label={c.loading} />}
        {resource.error && <div role="alert" className="rounded-xl border border-line p-5"><p>{c.loadError}</p><button className="mt-3 text-chili underline" onClick={resource.refresh}>{c.retry}</button></div>}
        {cancelError && <p role="alert" className="mb-4 text-chili">{c.cancelError}</p>}

        {status === 'ready' && (
          bookings.length === 0 ? (
            <p className="text-ink-muted">{c.emptyTitle}. {c.empty} <Link to="/plan" className="font-semibold text-chili hover:underline">{c.emptyCta} →</Link></p>
          ) : (
            <motion.div initial="hidden" animate="show" variants={staggerContainer(0.06)} className={listGrid}>
              {bookings.map((b) => (
                <motion.div key={b.id} id={'hotel-'+b.id} style={b.id===focusId?{outline:'2px solid currentColor'}:undefined} variants={fadeUp} className={bookingCard}>
                  <BookingTitle title={b.hotel_name}>
                    <BookingStatus state={b.payment_status}>
                      {b.payment_method === 'at_property' && b.payment_status === 'pending' ? c.payAtHotel : c.status[b.payment_status]}
                    </BookingStatus>
                  </BookingTitle>
                  {b.hotel_address && <p className="flex items-start gap-1.5 text-ink-muted">
                    <MapPin size={16} className="mt-0.5 shrink-0" />{b.hotel_address}
                  </p>}
                  <BookingSchedule start={b.check_in} end={b.check_out} label={c.nights(b.nights)} lang={lang}>
                    <span className="flex items-start gap-1.5"><Bed size={16} className="mt-0.5 shrink-0" />{b.room_name}</span>
                  </BookingSchedule>
                  {b.payment_code && <div className="text-ink-muted">
                    {lang === 'vi' ? 'Mã đặt phòng' : 'Booking code'}: <strong className="tracking-wide text-ink">{b.payment_code}</strong>
                    {b.guest_name ? ` · ${b.guest_name}` : ''}
                  </div>}
                  <BookingPrice amount={formatVnd(b.total_price)} lang={lang} />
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
                      <span className="text-ink-muted">{c.hotelSays}</span>
                      <span className={`rounded-full px-2 py-0.5 text-sm font-semibold ${FULFILLMENT[b.fulfillment_status].style}`}>{FULFILLMENT[b.fulfillment_status][lang]}</span>
                      {b.fulfillment_status === 'rejected' && <span className="w-full text-chili">{b.payment_method === 'at_property' ? c.rejectedAtHotel : c.rejectedNote}{b.hotel_note ? ` — ${b.hotel_note}` : ''}</span>}
                    </div>
                  )}
                  {/* Only a pending booking can be cancelled here — the database
                      refuses it for a paid one, which needs a refund instead. */}
                  {hotelLinks.has(b.id)&&<TripOrderPaymentLink service={hotelLinks.get(b.id)}/>}
                  <BookingRefund booking={b} lang={lang} onChanged={resource.refresh} />
                  {(reviews.has(b.id) || stayReviewable(b)) && (
                    <ReviewForm kind="stay" refId={b.id} review={reviews.get(b.id)} lang={lang} onSaved={() => setReviewTick((n) => n + 1)} />
                  )}
                  {linksReady && !hotelLinks.has(b.id) && b.payment_status === 'pending' && b.payment_method !== 'at_property' && (
                    <div className="mt-auto flex flex-wrap gap-2">
                      <Link
                        to={`/pay/${b.id}`}
                        className="inline-flex items-center justify-center gap-1.5 min-h-11 font-semibold text-sm px-4 py-2 rounded-full bg-chili text-chili-ink"
                      >
                        <QrCode size={14} /> {c.pay}
                      </Link>
                      <button
                        disabled={Boolean(cancelling)}
                        onClick={() => handleCancel(b.id)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-11 font-semibold text-sm px-4 py-2 rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors"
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

      </BookingSection>}

      {user && <MyTourReservations orderLinks={tourLinks} linksReady={linksReady} lang={lang} reviews={reviews} onReviewed={() => setReviewTick((n) => n + 1)} />}
      {user && <MyBusTickets lang={lang} />}
      {user && <MyFlightTickets />}

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  )
}
