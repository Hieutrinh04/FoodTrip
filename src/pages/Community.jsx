import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ChatCircle, Compass, MagnifyingGlass, Plus, ArrowClockwise, Camera, MapPin, FilmSlate, PenNib, ShieldCheck, UsersThree, MapTrifold } from '@phosphor-icons/react'
import { motion } from 'framer-motion'
import { personalPage, PersonalHeader, personalAction } from '../components/account/PersonalPage.jsx'
import { avatarTone } from '../lib/avatarTone.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import GuestLoginWall from '../components/auth/GuestLoginWall.jsx'
import PostComposer from '../components/community/PostComposer.jsx'
import PostCard from '../components/community/PostCard.jsx'
import CommunityTours from '../components/community/CommunityTours.jsx'
import VideoPostCard from '../components/community/VideoPostCard.jsx'
import CommentThread from '../components/community/CommentThread.jsx'
import { useCommunityText } from '../components/community/communityUi.js'
import { getCommunityPost, POST_PAGE_SIZE } from '../lib/community.js'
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
  const [feed, setFeed] = useState('latest')
  const mine = feed === 'mine'
  const photosOnly = feed === 'photos'
  const [search, setSearch] = useState('')
  const [input, setInput] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [notice, setNotice] = useState(location.state?.communityNotice || '')
  const request = useRef(0)
  const mineId = mine ? user?.id : null

  useEffect(() => { if (!user && mine) setFeed('latest') }, [user, mine])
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
      : listCommunityFeed({ mine: mineId, photosOnly, search: user ? search : '', limit: POST_PAGE_SIZE, signal: controller.signal })
    promise.then((data) => {
      if (token !== request.current) return
      setRows(data); setHasMore(!detailId && data.length === POST_PAGE_SIZE)
    }).catch(() => { if (!controller.signal.aborted) setError('load') })
      .finally(() => { if (token === request.current) setLoading(false) })
    return () => { controller.abort(); requests.current++ }
  }, [postId, videoId, detailId, mineId, photosOnly, search, refresh, user, authLoading])

  async function more() {
    if (!user) { setAuthOpen(true); return }
    if (loading || moreBusy) return
    const token = request.current
    setMoreBusy(true); setError('')
    try {
      const data = await listCommunityFeed({ mine: mineId, photosOnly, search, cursor: rows.at(-1) })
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
  return <div className={personalPage + ' community-page'}>
    <PersonalHeader icon={UsersThree} title={detailId ? t('Bài viết cộng đồng', 'Community post') : t('Cộng đồng FoodTrip', 'FoodTrip community')}>
      <div className="flex flex-wrap gap-2">
        {detailId ? <Link to="/community" className="community-text-button community-back"><ArrowLeft size={17} />{t('Về bảng tin', 'Back to feed')}</Link> : <Link to="/explore" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-3 text-sm font-semibold hover:border-chili min-[901px]:hidden">
          <MapTrifold size={18} />{t('Khám phá bản đồ', 'Explore the map')}
        </Link>}
        {!detailId && <Link className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-3 text-sm font-semibold hover:border-chili min-[901px]:hidden" to="/share"><FilmSlate size={18} />{t('Chia sẻ video', 'Share video')}</Link>}
        {detailId && !composing && <button type="button" className={personalAction} onClick={() => {
          if (!user) { setAuthOpen(true); return }
          setComposing(true)
          if (detailId) navigate('/community')
        }}><PenNib size={18} weight="bold" />{t('Viết bài', 'Write a post')}</button>}
      </div>
    </PersonalHeader>

    <div className="community-layout"><aside className="community-sidebar"><nav aria-label={t('Điều hướng cộng đồng', 'Community navigation')}><Link to="/community" className={!detailId && !mine ? 'active' : ''} onClick={() => { setFeed('latest'); setSearch(''); setInput('') }}><ChatCircle size={19} />{t('Nhật ký chuyến đi', 'Travel stories')}</Link><Link to="/explore"><Compass size={19} />{t('Khám phá trên bản đồ', 'Explore the map')}</Link><Link to="/share"><FilmSlate size={19} />{t('Chia sẻ video quán ăn', 'Share a food video')}</Link></nav><div className="community-guidelines"><strong><ShieldCheck size={17} weight="duotone" />{t('Một cộng đồng tử tế', 'A thoughtful community')}</strong><p>{t('Chỉ đăng ảnh bạn được phép dùng. Ghim đúng nơi và giữ kín thông tin riêng tư.', 'Use photos you can share. Pin the right place and respect privacy.')}</p><Link to="/contact">{t('Liên hệ hỗ trợ / báo nội dung', 'Contact support / report content')} →</Link></div></aside>
      <div className="community-feed">
        {notice && <p className="community-notice" role="status">{notice}</p>}
        {!detailId && <>
          {!composing && <button type="button" className="community-start community-card" onClick={() => user ? setComposing(true) : setAuthOpen(true)}><span className={`community-avatar tone-${avatarTone(user?.email ?? '')}`}>{user?.email ? user.email.slice(0, 1).toUpperCase() : <Plus size={23} />}</span><span><strong>{t('Bạn vừa khám phá nơi nào?', 'Where have you been lately?')}</strong><span className="community-start-chips" aria-hidden="true"><span><Camera size={14} />{t('Đăng ảnh', 'Add photos')}</span><span><MapPin size={14} />{t('Ghim địa điểm', 'Pin a place')}</span><span><PenNib size={14} />{t('Kể chuyến đi', 'Tell your story')}</span></span></span><span className="community-start-plus"><Camera size={21} weight="bold" /></span></button>}
          {composing && <PostComposer onSaved={saved} onCancel={() => setComposing(false)} onLogin={() => setAuthOpen(true)} />}
          <div className="community-controls">
            <div className="community-feed-tools">
              <div className="community-tabs" role="group" aria-label={t('Lọc bảng tin', 'Filter feed')}>
                {[
                  ['latest', t('Mới nhất', 'Latest')],
                  ['photos', t('Ảnh', 'Photos')],
                  ['mine', t('Bài của tôi', 'My posts')],
                ].map(([key, label]) => <button key={key} type="button" aria-pressed={feed === key}
                  className={feed === key ? 'active' : ''}
                  onClick={() => key === 'mine' && !user ? setAuthOpen(true) : setFeed(key)}>
                  {feed === key && <motion.span layoutId="community-tab" className="community-tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <span>{label}</span>
                </button>)}
              </div>
              <button className="community-icon" type="button" disabled={loading} aria-label={t('Làm mới bảng tin', 'Refresh feed')} onClick={() => setRefresh(value => value + 1)}><ArrowClockwise size={20} /></button>
            </div>
          <form className="community-feed-search" onSubmit={(event) => { event.preventDefault(); if (user) setSearch(input.trim()); else setAuthOpen(true) }}><MagnifyingGlass size={19} /><input aria-label={t('Tìm bài theo tên địa điểm', 'Search posts by place name')} maxLength={200} value={input} onChange={(event) => setInput(event.target.value)} placeholder={t('Tìm bài theo địa điểm…', 'Search posts by place…')} /><button type="submit">{t('Tìm', 'Search')}</button></form>
          </div>
          {search && <button className="community-text-button" type="button" onClick={() => { setInput(''); setSearch('') }}>{t('Bỏ bộ lọc:', 'Clear filter:')} {search} ×</button>}
        </>}
        {loading && <div className="community-card community-empty" role="status">{t('Đang tải bài chia sẻ…', 'Loading stories…')}</div>}
        {error && <div className="community-card community-error" role="alert"><p>{t('Chưa tải được cộng đồng. Kiểm tra kết nối và thử lại.', 'Could not load the community. Check your connection and retry.')}</p><button type="button" className="community-button" onClick={() => error === 'more' ? more() : setRefresh((value) => value + 1)}>{t('Thử lại', 'Retry')}</button></div>}
        {!loading && !error && !rows.length && <div className="community-card community-empty"><Compass size={44} weight="duotone" /><h2>{detailId ? t('Không tìm thấy bài viết', 'Post not found') : photosOnly ? t('Chưa có ảnh chuyến đi', 'No trip photos yet') : search ? t('Chưa có câu chuyện ở đây', 'No stories found') : mine ? t('Chuyến đi của bạn đang chờ được kể', 'Your adventures are waiting to be shared') : t('Bắt đầu một câu chuyện mới', 'Start a new story')}</h2><p>{detailId ? t('Link có thể không đúng hoặc bài viết đã bị xóa.', 'The link may be incorrect or the post was deleted.') : t('Chia sẻ một điểm đến bạn yêu thích để mọi người cùng khám phá.', 'Share a place you love for others to discover.')}</p>{!detailId && !composing && <button className="community-button community-primary" onClick={() => user ? setComposing(true) : setAuthOpen(true)}>{t('Chia sẻ chuyến đi', 'Share your trip')}</button>}</div>}
        {!loading && (user ? rows : guestPreview(rows)).map((row) => row.kind === 'video' ? <VideoPostCard key={feedKey(row)} entry={row} detail={Boolean(detailId)} /> : <PostCard key={feedKey(row)} post={row} detail={Boolean(postId)} onChanged={(updated) => setRows((old) => old.map((item) => item.id === updated.id ? updated : item))} onDeleted={deleted} onLogin={() => setAuthOpen(true)} />)}
        {!user && !authLoading && !loading && <GuestLoginWall title={t('Đăng nhập để xem thêm câu chuyện', 'Sign in to see more stories')} />}
        {user && hasMore && !loading && <button className="community-button community-load-more" type="button" disabled={moreBusy} onClick={more}>{moreBusy ? t('Đang tải…', 'Loading…') : t('Xem thêm câu chuyện', 'More stories')}</button>}
        {!detailId && feed === 'latest' && !search && !loading && !error && (!user || !hasMore) && <CommunityTours key={user?.id ?? 'guest'} />}
        {user && postId && !loading && rows.length === 1 && <CommentThread key={`${user.id}-${postId}`} postId={postId} onLogin={() => setAuthOpen(true)} />}
      </div>
    </div>
    {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
  </div>
}
