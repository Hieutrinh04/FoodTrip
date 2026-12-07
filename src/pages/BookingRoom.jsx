import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../components/ui/Toast.jsx'
import { Link, useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { OfferStrip } from '../components/offers/OfferCard.jsx'
import { motion } from 'framer-motion'
import { MapPin, Star, Users, Bed, CheckCircle, Warning, ArrowLeft, QrCode, Storefront } from '@phosphor-icons/react'
import { ACCENT_GRADIENT } from '../lib/visualTokens.js'
import { fetchHotelById, hotelScoreBadge, hotelCardAccent, rememberHotel, hotelMapsUrl } from '../lib/hotelSearch.js'
import { AMENITY_LABEL, boardLabel } from '../lib/roomTypes.js'
import { partnerHotel, partnerHotelsNear } from '../lib/partnerHotels.js'
import { addDaysIso, bookingHref, guestDetailsError, nightsBetween, stayFromParams, todayVn } from '../lib/bookingStay.js'
import AuthModal from '../components/auth/AuthModal.jsx'
import { AMENITIES, CANCELLATION } from '../lib/partner.js'
import { profileOf } from '../lib/profile.js'
import { createBooking, hotelPaymentMethods } from '../lib/bookings.js'
import { inventoryError, quoteRooms } from '../lib/inventory.js'
import { startVnpayPayment, getPaymentMode } from '../lib/vnpay.js'
import { getSepayMode } from '../lib/sepay.js'
import { hasSupabase } from '../lib/supabaseClient.js'
import HotelExternalLinks from '../components/booking/HotelExternalLinks.jsx'
import RemoteImage from '../components/ui/RemoteImage.jsx'
import HotelGallery from '../components/booking/HotelGallery.jsx'
import { fetchHotelGallery } from '../lib/hotelPhotos.js'
import { useAuth } from '../auth/AuthContext.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import ReviewList from '../components/reviews/ReviewList.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { fadeUp, staggerContainer } from '../motion/variants.js'

const C = {
  vi: {
    back: 'Quay lại', loading: 'Đang tải thông tin khách sạn…', notFound: 'Không tìm thấy khách sạn này.',
    checkIn: 'Nhận phòng', checkOut: 'Trả phòng', guests: 'Số khách',
    invalidDates: 'Ngày trả phòng phải sau ngày nhận phòng.',
    nightsLabel: (n) => (n === 1 ? '1 đêm' : `${n} đêm`),
    perNight: '/đêm', roomsLeft: (n) => `Còn ${n} phòng`,
    freeCancel: (d) => `Huỷ miễn phí trước ${d}`,
    webPhotos: 'Ảnh sưu tầm từ các trang đặt phòng (Booking, Agoda, TripAdvisor) — không phải ảnh do khách sạn cung cấp.',
    areaPhotos: 'Ảnh khu vực xung quanh — cơ sở chưa đăng ảnh riêng của phòng và khuôn viên.',
    selectRoom: 'Chọn phòng này', selected: 'Đã chọn',
    guestInfoTitle: 'Thông tin người đặt', guestName: 'Họ tên', guestPhone: 'Số điện thoại', guestEmail: 'Email',
    total: 'Tổng tiền', confirm: 'Xác nhận & Thanh toán', confirming: 'Đang xử lý…',
    confirmTransfer: 'Đặt phòng & chuyển khoản', transferHint: 'Thanh toán bằng chuyển khoản ngân hàng (VietQR). Đơn được xác nhận tự động khi tiền về.',
    payHow: 'Cách thanh toán',
    payOptions: {
      online: { title: 'Thanh toán ngay', body: 'Chuyển khoản QR cho FoodTrip bây giờ. Huỷ được hoàn tiền theo chính sách của cơ sở.' },
      at_property: { title: 'Thanh toán tại khách sạn', body: 'Không trả trước. Khách sạn xác nhận đơn, bạn trả khi nhận phòng.' },
    },
    confirmAtHotel: 'Đặt phòng — trả tại khách sạn',
    atHotelHint: (amount) => `Bạn trả ${amount} trực tiếp cho khách sạn khi nhận phòng. Huỷ trước khi nhận phòng không mất phí.`,
    checkingPayment: 'Đang kiểm tra cổng thanh toán…',
    bookingError: 'Đặt phòng thất bại, thử lại nhé.',
    guestErrors: { name: 'Nhập họ tên người nhận phòng (ít nhất 2 ký tự).', phone: 'Nhập số điện thoại di động Việt Nam hợp lệ — khách sạn dùng số này để liên hệ bạn.', email: 'Email chưa đúng định dạng.' },
    loginCta: 'Đăng nhập để đặt phòng', loginKeep: 'Phòng, ngày và thông tin bạn đã chọn được giữ nguyên sau khi đăng nhập.',
    nearbyTitle: 'Đặt được ngay trên FoodTrip, gần đây', nearbyBody: 'Cơ sở đối tác — phòng trống, giá và xác nhận do chính cơ sở quản lý.', nearbyFrom: (p) => `Từ ${p}/đêm`, nearbyKm: (km) => `cách ${km} km`, nearbyCta: 'Xem phòng & đặt',
    policyNote: 'Bằng việc đặt phòng, bạn đồng ý với chính sách huỷ của cơ sở và',
    partnerBadge: 'Đặt ngay trên FoodTrip — phòng và giá do khách sạn quản lý',
    referenceTitle: 'Khách sạn này chưa nhận đặt phòng qua FoodTrip',
    referenceBody: 'Thông tin ở đây chỉ để tham khảo. FoodTrip chỉ nhận đặt phòng và thanh toán cho khách sạn đối tác — nơi phòng trống và giá do chính khách sạn quản lý và xác nhận đơn. Bạn có thể so sánh giá và đặt trên Agoda / Traveloka, hoặc liên hệ trực tiếp khách sạn.',
    openMaps: 'Xem trên Google Maps (số điện thoại, đường đi)',
    ownerCta: 'Bạn là chủ khách sạn này? Đăng ký làm đối tác FoodTrip →',
  },
  en: {
    back: 'Back', loading: 'Loading hotel info…', notFound: 'This hotel could not be found.',
    checkIn: 'Check-in', checkOut: 'Check-out', guests: 'Guests',
    invalidDates: 'Check-out date must be after check-in date.',
    nightsLabel: (n) => (n === 1 ? '1 night' : `${n} nights`),
    perNight: '/night', roomsLeft: (n) => `${n} rooms left`,
    freeCancel: (d) => `Free cancellation until ${d}`,
    webPhotos: 'Photos collected from booking sites (Booking, Agoda, TripAdvisor) — not supplied by the property.',
    areaPhotos: 'Photos of the surrounding area — the property has not posted its own room or grounds photos yet.',
    selectRoom: 'Select this room', selected: 'Selected',
    guestInfoTitle: 'Guest details', guestName: 'Full name', guestPhone: 'Phone number', guestEmail: 'Email',
    total: 'Total', confirm: 'Confirm & Pay', confirming: 'Processing…',
    confirmTransfer: 'Book & pay by transfer', transferHint: 'Pay by bank transfer (VietQR). The booking is confirmed automatically when the money arrives.',
    payHow: 'How to pay',
    payOptions: {
      online: { title: 'Pay now', body: 'QR transfer to FoodTrip now. Cancellations are refunded under the property’s policy.' },
      at_property: { title: 'Pay at the hotel', body: 'Nothing up front. The hotel confirms; you pay when you check in.' },
    },
    confirmAtHotel: 'Book — pay at the hotel',
    atHotelHint: (amount) => `You pay ${amount} to the hotel when you check in. Cancelling before you check in is free.`,
    checkingPayment: 'Checking the payment gateway…',
    bookingError: 'Booking failed — please try again.',
    guestErrors: { name: 'Enter the guest’s full name (at least 2 characters).', phone: 'Enter a valid Vietnamese mobile number — the hotel uses it to reach you.', email: 'That email address does not look right.' },
    loginCta: 'Log in to book', loginKeep: 'Your room, dates and details stay as they are after you log in.',
    nearbyTitle: 'Bookable on FoodTrip, nearby', nearbyBody: 'Partner properties — availability, prices and confirmation managed by the property itself.', nearbyFrom: (p) => `From ${p}/night`, nearbyKm: (km) => `${km} km away`, nearbyCta: 'View rooms & book',
    policyNote: 'By booking you accept the property’s cancellation policy and',
    partnerBadge: 'Book on FoodTrip — rooms and prices managed by the hotel',
    referenceTitle: "This hotel doesn't take bookings on FoodTrip yet",
    referenceBody: 'This page is for reference. FoodTrip only takes bookings and payment for partner hotels, which manage their own availability and prices and confirm each booking. You can compare prices and book on Agoda / Traveloka, or contact the hotel directly.',
    openMaps: 'View on Google Maps (phone, directions)',
    ownerCta: 'Own this hotel? Become a FoodTrip partner →',
  },
}

function formatVnd(n) {
  return n.toLocaleString('vi-VN') + 'đ'
}

const todayIso = () => todayVn()

/** Great-circle distance in km, for the "nearby partners" list. */
function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export default function BookingRoom() {
  const toast = useToast()
  const { placeId } = useParams()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const sharedName = searchParams.get('name')?.trim().slice(0, 200) ?? ''
  const sharedAddress = searchParams.get('address')?.trim().slice(0, 500) ?? ''
  const navigate = useNavigate()
  const { lang } = useLanguage()
  const c = C[lang]
  const { user } = useAuth()

  const [hotel, setHotel] = useState(location.state?.hotel ?? null)
  const [status, setStatus] = useState(location.state?.hotel ? 'ready' : 'loading')
  // A link from a trip plan carries its dates and party size (?in=&out=&guests=).
  const [initialStay] = useState(() => stayFromParams(searchParams))
  const [checkIn, setCheckIn] = useState(initialStay.checkIn)
  const [checkOut, setCheckOut] = useState(initialStay.checkOut)
  const [guests, setGuests] = useState(initialStay.guests)
  const [authOpen, setAuthOpen] = useState(false)
  const [guestError, setGuestError] = useState(null)
  const [nearby, setNearby] = useState([])
  const [selectedRoomKey, setSelectedRoomKey] = useState(null)
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [guestEmail, setGuestEmail] = useState(user?.email ?? '')
  // Signing in on this page (the modal keeps everything else) fills in what
  // the account knows, without overwriting anything already typed.
  useEffect(() => {
    if (!user) return
    setGuestEmail((v) => v || user.email || '')
    const saved = profileOf(user)
    setGuestName((v) => v || saved.name)
    setGuestPhone((v) => v || saved.phone)
  }, [user])
  // Keep the URL in step with the chosen stay, so a reload or a shared link
  // opens on the same dates.
  useEffect(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) return
    const next = new URLSearchParams(searchParams)
    next.set('in', checkIn); next.set('out', checkOut); next.set('guests', String(guests))
    if (next.toString() !== searchParams.toString()) navigate({ search: `?${next}` }, { replace: true, state: location.state })
  }, [checkIn, checkOut, guests]) // eslint-disable-line react-hooks/exhaustive-deps
  const [bookStatus, setBookStatus] = useState('idle') // idle | booking | error
  const [quote, setQuote] = useState({ status: 'loading', managed: false, rooms: [] })
  const [quoteRevision, setQuoteRevision] = useState(0)
  const [bookingError, setBookingError] = useState('')
  const [payChoice, setPayChoice] = useState('online') // online | at_property
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID())
  useEffect(() => { setRequestKey(crypto.randomUUID()) }, [selectedRoomKey, checkIn, checkOut, guests, user?.id, payChoice])
  useEffect(() => {
    let active = true
    setSelectedRoomKey(null)
    setQuote({ status: 'loading', managed: false, rooms: [] })
    if (!checkIn || !checkOut || checkOut <= checkIn) return () => { active = false }
    quoteRooms(placeId, checkIn, checkOut, guests).then((data) => {
      if (active) setQuote({ ...data, status: 'ready' })
    }).catch((error) => {
      if (active) setQuote({ status: 'error', managed: false, rooms: [], error: inventoryError(error) })
    })
    return () => { active = false }
  }, [placeId, checkIn, checkOut, guests, quoteRevision])
  // A partner hotel found by search (an hb- id) opens with the search's
  // record; once the quote says a partner runs it, its own photos, facilities
  // and policies are layered on top.
  useEffect(() => {
    if (quote.status !== 'ready' || !quote.managed) return undefined
    let active = true
    partnerHotel(placeId).then((own) => {
      if (!active || !own) return
      setHotel((h) => (h ? {
        ...h,
        gallery: own.gallery, amenities: own.amenities, checkIn: own.checkIn, checkOut: own.checkOut,
        cancellation: own.cancellation, houseRules: own.houseRules,
        description: own.description ?? h.description, photoUrl: own.photoUrl ?? h.photoUrl,
      } : h))
    })
    return () => { active = false }
  }, [quote.status, quote.managed, placeId])

  // Explicit SePay mock mode comes first, then configured real gateways.
  // An unavailable configuration never implies permission to skip payment.
  const [paymentMode, setPaymentMode] = useState('checking') // checking | mock | sepay | ready | no-key | unknown

  useEffect(() => {
    let cancelled = false
    getSepayMode()
      .then(async (sepay) => (sepay === 'ready' ? 'sepay' : sepay === 'mock' ? 'mock' : getPaymentMode()))
      .then((mode) => { if (!cancelled) setPaymentMode(mode) })
    return () => { cancelled = true }
  }, [])
  const [gallery, setGallery] = useState({ general: [], rooms: {}, source: 'none' })

  useEffect(() => {
    rememberHotel(hotel)
  }, [hotel])

  // Photos arrive after the page does: the gallery costs a lookup plus a check
  // per image, and nothing else on the page waits on it.
  useEffect(() => {
    if (!hotel) return
    let cancelled = false
    fetchHotelGallery(hotel).then((result) => {
      if (!cancelled) setGallery(result)
    })
    return () => {
      cancelled = true
    }
  }, [hotel])

  useEffect(() => {
    if (hotel) return
    let cancelled = false
    fetchHotelById(placeId)
      .then(async (h) => h ?? (await partnerHotel(placeId)))
      .then((h) => {
        if (cancelled) return
        // A search result lives only in the browser that found it. A link
        // shared to another device (an owner's claim, the admin reviewing it)
        // carries the hotel's name and address, which is enough for the
        // reference page.
        if (!h && sharedName) h = { id: placeId, name: sharedName, address: sharedAddress, photoUrl: null, rating: null }
        if (!h) {
          setStatus('not-found')
          return
        }
        setHotel(h)
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('not-found')
      })
    return () => {
      cancelled = true
    }
  }, [placeId, hotel, sharedName, sharedAddress])

  // The cover photo leads the gallery so the hero matches the card the
  // traveller just clicked, and so it has something to show before the gallery
  // resolves. Memoised because HotelGallery resets to the first frame whenever
  // the array identity changes — rebuilding it each render would make the
  // carousel jump back on every keystroke elsewhere on the page.
  const heroPhotos = useMemo(() => {
    // A partner's own photos come first: they published them. Empty entries are dropped.
    const own = (hotel?.gallery ?? []).filter((p) => typeof p === 'string' && p)
    if (own.length > 1) return own
    const cover = hotel?.photoUrl
    if (!gallery.general.length) return cover ? [cover] : []
    return cover && !gallery.general.includes(cover) ? [cover, ...gallery.general] : gallery.general
  }, [gallery, hotel])

  const nights = nightsBetween(checkIn, checkOut)
  const datesValid = nights > 0
  const rooms = quote.status !== 'ready' ? [] : quote.managed ? quote.rooms.map((r) => ({
    key: r.id, name: { vi: r.name, en: r.name }, capacity: r.capacity, roomsLeft: r.rooms_left,
    pricePerNight: Math.round(Number(r.total_price) / nights), totalPrice: Number(r.total_price),
    managed: true, amenities: [],
  })).filter((r) => r.roomsLeft > 0) : []
  const reference = quote.status === 'ready' && !quote.managed
  // How this hotel lets guests pay: now through FoodTrip, at the hotel, or the guest's pick of both.
  const payMethods = hotelPaymentMethods(quote)
  const payMethod = payMethods.includes(payChoice) ? payChoice : payMethods[0]
  const selectedRoom = rooms.find((r) => r.key === selectedRoomKey) ?? null
  const totalPrice = selectedRoom ? (selectedRoom.totalPrice ?? selectedRoom.pricePerNight * nights) : 0

  // A hotel that takes no bookings here should not be a dead end: offer the
  // partner properties around it that do, on the same dates.
  const hotelLat = hotel?.location?.lat
  const hotelLng = hotel?.location?.lng
  useEffect(() => {
    if (!reference || hotelLat == null || hotelLng == null) { setNearby([]); return undefined }
    let active = true
    partnerHotelsNear({ lat: hotelLat, lng: hotelLng }, 15).then((rows) => {
      if (!active) return
      const here = { lat: hotelLat, lng: hotelLng }
      setNearby(rows.filter((h) => h.id !== placeId).slice(0, 4).map((h) => ({ ...h, km: h.location ? distanceKm(here, h.location) : null })))
    })
    return () => { active = false }
  }, [reference, hotelLat, hotelLng, placeId])

  // method: 'sepay' | 'vnpay' | 'mock' | 'at_property'
  async function handleConfirm(method) {
    if (!user || !selectedRoom || !datesValid) return
    const problem = guestDetailsError({ name: guestName, phone: guestPhone, email: guestEmail })
    setGuestError(problem)
    if (problem) {
      setBookStatus('idle')
      return
    }
    setBookStatus('booking')
    setBookingError('')
    try {
      const booking = await createBooking({
        userId: user.id,
        hotel,
        room: selectedRoom,
        checkIn,
        checkOut,
        nights,
        guests,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        guestPhone: guestPhone.replace(/[\s.-]/g, ''),
        requestKey,
        paymentMethod: method === 'at_property' ? 'at_property' : 'online',
      })
      if (method === 'at_property') {
        // Nothing to pay here: the hotel confirms, the guest pays on arrival.
        toast.success({ vi: 'Đã gửi đặt phòng. Khách sạn sẽ xác nhận; bạn thanh toán khi nhận phòng.', en: 'Booking sent. The hotel will confirm; you pay when you check in.' })
        navigate('/bookings')
        return
      }
      toast.success({ vi: 'Đã tạo đơn đặt phòng. Hãy hoàn tất thanh toán để giữ phòng.', en: 'Booking created. Complete the payment to keep the room.' })

      if (method === 'sepay' || method === 'mock') {
        // The payment page shows the QR and waits for the SePay webhook.
        navigate(`/pay/${booking.id}`)
        return
      }

      // The server reads the amount from the booking; nothing about the price
      // is sent from here.
      const result = await startVnpayPayment({ bookingId: booking.id })
      if (result === 'no-key') {
        // Shouldn't normally happen (UI hides the real-payment button when
        // no-key), but fall back gracefully if config changed mid-session.
        navigate(`/booking/return?bookingId=${booking.id}&status=pending`)
      }
      // otherwise startVnpayPayment already redirected the browser to VNPay
    } catch (error) {
      setBookingError(selectedRoom.managed ? inventoryError(error) : c.bookingError)
      setBookStatus('error')
    }
  }

  if (status === 'loading') {
    return <div className="mx-auto max-w-[880px] px-5 py-8 md:px-8"><Spinner label={c.loading} /></div>
  }
  if (status === 'not-found' || !hasSupabase) {
    return <div className="mx-auto max-w-[880px] px-5 py-8 md:px-8"><EmptyState icon={Bed} headingAs="h1" title={c.notFound} /></div>
  }

  const badge = hotelScoreBadge(hotel.rating)

  return (
    <div className="max-w-[880px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 font-utility font-semibold text-md text-ink-muted hover:text-chili transition-colors mb-6">
        <ArrowLeft size={15} /> {c.back}
      </button>

      <motion.div initial="hidden" animate="show" variants={staggerContainer(0.06)} className="mb-8">
        {/* A Hotelbeds property has a gallery; a Google-only one has exactly the
            single thumbnail Maps gave us, so the hero stays as it was for those
            rather than padding it out with photos of some other building. */}
        {heroPhotos.length > 1 ? (
          <motion.div variants={fadeUp} className="mb-5">
            <HotelGallery photos={heroPhotos} alt={hotel.name} />
            {/* Second-hand photos must say so: they are of this property, but
                the property did not publish them. */}
            {/* FoodTrip's own pictures of the area (/media/…) stand in until the property posts its own. */}
            {heroPhotos.length > 0 && heroPhotos.every((p) => p.startsWith('/media/')) && (
              <p className="mt-2 font-utility text-2xs text-ink-faint">{c.areaPhotos}</p>
            )}
            {gallery.source === 'web' && (
              <p className="mt-2 font-utility text-2xs text-ink-faint">{c.webPhotos}</p>
            )}
          </motion.div>
        ) : (
        <motion.div variants={fadeUp} className="relative h-[200px] w-full rounded-xl overflow-hidden mb-5">
          <RemoteImage
            src={hotel.photoUrl}
            alt={hotel.name}
            loading="eager"
            sizeHint="w880-h400-k-no"
            className="h-full w-full object-cover"
            fallback={
              <div className="h-full w-full flex items-center justify-center" style={{ background: ACCENT_GRADIENT[hotelCardAccent(hotel.id)] }}>
                <Bed size={44} weight="duotone" className="text-white/85" />
              </div>
            }
          />
          {badge && (
            <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-surface/95 rounded-lg px-2.5 py-1.5 shadow-soft">
              <span className="font-bold text-md tabular">{badge.score.toFixed(1)}</span>
              <span className="font-utility text-2xs font-semibold text-ink-muted">{badge.label[lang]}</span>
            </div>
          )}
        </motion.div>
        )}
        <motion.h1 variants={fadeUp} className="text-2xl md:text-3xl font-bold">{hotel.name}</motion.h1>
        <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-4 mt-2 text-md text-ink-muted">
          <span className="flex items-center gap-1"><MapPin size={15} className="text-chili" /> {hotel.address}</span>
          {hotel.rating != null && (
            <span className="flex items-center gap-1 text-chili font-medium"><Star size={14} weight="fill" /> {hotel.rating.toFixed(1)}</span>
          )}
        </motion.div>
        {hotel.description && <motion.p variants={fadeUp} className="mt-3 max-w-[70ch] text-md text-ink-muted">{hotel.description}</motion.p>}
        {/* On a reference page the same links sit in the panel below. */}
        {!reference && (
          <motion.div variants={fadeUp} className="mt-3">
            <HotelExternalLinks hotelName={hotel.name} cityName={hotel.address} />
          </motion.div>
        )}
      </motion.div>

      {quote.status === 'ready' && quote.managed && (
        <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-herb px-3 py-1 font-utility text-xs font-bold text-herb-ink"><CheckCircle size={13} weight="fill" />{c.partnerBadge}</p>
      )}
      {quote.status === 'ready' && quote.managed && <div className="mb-6"><OfferStrip hotel={placeId} lang={lang} /></div>}
      {/* What a partner promises — facilities and policies, as on Agoda/Traveloka. */}
      {quote.status === 'ready' && quote.managed && (hotel.amenities?.length > 0 || hotel.checkIn || hotel.cancellation) && (
        <section className="mb-8 grid gap-4 rounded-xl border border-line-strong p-5 sm:grid-cols-2">
          {hotel.amenities?.length > 0 && (
            <div className="sm:col-span-2">
              <div className="mb-2 font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{lang === 'vi' ? 'Tiện nghi' : 'Facilities'}</div>
              <div className="flex flex-wrap gap-1.5">{hotel.amenities.filter((a) => AMENITIES[a]).map((a) => <span key={a} className="rounded-full bg-paper-2 px-2.5 py-1 text-xs">{AMENITIES[a][lang]}</span>)}</div>
            </div>
          )}
          {(hotel.checkIn || hotel.checkOut) && (
            <div>
              <div className="mb-1 font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{lang === 'vi' ? 'Nhận / trả phòng' : 'Check-in / out'}</div>
              <div className="text-sm">{lang === 'vi' ? `Nhận từ ${hotel.checkIn ?? '—'} · Trả trước ${hotel.checkOut ?? '—'}` : `From ${hotel.checkIn ?? '—'} · By ${hotel.checkOut ?? '—'}`}</div>
            </div>
          )}
          {CANCELLATION[hotel.cancellation] && (
            <div>
              <div className="mb-1 font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{lang === 'vi' ? 'Chính sách huỷ' : 'Cancellation'}</div>
              <div className="text-sm">{CANCELLATION[hotel.cancellation][lang]}</div>
            </div>
          )}
          {hotel.houseRules && <p className="text-sm text-ink-muted sm:col-span-2">{hotel.houseRules}</p>}
        </section>
      )}
      {reference && (
        <section className="mb-8 rounded-xl border border-line-strong bg-paper-2 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Warning size={18} className="text-lantern" />{c.referenceTitle}</h2>
          <p className="mt-2 text-md text-ink-muted">{c.referenceBody}</p>
          <div className="mt-4 flex flex-col gap-3">
            <HotelExternalLinks hotelName={hotel.name} cityName={hotel.address} />
            <a href={hotelMapsUrl(hotel)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 self-start font-utility text-sm font-semibold text-chili hover:underline"><MapPin size={14} />{c.openMaps} ↗</a>
            <Link to={`/partner?${new URLSearchParams({ claim: hotel.id, name: hotel.name, address: hotel.address ?? '' })}`} className="self-start font-utility text-sm font-semibold text-ink-muted hover:text-chili">{c.ownerCta}</Link>
          </div>
        </section>
      )}
      {reference && nearby.length > 0 && (
        <section className="mb-8" aria-labelledby="nearby-partners">
          <h2 id="nearby-partners" className="flex items-center gap-2 text-lg font-bold"><CheckCircle size={18} weight="fill" className="text-herb" />{c.nearbyTitle}</h2>
          <p className="mt-1 text-sm text-ink-muted">{c.nearbyBody}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {nearby.map((h) => (
              <Link key={h.id} to={bookingHref(h.id, { checkIn, checkOut, guests })} state={{ hotel: h }} className="group flex gap-3 rounded-xl border border-line-strong bg-surface p-3 transition-colors hover:border-chili">
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg">
                  <RemoteImage src={h.photoUrl} alt={h.name} className="h-full w-full object-cover" fallback={<div className="flex h-full w-full items-center justify-center" style={{ background: ACCENT_GRADIENT[hotelCardAccent(h.id)] }}><Bed size={24} weight="duotone" className="text-white/85" /></div>} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{h.name}</div>
                  <div className="truncate text-xs text-ink-faint">{h.address}</div>
                  <div className="mt-1 flex flex-wrap gap-x-2 font-utility text-xs text-ink-muted">
                    {h.priceFrom != null && <span className="font-semibold text-chili">{c.nearbyFrom(formatVnd(h.priceFrom))}</span>}
                    {h.km != null && <span>{c.nearbyKm(h.km.toFixed(1))}</span>}
                    {h.rating != null && <span className="inline-flex items-center gap-0.5"><Star size={11} weight="fill" className="text-chili" />{h.rating.toFixed(1)}</span>}
                  </div>
                  <div className="mt-1 font-utility text-xs font-semibold text-chili group-hover:underline">{c.nearbyCta} →</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!reference && (
      <div className="rounded-xl border border-line-strong p-5 mb-8 grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5">
          <span className="font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{c.checkIn}</span>
          <input type="date" value={checkIn} min={todayIso()} onChange={(e) => setCheckIn(e.target.value)} className="rounded-lg border-[1.5px] border-line-strong px-3 py-2 text-md outline-none focus:border-chili" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{c.checkOut}</span>
          <input type="date" value={checkOut} min={addDaysIso(checkIn, 1)} onChange={(e) => setCheckOut(e.target.value)} className="rounded-lg border-[1.5px] border-line-strong px-3 py-2 text-md outline-none focus:border-chili" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{c.guests}</span>
          <div className="flex items-center gap-2">
            <Users size={16} className="text-ink-faint" />
            <input type="number" min={1} max={10} value={guests} onChange={(e) => setGuests(Math.max(1, Math.min(10, Number(e.target.value))))} className="w-full rounded-lg border-[1.5px] border-line-strong px-3 py-2 text-md outline-none focus:border-chili" />
          </div>
        </label>
        {!datesValid && (
          <p className="sm:col-span-3 flex items-center gap-2 text-sm text-chili"><Warning size={15} /> {c.invalidDates}</p>
        )}
      </div>
      )}

      <div className="grid gap-4 mb-8">
        {datesValid && quote.status === 'loading' && <p role="status">{lang === 'vi' ? 'Đang kiểm tra phòng trống…' : 'Checking availability…'}</p>}
        {quote.status === 'error' && <div role="alert"><p className="text-chili">{quote.error}</p><button className="mt-2 underline" onClick={() => setQuoteRevision((n) => n + 1)}>{lang === 'vi' ? 'Tải lại giá' : 'Retry availability'}</button></div>}
        {quote.status === 'ready' && quote.managed && <p className="text-sm text-herb">{lang === 'vi' ? 'Giá và phòng trống do đối tác quản lý. Giá mỗi đêm hiển thị là trung bình; tổng tiền tính theo từng ngày.' : 'Partner-managed availability. Nightly price is an average; the total uses each date’s rate.'}</p>}
        {quote.status === 'ready' && quote.managed && !rooms.length && <p role="status">{lang === 'vi' ? 'Không còn phòng phù hợp ngày và số khách đã chọn.' : 'No rooms available for these dates and guests.'}</p>}
        {rooms.map((room) => {
          const isSelected = selectedRoomKey === room.key
          return (
            <button
              key={room.key}
              type="button"
              onClick={() => setSelectedRoomKey(room.key)}
              className={`text-left rounded-xl border-[1.5px] p-5 transition-colors ${isSelected ? 'border-chili bg-paper-2' : 'border-line-strong hover:border-chili'}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <Bed size={20} className="text-herb shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-bold text-base">{room.name[lang]}</div>
                    <div className="font-utility text-xs text-ink-faint mt-0.5">
                      {room.capacity} {lang === 'vi' ? 'khách' : 'guests'}
                      {/* Hotelbeds does not report an allotment on every rate. */}
                      {room.roomsLeft ? ` · ${c.roomsLeft(room.roomsLeft)}` : ''}
                    </div>
                    {room.freeCancellationUntil && (
                      <div className="font-utility text-xs text-herb mt-0.5">
                        {c.freeCancel(new Date(room.freeCancellationUntil).toLocaleDateString('vi-VN'))}
                      </div>
                    )}
                    {/* Hotelbeds tags most of its photos with the room code it
                        priced, so a room can be shown with its own pictures
                        instead of another shot of the lobby. */}
                    {(gallery.rooms[room.key]?.length ?? 0) > 0 && (
                      <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1">
                        {gallery.rooms[room.key].map((photo) => (
                          <RemoteImage
                            key={photo}
                            src={photo}
                            alt={room.name[lang]}
                            className="shrink-0 h-16 w-24 rounded-lg object-cover border border-line"
                          />
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {boardLabel(room.board) && (
                        <span className="font-utility text-2xs px-2 py-[3px] rounded-full bg-herb/10 text-herb border border-herb/30">
                          {boardLabel(room.board)[lang]}
                        </span>
                      )}
                      {room.amenities.map((a) => (
                        <span key={a} className="font-utility text-2xs px-2 py-[3px] rounded-full bg-paper-2 text-ink-muted border border-line">
                          {AMENITY_LABEL[a][lang]}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-lg text-chili tabular">{formatVnd(room.pricePerNight)}<span className="text-xs font-normal text-ink-faint">{c.perNight}</span></div>
                  <div className={`inline-flex items-center gap-1.5 mt-2 font-utility text-xs font-semibold px-3 py-1.5 rounded-full ${isSelected ? 'bg-chili text-chili-ink' : 'border-[1.5px] border-line-strong'}`}>
                    {isSelected && <CheckCircle size={13} weight="fill" />} {isSelected ? c.selected : c.selectRoom}
                  </div>
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {selectedRoom && datesValid && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-line-strong p-5">
          <div className="font-utility font-bold text-xs uppercase tracking-wide text-chili mb-4">{c.guestInfoTitle}</div>
          <div className="grid gap-3 sm:grid-cols-2 mb-5">
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="sr-only">{c.guestName}</span>
              <input value={guestName} onChange={(e) => { setGuestName(e.target.value); if (guestError === 'name') setGuestError(null) }} placeholder={`${c.guestName} *`} autoComplete="name" aria-invalid={guestError === 'name'} className={`rounded-lg border-[1.5px] border-line-strong px-3.5 py-2.5 text-md outline-none focus:border-chili ${guestError === 'name' ? 'border-chili' : ''}`} />
              {guestError === 'name' && <span className="text-xs text-chili">{c.guestErrors.name}</span>}
            </label>
            <label className="flex flex-col gap-1">
              <span className="sr-only">{c.guestPhone}</span>
              <input value={guestPhone} onChange={(e) => { setGuestPhone(e.target.value); if (guestError === 'phone') setGuestError(null) }} placeholder={`${c.guestPhone} *`} type="tel" inputMode="tel" autoComplete="tel" aria-invalid={guestError === 'phone'} className={`rounded-lg border-[1.5px] border-line-strong px-3.5 py-2.5 text-md outline-none focus:border-chili ${guestError === 'phone' ? 'border-chili' : ''}`} />
              {guestError === 'phone' && <span className="text-xs text-chili">{c.guestErrors.phone}</span>}
            </label>
            <label className="flex flex-col gap-1">
              <span className="sr-only">{c.guestEmail}</span>
              <input value={guestEmail} onChange={(e) => { setGuestEmail(e.target.value); if (guestError === 'email') setGuestError(null) }} placeholder={`${c.guestEmail}`} type="email" autoComplete="email" aria-invalid={guestError === 'email'} className={`rounded-lg border-[1.5px] border-line-strong px-3.5 py-2.5 text-md outline-none focus:border-chili ${guestError === 'email' ? 'border-chili' : ''}`} />
              {guestError === 'email' && <span className="text-xs text-chili">{c.guestErrors.email}</span>}
            </label>
          </div>

          <div className="flex items-center justify-between mb-5 pt-4 border-t border-dashed border-line-strong">
            <span className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{c.nightsLabel(nights)} · {c.total}</span>
            <span className="font-bold text-xl text-chili tabular">{formatVnd(totalPrice)}</span>
          </div>
          {/* What the traveller is agreeing to, in one place, before paying. */}
          <div className="mb-5 -mt-2 rounded-lg bg-paper-2 px-3.5 py-2.5 text-sm text-ink-muted">
            <div className="font-semibold text-ink">{selectedRoom.name[lang]} · {checkIn} → {checkOut} · {guests} {lang === 'vi' ? 'khách' : 'guests'}</div>
            {CANCELLATION[hotel.cancellation] && <div className="mt-0.5">{CANCELLATION[hotel.cancellation][lang]}</div>}
            <div className="mt-0.5 text-xs text-ink-faint">{c.policyNote} <Link to="/terms" className="underline hover:text-chili">{lang === 'vi' ? 'điều khoản FoodTrip' : 'FoodTrip terms'}</Link>.</div>
          </div>

          {/* Agoda-style choice: pay now through FoodTrip, or pay the hotel on arrival. */}
          {payMethods.length > 1 && (
            <fieldset className="mb-4">
              <legend className="mb-2 font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{c.payHow}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {payMethods.map((m) => (
                  <label key={m} className={`flex cursor-pointer items-start gap-2.5 rounded-lg border-[1.5px] px-3.5 py-3 transition-colors ${payMethod === m ? 'border-chili bg-chili/5' : 'border-line-strong hover:border-ink-muted'}`}>
                    <input type="radio" name="pay-method" value={m} checked={payMethod === m} onChange={() => setPayChoice(m)} className="mt-1 accent-chili" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-semibold text-md">{m === 'online' ? <QrCode size={15} /> : <Storefront size={15} />}{c.payOptions[m].title}</span>
                      <span className="mt-0.5 block text-xs text-ink-muted">{c.payOptions[m].body}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {!user ? (
            <div className="text-center">
              <button type="button" onClick={() => setAuthOpen(true)} className="w-full inline-flex items-center justify-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow">{c.loginCta}</button>
              <p className="mt-2 text-2xs text-ink-faint">{c.loginKeep}</p>
            </div>
          ) : (
            <>
              {payMethod === 'at_property' && (
                <>
                  <button
                    onClick={() => handleConfirm('at_property')}
                    disabled={bookStatus === 'booking'}
                    className="w-full inline-flex items-center justify-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow disabled:opacity-60"
                  >
                    {bookStatus === 'booking' ? c.confirming : c.confirmAtHotel}
                  </button>
                  <p className="mt-2 text-center text-2xs text-ink-faint">{c.atHotelHint(formatVnd(totalPrice))}</p>
                </>
              )}
              {payMethod === 'online' && (paymentMode === 'sepay' || paymentMode === 'mock') && (
                <>
                  <button
                    onClick={() => handleConfirm(paymentMode === 'mock' ? 'mock' : 'sepay')}
                    disabled={bookStatus === 'booking'}
                    className="w-full inline-flex items-center justify-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow disabled:opacity-60"
                  >
                    {bookStatus === 'booking' ? c.confirming : paymentMode === 'mock' ? (lang === 'vi' ? 'Đặt phòng & thử thanh toán SePay' : 'Book & test SePay payment') : c.confirmTransfer}
                  </button>
                  <p className="mt-2 text-center text-2xs text-ink-faint">{paymentMode === 'mock' ? (lang === 'vi' ? 'Chế độ mocktest: mô phỏng giao dịch, không chuyển tiền thật.' : 'Mock test mode: simulated transfers, no real money.') : c.transferHint}</p>
                </>
              )}
              {payMethod === 'online' && paymentMode === 'ready' && (
                <button
                  onClick={() => handleConfirm('vnpay')}
                  disabled={bookStatus === 'booking'}
                  className="w-full inline-flex items-center justify-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow disabled:opacity-60"
                >
                  {bookStatus === 'booking' ? c.confirming : c.confirm}
                </button>
              )}
              {payMethod === 'online' && (paymentMode === 'no-key' || paymentMode === 'unknown') && (
                <p role="status" className="flex items-start gap-2 text-sm text-ink-faint">
                  <Warning size={14} className="shrink-0 mt-0.5" /> {lang === 'vi' ? 'Chưa xác minh được cấu hình thanh toán. Không thể xác nhận đã trả tiền; vui lòng thử lại sau.' : 'Payment configuration could not be verified. Payment cannot be confirmed; please try again later.'}
                </p>
              )}
              {payMethod === 'online' && paymentMode === 'checking' && <p className="text-center text-sm text-ink-faint">{c.checkingPayment}</p>}
              {guestError && <p role="alert" className="text-center text-sm text-chili mt-3">{c.guestErrors[guestError]}</p>}
              {bookStatus === 'error' && <div role="alert" className="text-center text-sm text-chili mt-3"><p>{bookingError || c.bookingError}</p><button className="underline" onClick={() => setQuoteRevision((n) => n + 1)}>{lang === 'vi' ? 'Tải lại giá và phòng trống' : 'Refresh availability'}</button></div>}
            </>
          )}
        </motion.div>
      )}

      {/* A partner's guests can review it after their stay; their reviews show here. */}
      {quote.status === 'ready' && quote.managed && <ReviewList kind="stay" target={placeId} lang={lang} className="mt-12" />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  )
}
