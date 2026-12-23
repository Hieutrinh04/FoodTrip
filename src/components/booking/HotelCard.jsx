import { useState } from 'react'
import { quoteRooms } from '../../lib/inventory.js'
import { hotelSelection } from '../../lib/tripCart.js'
import { useTripCart } from '../checkout/tripCartStore.js'
import { Bed, Star, CheckCircle, CaretRight, Lightning } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { ACCENT_GRADIENT } from '../../lib/visualTokens.js'
import { hotelScoreBadge, hotelCardAccent, hasRealPrice, rememberHotel } from '../../lib/hotelSearch.js'
import { cheapestPricePerNight } from '../../lib/roomTypes.js'
import RemoteImage from '../ui/RemoteImage.jsx'
import PhotoCredit from '../ui/PhotoCredit.jsx'
import { isDemoStay, stayImages } from '../../lib/stayImages.js'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { PROPERTY_TYPES } from '../../lib/partner.js'
import { bookingHref } from '../../lib/bookingStay.js'

const C = {
  vi: {
    reviews: (n) => `${n} đánh giá`, selectHotel: 'Chọn khách sạn này', selected: 'Đã chọn',
    from: 'Từ', perNight: '/đêm', stars: (n) => `${n} sao`,
    estimated: 'giá ước tính', liveRate: 'giá tham khảo từ nhà cung cấp — chưa phải giá đặt được', partnerRate: 'giá do cơ sở cung cấp',
    viewRooms: 'Xem chi tiết', viewInfo: 'Xem thông tin', roomCount: (n) => `${n} loại phòng`,
    bookable: 'Đặt ngay trên FoodTrip', reference: 'Chưa mở đặt phòng', demo: "Đối tác mô phỏng FoodTrip", illustration: "Ảnh minh họa mô phỏng",
  },
  en: {
    reviews: (n) => `${n} reviews`, selectHotel: 'Select this hotel', selected: 'Selected',
    from: 'From', perNight: '/night', stars: (n) => `${n}-star`,
    estimated: 'estimated', liveRate: 'provider reference price — not a bookable rate', partnerRate: 'property-supplied price',
    viewRooms: 'View details', viewInfo: 'View details', roomCount: (n) => `${n} room types`,
    bookable: 'Book on FoodTrip', reference: 'Not open for booking', demo: "FoodTrip simulated partner", illustration: "simulated illustration",
  },
}

const money = (n) => n.toLocaleString('vi-VN') + 'đ'

