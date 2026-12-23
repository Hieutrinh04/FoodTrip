import { Link } from 'react-router-dom'
import { Compass, Star } from '@phosphor-icons/react'
import { tourDurationLabel, tourMoney } from '../../lib/tours.js'
import RemoteImage from '../ui/RemoteImage.jsx'
import { destinationPhoto } from '../../lib/tourCover.js'

/**
 * A tour card: photo, title, where and how long, operator, price from, rating.
 * `size="large"` is the grid card of a city page (16:9 photo, larger text);
 * the default compact card sits in a horizontal rail. Both stretch to their
 * row's height so the departures line ends level across cards.
 */
export default function TourCardMini({ tour, lang, className = 'w-[240px] shrink-0', size = 'compact' }) {
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const large = size === 'large'
  const place = destinationPhoto(tour)
  // No photo from the operator (or it will not load): the destination's, marked as such.
  const fallback = place
    ? <div className="relative h-full"><img src={place.src} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" /><span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5 text-2xs text-white">{t(`Ảnh ${place.name.vi}`, `Photo of ${place.name.en}`)}</span></div>
    : <div className="flex h-full items-center justify-center"><Compass size={28} className="text-ink-faint" /></div>
  return (
    <article className={`ft-tour-card group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-chili ${className}`}>
      <Link to={`/tour/${tour.tour_id}`} className="flex flex-1 flex-col">
      <div className={`${large ? 'aspect-[16/9]' : 'h-28'} w-full shrink-0 overflow-hidden bg-paper-2`}>
        <RemoteImage src={tour.cover_url} alt={tour.title} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" fallback={fallback} />
      </div>
      <div className={`flex flex-1 flex-col ${large ? 'p-4' : 'p-2.5'}`}>
        <div className={`line-clamp-2 font-bold leading-snug group-hover:text-chili ${large ? 'text-md' : 'text-sm'}`}>{tour.title}</div>
        <div className={`mt-1 truncate text-ink-faint ${large ? 'text-xs' : 'text-2xs'}`}>{[tour.destination,tourDurationLabel(tour.next,lang),tour.operator_name].filter(Boolean).join(' · ')}</div>
        <div className={`mt-auto flex items-center justify-between gap-2 pt-2 ${large ? 'text-sm' : 'text-xs'}`}>
          <span className="font-bold tabular text-chili">{tour.fromPrice!=null ? `${t('Từ','From')} ${tourMoney(tour.fromPrice)}` : t('Xem chương trình','View programme')}</span>
          {tour.rating != null && <span className="inline-flex items-center gap-0.5 text-ink-muted"><Star size={11} weight="fill" className="text-chili" />{Number(tour.rating).toFixed(1)}</span>}
        </div>
        <div className={`mt-0.5 text-ink-faint ${large ? 'text-xs' : 'text-2xs'}`}>{tour.departures>0 ? t(`${tour.departures} lịch khởi hành`, `${tour.departures} departures`) : t('Đang chờ lịch khởi hành mới','New departure dates pending')}</div>
      </div>
      </Link>
      {tour.departures > 0 && tour.next?.id && tour.bookable !== false && <Link to={`/tour/${tour.tour_id}?departure=${encodeURIComponent(tour.next.id)}#tour-reserve`} className="mx-3 mb-3 rounded-full bg-chili px-4 py-2.5 text-center font-utility text-xs font-semibold text-chili-ink">{t('Đặt tour','Book tour')}</Link>}
    </article>
  )
}
