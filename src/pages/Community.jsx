import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ChatCircle, Compass, MagnifyingGlass, Plus, ArrowClockwise, Camera, MapPin, FilmSlate, PenNib, ShieldCheck, ForkKnife, MapTrifold } from '@phosphor-icons/react'
import { motion } from 'framer-motion'
import SplitHeadline from '../components/ui/SplitHeadline.jsx'
import { avatarTone } from '../lib/avatarTone.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import GuestLoginWall from '../components/auth/GuestLoginWall.jsx'
import PostComposer from '../components/community/PostComposer.jsx'
import PostCard from '../components/community/PostCard.jsx'
import VideoPostCard from '../components/community/VideoPostCard.jsx'
import TourPostCard from '../components/community/TourPostCard.jsx'
import CommentThread from '../components/community/CommentThread.jsx'
import { useCommunityText } from '../components/community/communityUi.js'
import { communityPhotoUrl, getCommunityPost, POST_PAGE_SIZE } from '../lib/community.js'
import { feedKey, getCommunityVideo, guestPreview, listCommunityFeed } from '../lib/communityFeed.js'
import { isUuid } from '../lib/communityValidation.js'
import './Community.css'

export default function Community() {
  const t = useCommunityText()
  const { user, loading: authLoading } = useAuth()
  const { postId, videoId } = useParams()
  const detailId = postId ?? videoId
  const navigate = useNavigate()
  const location = useLocation()
  const [authOpen, setAuthOpen] = useState(false)
  const [composing, setComposing] = useState(false)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [moreBusy, setMoreBusy] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [mine, setMine] = useState(false)
  const [search, setSearch] = useState('')
  const [input, setInput] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [notice, setNotice] = useState(location.state?.communityNotice || '')
  const request = useRef(0)
  const mineId = mine ? user?.id : null

  useEffect(() => { if (!user) setMine(false) }, [user])
  useEffect(() => {
    if (!loading && postId && location.hash === '#discussion') document.getElementById('discussion')?.scrollIntoView()
  }, [loading, postId, location.hash])
  useEffect(() => {
    if (authLoading) return undefined
    const requests = request
    const controller = new AbortController()
    const token = ++request.current
    setRows([]); setLoading(true); setError(''); setMoreBusy(false)
    const promise = detailId
      ? isUuid(detailId) ? (videoId ? getCommunityVideo(detailId, controller.signal) : getCommunityPost(detailId, controller.signal)).then((row) => row ? [row] : []) : Promise.resolve([])
      : listCommunityFeed({ mine: mineId, search: user ? search : '', limit: POST_PAGE_SIZE, signal: controller.signal })
    promise.then((data) => {
      if (token !== request.current) return
      setRows(data); setHasMore(!detailId && data.length === POST_PAGE_SIZE)
    }).catch(() => { if (!controller.signal.aborted) setError('load') })
      .finally(() => { if (token === request.current) setLoading(false) })
    return () => { controller.abort(); requests.current++ }
  }, [postId, videoId, detailId, mineId, search, refresh, user, authLoading])

  async function more() {
    if (!user) { setAuthOpen(true); return }
    if (loading || moreBusy) return
    const token = request.current
    setMoreBusy(true); setError('')
    try {
      const data = await listCommunityFeed({ mine: mineId, search, cursor: rows.at(-1) })
      if (token !== request.current) return
      setRows((old) => [...old, ...data.filter((row) => !old.some((item) => feedKey(item) === feedKey(row)))]); setHasMore(data.length === POST_PAGE_SIZE)
    } catch { if (token === request.current) setError('more') }
    finally { if (token === request.current) setMoreBusy(false) }
  }
  function saved(row) { setComposing(false); navigate(`/community/${row.id}`, { state: { communityNotice: t('Đã đăng chia sẻ của bạn.', 'Your post is published.') } }) }
  function deleted(id, photosRemoved) {
    setRows((old) => old.filter((row) => row.id !== id))
    const message = photosRemoved ? t('Đã xóa bài viết, ảnh và các bình luận. Không thể hoàn tác.', 'Post, photos and comments deleted. This cannot be undone.') : t('Đã xóa bài viết và bình luận; chưa xóa được tệp ảnh trên máy chủ. Cần liên hệ hỗ trợ để dọn ảnh.', 'Post and comments deleted; image files could not be removed. Contact support for cleanup.')
    setNotice(message)
    if (postId) navigate('/community', { state: { communityNotice: message } })
  }
  return <div className="community-page stagger-in">
    <header className="community-hero">
      <div className="community-hero-copy">
        <span className="community-eyebrow"><span className="community-eyebrow-dot" />FOODTRIP COMMUNITY</span>
        <SplitHeadline text={t('Đi một nơi. Kể một chuyện.', 'Go somewhere. Share a story.')} />
        <p>{t('Những điểm đến đáng nhớ, qua lời kể của người đã đi.', 'Memorable places, told by the people who have been there.')}</p>
        <div className="community-hero-actions">
          <button type="button" className="community-button community-primary magnetic press shine" onClick={() => { if (!user) { setAuthOpen(true); return } setComposing(true); if (detailId) navigate('/community') }}><PenNib size={18} weight="bold" />{t('Kể câu chuyện của bạn', 'Tell your story')}</button>
          <Link to="/explore" className="community-button press"><MapTrifold size={18} />{t('Khám phá bản đồ', 'Explore the map')}</Link>
        </div>
      </div>
      <PostcardCollage rows={rows} t={t} />
    </header>
    <div className="community-layout"><aside className="community-sidebar"><div className="community-sidebar-intro"><span className="community-symbol float-soft"><Compass size={30} weight="duotone" /></span><h2>{t('Đi cùng cảm hứng.', 'Find your next adventure.')}</h2><p>{t('Một bức ảnh, một chiếc ghim, một trải nghiệm thật. Chuyến đi tiếp theo có thể bắt đầu từ đây.', 'A photo, a pin, a real experience. Your next trip could start here.')}</p></div><nav aria-label={t('Điều hướng cộng đồng', 'Community navigation')}><Link to="/community" className={!detailId && !mine ? 'active' : ''} onClick={() => { setMine(false); setSearch(''); setInput('') }}><ChatCircle size={19} />{t('Bảng tin cộng đồng', 'Community feed')}</Link><Link to="/explore"><Compass size={19} />{t('Khám phá trên bản đồ', 'Explore the map')}</Link><Link to="/share"><FilmSlate size={19} />{t('Chia sẻ video quán ăn', 'Share a food video')}</Link></nav><div className="community-guidelines"><strong><ShieldCheck size={17} weight="duotone" />{t('Một cộng đồng tử tế', 'A thoughtful community')}</strong><p>{t('Chia sẻ ảnh bạn có quyền sử dụng. Ghim đúng địa điểm, không công khai thông tin riêng tư. Tôn trọng những trải nghiệm khác nhau.', 'Only share photos you have permission to use. Pin the correct place, protect private information and respect different experiences.')}</p><Link to="/contact">{t('Liên hệ hỗ trợ / báo nội dung', 'Contact support / report content')} →</Link></div></aside>
      <div className="community-feed">
        {notice && <p className="community-notice" role="status">{notice}</p>}
        {detailId ? <Link to="/community" className="community-text-button community-back"><ArrowLeft size={17} />{t('Về bảng tin', 'Back to feed')}</Link> : <>
          {!composing && <button type="button" className="community-start community-card lift" onClick={() => user ? setComposing(true) : setAuthOpen(true)}><span className={`community-avatar tone-${avatarTone(user?.email ?? '')}`}>{user?.email ? user.email.slice(0, 1).toUpperCase() : <Plus size={23} />}</span><span><strong>{t('Bạn vừa khám phá nơi nào?', 'Where have you been lately?')}</strong><small>{t('Chia sẻ địa điểm, hình ảnh và câu chuyện của bạn', 'Share a place, photos and your story')}</small><span className="community-start-chips" aria-hidden="true"><span><Camera size={14} />{t('Ảnh', 'Photos')}</span><span><MapPin size={14} />{t('Ghim địa điểm', 'Pin a place')}</span><span><PenNib size={14} />{t('Câu chuyện', 'Story')}</span></span></span><span className="community-start-plus"><Plus size={20} weight="bold" /></span></button>}
          {composing && <PostComposer onSaved={saved} onCancel={() => setComposing(false)} onLogin={() => setAuthOpen(true)} />}
          <div className="community-feed-tools"><div className="community-tabs"><button type="button" aria-pressed={!mine} className={!mine ? 'active' : ''} onClick={() => setMine(false)}>{!mine && <motion.span layoutId="community-tab" className="community-tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}<span>{t('Mới nhất', 'Latest')}</span></button><button type="button" aria-pressed={mine} className={mine ? 'active' : ''} onClick={() => user ? setMine(true) : setAuthOpen(true)}>{mine && <motion.span layoutId="community-tab" className="community-tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}<span>{t('Bài của tôi', 'My posts')}</span></button></div><button className="community-icon" type="button" disabled={loading} aria-label={t('Làm mới bảng tin', 'Refresh feed')} onClick={() => setRefresh((value) => value + 1)}><ArrowClockwise size={20} /></button></div>
          <form className="community-feed-search" onSubmit={(event) => { event.preventDefault(); if (user) setSearch(input.trim()); else setAuthOpen(true) }}><MagnifyingGlass size={19} /><input aria-label={t('Tìm bài theo tên địa điểm', 'Search posts by place name')} maxLength={200} value={input} onChange={(event) => setInput(event.target.value)} placeholder={t('Tìm một địa điểm trong cộng đồng…', 'Find a place in the community…')} /><button type="submit">{t('Tìm', 'Search')}</button></form>
          {search && <button className="community-text-button" type="button" onClick={() => { setInput(''); setSearch('') }}>{t('Bỏ bộ lọc:', 'Clear filter:')} {search} ×</button>}
        </>}
        {loading && <div className="community-card community-empty" role="status">{t('Đang tải bài chia sẻ…', 'Loading stories…')}</div>}
        {error && <div className="community-card community-error" role="alert"><p>{t('Chưa tải được cộng đồng. Kiểm tra kết nối và thử lại.', 'Could not load the community. Check your connection and retry.')}</p><button type="button" className="community-button" onClick={() => error === 'more' ? more() : setRefresh((value) => value + 1)}>{t('Thử lại', 'Retry')}</button></div>}
        {!loading && !error && !rows.length && <div className="community-card community-empty"><Compass size={44} weight="duotone" /><h2>{detailId ? t('Không tìm thấy bài viết', 'Post not found') : search ? t('Chưa có câu chuyện ở đây', 'No stories found') : mine ? t('Chuyến đi của bạn đang chờ được kể', 'Your adventures are waiting to be shared') : t('Bắt đầu một câu chuyện mới', 'Start a new story')}</h2><p>{detailId ? t('Link có thể không đúng hoặc bài viết đã bị xóa.', 'The link may be incorrect or the post was deleted.') : t('Chia sẻ một điểm đến bạn yêu thích để mọi người cùng khám phá.', 'Share a place you love for others to discover.')}</p>{!detailId && !composing && <button className="community-button community-primary" onClick={() => setComposing(true)}>{t('Viết bài đầu tiên', 'Write a post')}</button>}</div>}
        {!loading && (user ? rows : guestPreview(rows)).map((row) => row.kind === 'video' ? <VideoPostCard key={feedKey(row)} entry={row} detail={Boolean(detailId)} /> : row.kind === 'tour' ? <TourPostCard key={feedKey(row)} entry={row} /> : <PostCard key={feedKey(row)} post={row} detail={Boolean(postId)} onChanged={(updated) => setRows((old) => old.map((item) => item.id === updated.id ? updated : item))} onDeleted={deleted} onLogin={() => setAuthOpen(true)} />)}
        {!user && !authLoading && !loading && <GuestLoginWall title={t('Đăng nhập để xem thêm câu chuyện', 'Sign in to see more stories')} />}
        {user && hasMore && !loading && <button className="community-button community-load-more" type="button" disabled={moreBusy} onClick={more}>{moreBusy ? t('Đang tải…', 'Loading…') : t('Xem thêm câu chuyện', 'More stories')}</button>}
        {user && postId && !loading && rows.length === 1 && <CommentThread key={`${user.id}-${postId}`} postId={postId} onLogin={() => setAuthOpen(true)} />}
      </div>
    </div>
    {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
  </div>
}

/**
 * Up to three recent places as pinned postcards: photos from the feed when
 * there are some, painted stamps when not. Decorative — the feed below is the
 * content — so it is hidden from screen readers and holds no links.
 */
function PostcardCollage({ rows, t }) {
  const cards = []
  for (const row of rows) {
    if (cards.length === 3) break
    const name = row.kind === 'video' ? row.review?.placeName : row.kind === 'tour' ? row.tour?.title : row.place_name
    const photo = row.kind === 'tour' ? row.tour?.cover_url : row.photo_paths?.[0] ? communityPhotoUrl(row.photo_paths[0]) : null
    if (name && !cards.some((c) => c.name === name)) cards.push({ name, photo })
  }
  const stamps = [
    { icon: ForkKnife, tone: 'chili', name: t('Quán ngon', 'Good food') },
    { icon: Compass, tone: 'herb', name: t('Điểm đến', 'Places') },
    { icon: Camera, tone: 'lantern', name: t('Khoảnh khắc', 'Moments') },
  ]
  return (
    <div className="community-collage" aria-hidden="true">
      {stamps.map((stamp, i) => {
        const card = cards[i]
        const Icon = stamp.icon
        return (
          <figure key={i} className={`community-postcard community-postcard-${i}`}>
            {card?.photo
              ? <img src={card.photo} alt="" loading="lazy" referrerPolicy="no-referrer" />
              : <span className={`community-stamp tone-${stamp.tone}`}><Icon size={34} weight="duotone" /></span>}
            <figcaption>{card?.name ?? stamp.name}</figcaption>
            <span className="community-pin" />
          </figure>
        )
      })}
      <span className="community-postmark">FOODTRIP · {new Date().getFullYear()}</span>
    </div>
  )
}