/** Partner cards use registered inventory and property photos; reference cards offer information only. */
export default function HotelCard({ hotel, selected = false, onSelect, stay = null, fromPlanner = false, onRoomSelected }) {
  const { lang } = useLanguage()
  const c = C[lang]
  const badge = hotelScoreBadge(hotel.rating)
  const realPrice = hasRealPrice(hotel)
  const price = realPrice ? hotel.priceFrom : cheapestPricePerNight(hotel)
  const roomCount = hotel.rooms?.length ?? 0
  const selectable = !fromPlanner && typeof onSelect === 'function' && hotel.bookable === true
  const photo = stayImages(hotel)[0] ?? null
  const demo = isDemoStay(hotel)

  return (
    <div
      data-testid={fromPlanner ? "planner-hotel" : undefined}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      onClick={selectable ? onSelect : undefined}
      onKeyDown={selectable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect() } } : undefined}
      className={`flex min-w-0 flex-col bg-surface text-left rounded-2xl overflow-hidden border-[1.5px] transition-colors ${selectable ? 'cursor-pointer' : ''} ${selected ? 'border-chili' : 'border-line hover:border-chili'}`}
    >
      <div className="planner-offer-image relative h-32 sm:h-40 w-full">
        <RemoteImage
          src={photo}
          alt={hotel.name}
          sizeHint="w400-h240-k-no"
          className="h-full w-full object-cover"
          fallback={
            <div
              className="h-full w-full flex items-center justify-center"
              style={{ background: ACCENT_GRADIENT[hotelCardAccent(hotel.id)] }}
            >
              <Bed size={32} weight="duotone" className="text-white/85" />
            </div>
          }
        />
        {demo && photo && <span className="absolute bottom-2 left-2 rounded-md bg-ink/75 px-2 py-1 text-xs text-white">{c.illustration}</span>}
        {badge && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 bg-surface/95 rounded-lg px-2 py-1 shadow-soft">
            <span className="font-bold text-sm tabular">{badge.score.toFixed(1)}</span>
            <span className="text-xs font-semibold text-ink-muted">{badge.label[lang]}</span>
          </div>
        )}
        {selected && (
          <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 bg-chili text-chili-ink rounded-full px-2.5 py-1 text-xs font-bold">
            <CheckCircle size={12} weight="fill" /> {c.selected}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          {hotel.bookable != null && (
            <div className={`mb-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${hotel.bookable ? 'bg-herb text-herb-ink' : 'bg-paper-2 text-ink-muted'}`}>
              {hotel.bookable && <Lightning size={11} weight="fill" />}{hotel.bookable ? demo ? c.demo : c.bookable : c.reference}
            </div>
          )}
          {PROPERTY_TYPES[hotel.propertyType] && (
            <span className="mb-1.5 inline-flex rounded-full bg-paper-2 px-2 py-0.5 text-xs font-bold text-ink-muted">{PROPERTY_TYPES[hotel.propertyType][lang]}</span>
          )}
        </div>
        <div className="font-bold text-lg leading-snug break-words">{hotel.name}</div>
        {photo && <PhotoCredit src={photo} className="mt-1 line-clamp-1" />}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm text-ink-muted">
          {hotel.rating != null && (
            <span className="flex items-center gap-1 text-chili font-medium">
              <Star size={12} weight="fill" /> {hotel.rating.toFixed(1)}
              {hotel.userRatingCount ? ` · ${c.reviews(hotel.userRatingCount)}` : ''}
            </span>
          )}
          {hotel.stars != null && <span>{c.stars(hotel.stars)}</span>}
          {roomCount > 0 && <span>{c.roomCount(roomCount)}</span>}
        </div>
        {price != null && (
          <div className="mt-auto pt-3 break-words text-sm text-ink-muted">
            {c.from} <span className="font-bold text-xl text-chili tabular-nums">{money(price)}</span>
            {c.perNight}
            <br />
            <span className={realPrice && hotel.priceSource !== 'hotelbeds' ? 'text-herb font-semibold' : 'text-ink-muted'}>
              {hotel.priceSource === 'hotelbeds' ? c.liveRate : realPrice ? c.partnerRate : c.estimated}
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-stretch gap-2 mt-3">
          {selectable && (
            <div className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${selected ? 'bg-chili text-chili-ink' : 'border border-line-strong text-ink-muted'}`}>
              {selected ? c.selected : c.selectHotel}
            </div>
          )}
          <Link
            to={bookingHref(hotel.id, stay)+(fromPlanner?(stay?'&':'?')+'source=planner':'')}
            state={{ hotel }}
            onClick={(e) => {
              e.stopPropagation()
              rememberHotel(hotel)
            }}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-full border border-line-strong px-2 py-2 text-center text-sm font-semibold hover:border-chili hover:text-chili"
          >
            {hotel.bookable !== true ? c.viewInfo : c.viewRooms} <CaretRight size={11} weight="bold" />
          </Link>
          {fromPlanner && hotel.bookable && stay && (
            <RoomChoice key={[hotel.id, stay.checkIn, stay.checkOut, stay.guests].join(':')}
              hotel={hotel} stay={stay} lang={lang} selected={selected} onRoomSelected={onRoomSelected} />
          )}
        </div>
      </div>
    </div>
  )
}

function RoomChoice({ hotel, stay, lang, selected, onRoomSelected }) {
  const cart = useTripCart()
  const [rooms, setRooms] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const vi = lang === 'vi'
  const selection = cart.items.find(item => item.kind === 'hotel')
  async function loadRooms() {
    if (rooms) { setRooms(null); return }
    setLoading(true)
    setError('')
    try {
      const quote = await quoteRooms(hotel.id, stay.checkIn, stay.checkOut, stay.guests)
      const available = quote.managed && quote.payment?.online !== false
        ? quote.rooms.filter(room => room.rooms_left > 0 && room.capacity >= stay.guests && room.total_price > 0)
        : []
      if (available.length) setRooms(available)
      else setError(vi ? 'Không có phòng phù hợp để thanh toán chung.' : 'No eligible rooms for these dates.')
    } catch {
      setError(vi ? 'Chưa tải được phòng. Vui lòng thử lại.' : 'Could not load rooms. Please retry.')
    } finally {
      setLoading(false)
    }
  }
  function choose(room) {
    try {
      cart.add(hotelSelection(hotel, room, stay))
      onRoomSelected?.()
      setRooms(null)
    } catch (e) {
      setError(e.message)
    }
  }
  const label = rooms ? (vi ? 'Thu gọn phòng' : 'Hide rooms') : selected ? (vi ? 'Đổi phòng' : 'Change room') : (vi ? 'Chọn khách sạn' : 'Select hotel')
  return <>
    <button type="button" disabled={loading || !!cart.pending} onClick={loadRooms} aria-expanded={!!rooms}
      className="min-h-11 flex-1 rounded-full bg-chili px-2 py-2 text-sm font-bold text-chili-ink hover:brightness-95 disabled:opacity-50">
      {loading ? '…' : label}
    </button>
    {selected && selection && <p className="w-full text-sm text-herb">{selection.summary} · {money(selection.total)}</p>}
    {rooms && <div className="mt-1 grid w-full min-w-0 gap-2 border-t border-line pt-3">
      <p className="text-sm font-semibold text-ink-muted">{vi ? 'Chọn phòng · Tổng cả kỳ nghỉ' : 'Select a room · Total stay'}</p>
      {rooms.map(room => <button type="button" key={room.id} onClick={() => choose(room)} disabled={!!cart.pending}
        className="flex min-h-11 w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/50 p-3 text-left text-sm hover:border-chili hover:bg-chili/5">
        <span className="min-w-0 break-words font-semibold">{room.name}
          <span className="block text-xs font-normal text-ink-muted">{vi ? `Tối đa ${room.capacity} khách · Còn ${room.rooms_left} phòng` : `Up to ${room.capacity} guests · ${room.rooms_left} rooms left`}</span>
        </span><strong className="whitespace-nowrap tabular-nums text-chili">{money(Number(room.total_price))}</strong>
      </button>)}
    </div>}
    {error && <p role="alert" className="text-sm text-chili">{error}</p>}
  </>
}
