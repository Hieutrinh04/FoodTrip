import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarBlank, Compass, MapPin, ShareNetwork } from '@phosphor-icons/react'
import { useCommunityText } from './communityUi.js'
import RemoteImage from '../ui/RemoteImage.jsx'
import { tourDurationLabel, tourMoney } from '../../lib/tours.js'
import { pricingOf } from '../../lib/tourPricing.js'

/**
 * A tour an operator has just published, as it appears in the community feed:
 * who runs it, where, how long, the price from and the next departure, with a
 * link to the tour page where seats are requested.
 */
export default function TourPostCard({ entry }) {
  const t = useCommunityText()
  const lang = t('vi', 'en')
  const tour = entry.tour
  const path = `/tour/${tour.id}`
  const [shareLink, setShareLink] = useState('')
  const photos = [...new Set([tour.cover_url, ...(tour.gallery ?? [])].filter(Boolean))].slice(0, 3)
  const next = tour.next_departure
  const lodging = pricingOf(tour).lodgingOptions
  async function share() {
    const url = new URL(path, window.location.origin).href
    setShareLink(url)
    try { await navigator.clipboard.writeText(url) } catch { /* The selectable link remains available. */ }
  }
  return <article className="community-card community-post lift">
    <header className="community-post-header">
      <span className="community-avatar tone-tour" aria-hidden="true"><Compass size={22} /></span>
      <div><strong>{tour.operator_name}</strong><div className="community-meta"><span className="community-kind kind-tour">Tour</span>{t('vừa mở tour mới', 'opened a new tour')} · <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString(t('vi-VN', 'en-US'))}</time></div></div>
    </header>
    <div className="community-place"><span className="community-place-pin"><MapPin size={20} weight="fill" /></span><div><h2><Link to={path}>{tour.title}</Link></h2><p>{[tour.destination, next && tourDurationLabel(next, lang)].filter(Boolean).join(' · ')}</p></div></div>
    {tour.summary && <p className="community-body">{tour.summary}</p>}
    {photos.length > 0 && (
      <Link to={path} className="group zoom-media mt-3 grid grid-cols-3 gap-1.5 overflow-hidden rounded-2xl" aria-label={tour.title}>
        {photos.map((src, i) => <RemoteImage key={src} src={src} alt={i === 0 ? tour.title : ''} className={`h-28 w-full object-cover ${photos.length === 1 ? 'col-span-3 h-48' : i === 0 && photos.length === 2 ? 'col-span-2' : ''}`} />)}
      </Link>
    )}
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {tour.from_price != null && <span className="font-bold text-chili tabular">{t('Từ', 'From')} {tourMoney(tour.from_price)}{t('/người', '/person')}</span>}
      {next && <span className="inline-flex items-center gap-1 text-ink-muted"><CalendarBlank size={14} />{t('Chuyến gần nhất', 'Next departure')} {new Date(next.starts_at).toLocaleDateString(t('vi-VN', 'en-GB'), { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })}{tour.departures > 1 ? t(` · ${tour.departures} lịch`, ` · ${tour.departures} dates`) : ''}</span>}
      {!next && <span className="text-ink-muted">{t('Đang chờ lịch khởi hành mới','New departure dates pending')}</span>}
      {lodging.length > 0 && <span className="text-ink-muted">{lodging.map((o) => o.name).join(' / ')}</span>}
    </div>
    <footer className="community-post-actions">
      <Link to={path} className="community-text-button font-semibold text-chili"><Compass size={19} />{next ? t('Xem tour & giữ chỗ','View tour & reserve') : t('Xem chương trình tour','View tour programme')}</Link>
      <button type="button" className="community-text-button" onClick={share}><ShareNetwork size={19} />{t('Chia sẻ liên kết', 'Share link')}</button>
    </footer>
    {shareLink && <label className="community-share-link">{t('Link trang tour', 'Tour page link')}<input readOnly value={shareLink} onFocus={(event) => event.target.select()} /></label>}
  </article>
}
