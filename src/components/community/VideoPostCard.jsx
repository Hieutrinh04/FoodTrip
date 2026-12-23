import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FilmSlate, MapPin, ShareNetwork } from '@phosphor-icons/react'
import VideoReviewCard from '../video/VideoReviewCard.jsx'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useCommunityText } from './communityUi.js'
import ReportButton from '../reports/ReportButton.jsx'

export default function VideoPostCard({ entry, detail = false }) {
  const t = useCommunityText()
  const { user } = useAuth()
  const [shareLink, setShareLink] = useState('')
  const review = entry.review
  const path = `/community/video/${review.id}`
  async function share() {
    const url = new URL(path, window.location.origin).href
    setShareLink(url)
    try { await navigator.clipboard.writeText(url) } catch { /* The selectable link remains available. */ }
  }
  return <article className="community-card community-post" data-detail={detail}>
    <header className="community-post-header"><span className="community-avatar tone-video" aria-hidden="true"><FilmSlate size={22} /></span><div><strong>{t('Chia sẻ quán từ video', 'A place shared from a video')}</strong><div className="community-meta"><span className="community-kind kind-video">Video</span><time dateTime={review.addedAt}>{new Date(review.addedAt).toLocaleString(t('vi-VN', 'en-US'), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></div></div></header>
    <div className="community-place"><span className="community-place-pin"><MapPin size={20} weight="fill" /></span><div><h2>{detail ? review.placeName : <Link to={path}>{review.placeName}</Link>}</h2>{review.address && <p>{review.address}</p>}</div></div>
    {review.note && <p className="community-body">{review.note}</p>}
    <VideoReviewCard review={review} />
    <footer className="community-post-actions"><button type="button" className="community-text-button" onClick={share}><ShareNetwork size={19} />{t('Chia sẻ liên kết', 'Share link')}</button>{user?.id === review.userId && <Link className="community-text-button" to="/share?mine=1">{t('Quản lý bài video của tôi', 'Manage my video posts')}</Link>}</footer>
    <ReportButton kind="video_review" id={review.id} ownerId={review.userId} />
    {shareLink && <label className="community-share-link">{t('Link bài viết trên Cộng đồng', 'Community post link')}<input readOnly value={shareLink} onFocus={(event) => event.target.select()} /></label>}
  </article>
}
