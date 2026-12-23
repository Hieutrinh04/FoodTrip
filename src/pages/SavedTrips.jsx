import { tripToolbar, tripActions } from '../components/ticket/tripToolbar.js'
import { personalPage, PersonalHeader, personalAction, CollectionFilters } from '../components/account/PersonalPage.jsx'
import { searchKey } from '../lib/searchKey.js'
import { useTripLinks } from '../hooks/useTripLinks.js'
import SavedOrderCard from '../components/booking/SavedOrderCard.jsx'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../components/ui/Toast.jsx'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarBlank, Users, LockSimple, LinkSimple, Wallet, Sparkle, Trash, MapTrifold, ArrowLeft, ShareNetwork, Check, UserCircle, Compass, FileXls, FilePdf, PlayCircle } from '@phosphor-icons/react'
import ItineraryTicket from '../components/ticket/ItineraryTicket.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import { getCity, getPlace, registerCustomPlaces } from '../data/destinations.js'
import { getMyItineraries, deleteItinerary, setItineraryPublic } from '../lib/itineraries.js'
import { fetchCustomPlaces } from '../lib/customPlacesCache.js'
import { shareOrCopyLink } from '../lib/shareLink.js'
import { createLiveTrip } from '../lib/liveTrips.js'
import { destinationWeatherLocation } from '../lib/tripWeather.js'
import GettingThere from '../components/planner/GettingThere.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const C = {
  vi: {
    eyebrow: 'Lịch trình của tôi',
    loginTitle: 'Đăng nhập để xem lịch trình đã lưu',
    loginHint: 'Các lịch trình bạn lưu sẽ xuất hiện ở đây để xem lại bất cứ lúc nào.',
    loginCta: 'Đăng nhập',
    emptyTitle: 'Chưa có lịch trình nào',
    empty: 'Chọn “Lưu lịch trình” hoặc thanh toán đơn chung để tự động lưu.',
    emptyCta: 'Tạo lịch trình',
    loading: 'Đang tải lịch trình…',
    loadError: 'Chưa tải được lịch trình. Hãy kiểm tra kết nối và thử lại.', actionError: 'Chưa thực hiện được thao tác. Dữ liệu chưa được xác nhận thay đổi; vui lòng thử lại.', retry: 'Thử lại', stopShare: 'Ngừng chia sẻ', public: 'Đã chia sẻ', private: 'Chỉ mình tôi',
    confirmStopShare: 'Ngừng chia sẻ lịch trình? Người khác sẽ không tải lại được bằng liên kết cũ. Nội dung họ đã xem hoặc tải xuống không thể thu hồi.',
    confirmDelete: 'Xoá lịch trình này? Không thể hoàn tác.',
    view: 'Xem', delete: 'Xoá', back: 'Quay lại danh sách',
    share: 'Chia sẻ', shareCopied: 'Đã sao chép!', shareShared: 'Đã chia sẻ!', shareError: 'Chia sẻ thất bại.',
    shareTitle: (dest) => `Lịch trình ${dest} trên FoodTrip`, shareText: 'Xem lịch trình mình vừa tạo trên FoodTrip nè!',
    duration: (n) => (n === 1 ? '1 ngày' : `${n} ngày ${n - 1} đêm`),
    budgetPerPerson: '/người',
    peopleN: (n) => `${n} người`,
    showMap: 'Xem bản đồ trực tiếp', hideMap: 'Ẩn bản đồ',
    exportExcel: 'Xuất Excel', exportPdf: 'Xuất PDF',
    startLive: 'Bắt đầu hành trình chung', startingLive: 'Đang mở phòng…', startLiveError: 'Không thể mở phòng hành trình.',
    loadingMap: 'Đang tải bản đồ…', exportingExcel: 'Đang tạo file Excel…', exportExcelError: 'Không thể tạo file Excel, hãy thử lại.',
  },
  en: {
    eyebrow: 'My trips',
    loginTitle: 'Log in to see your saved trips',
    loginHint: 'Itineraries you save show up here so you can revisit them any time.',
    loginCta: 'Log in',
    emptyTitle: 'No saved itineraries yet',
    empty: 'Save your itinerary while planning or complete a combined payment to save it automatically.',
    emptyCta: 'Plan a trip',
    loading: 'Loading your trips…',
    loadError: 'Could not load trips. Check your connection and retry.', actionError: 'Could not confirm this change. Please try again.', retry: 'Retry', stopShare: 'Stop sharing', public: 'Shared by link', private: 'Only me',
    confirmStopShare: 'Stop sharing this trip? Others cannot reload the old link. Content they already viewed or downloaded cannot be recalled.',
    confirmDelete: 'Delete this itinerary? This cannot be undone.',
    view: 'View', delete: 'Delete', back: 'Back to list',
    share: 'Share', shareCopied: 'Copied!', shareShared: 'Shared!', shareError: 'Share failed.',
    shareTitle: (dest) => `${dest} itinerary on FoodTrip`, shareText: 'Check out this trip I planned on FoodTrip!',
    duration: (n) => (n === 1 ? '1 day' : `${n} days, ${n - 1} ${n === 2 ? 'night' : 'nights'}`),
    budgetPerPerson: '/person',
    peopleN: (n) => n === 1 ? '1 person' : `${n} people`,
    showMap: 'Show live map', hideMap: 'Hide map',
    exportExcel: 'Export Excel', exportPdf: 'Export PDF',
    startLive: 'Start live journey', startingLive: 'Opening room…', startLiveError: 'Could not open the live journey room.',
    loadingMap: 'Loading map…', exportingExcel: 'Creating Excel file…', exportExcelError: 'Could not create the Excel file — please try again.',
  },
}

const ItineraryMapPanel = lazy(() => import('../components/map/ItineraryMapPanel.jsx'))
const TripWeatherAdvice = lazy(() => import('../components/planner/TripWeatherAdvice.jsx'))

function formatVnd(n) {
  return n.toLocaleString('vi-VN') + 'đ'
}

function tripCity(trip) {
  const city = trip.city_id && getCity(trip.city_id)
  if (city) return city
  return { id: 'custom', pattern: 'skyline', accent: 'chili', name: { vi: trip.custom_city_name || trip.city_id, en: trip.custom_city_name || trip.city_id } }
}

async function hydrateCustomPlaces(days) {
  const missingIds = new Set()
  for (const day of days) {
    for (const stop of day) {
      if (!getPlace(stop.placeId)) missingIds.add(stop.placeId)
    }
  }
  if (!missingIds.size) return
  const places = await fetchCustomPlaces([...missingIds])
  registerCustomPlaces(places)
}

export default function SavedTrips() {
  const { user } = useAuth()
  return <SavedTripsForAccount key={user?.id ?? 'guest'} />
}

function SavedTripsForAccount() {
  const toast = useToast()
  const navigate = useNavigate()
  // ?open=<id>: a trip just created elsewhere (e.g. from a shared video) opens straight away.
  const [searchParams, setSearchParams] = useSearchParams()
  const openId = searchParams.get('open')
  const { lang } = useLanguage()
  const c = C[lang]
  const { user, hasAuth } = useAuth()
  const [status, setStatus] = useState('loading') // loading | ready
  const [trips, setTrips] = useState([])
  const lastOpened = useRef(null)
  const back = useRef(null)
  const [query, setQuery] = useState('')
  const [visibility, setVisibility] = useState('all')
  const t = (vi, en) => lang === 'vi' ? vi : en
  const term = searchKey(query)
  const results = trips.filter(trip => {
    if (visibility !== 'all' && Boolean(trip.is_public) !== (visibility === 'public')) return false
    return !term || Object.values(tripCity(trip).name).some(name => searchKey(name).includes(term))
  })
  const [openTrip, setOpenTrip] = useState(null)
  const {links:orders,error:orderError,refresh:reloadOrders}=useTripLinks({plan:openTrip?.id,enabled:Boolean(openTrip)})
  const paidServices=orders?.flatMap(order=>order.items??[])??[]
  const activeServices=paidServices.filter(item=>!['cancelled','expired','rejected','guest_cancelled','no_show'].includes(item.status))
  const services=orders?.length ? activeServices.filter(item=>item.kind!=='tour') : openTrip?.services??[]
  const [shareStatusById, setShareStatusById] = useState({})
  const [authOpen, setAuthOpen] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [liveStatus, setLiveStatus] = useState('idle')
  const [excelStatus, setExcelStatus] = useState('idle')
  const [revision, setRevision] = useState(0)
  const [actionError, setActionError] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const openTripWeatherLocation = useMemo(
    () => openTrip ? destinationWeatherLocation(openTrip.city_id, (openTrip.days?.flat() ?? []).map((stop) => getPlace(stop.placeId) ?? stop.placeSnapshot ?? stop)) : null,
    [openTrip],
  )
  // The saved home city, changeable here (an older trip has none).
  const [originChoice, setOriginChoice] = useState(null)
  useEffect(() => { setOriginChoice(openTrip?.origin_id ?? '') }, [openTrip])

  useEffect(() => {
    if (!user) {
      setStatus('ready')
      setTrips([])
      return
    }
    setStatus('loading')
    let active = true
    getMyItineraries(user.id).then((data) => {
      if (!active) return
      setTrips(data)
      setStatus('ready')
    }).catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [user, revision])

  useEffect(() => {
    if (status !== 'ready' || !openId) return
    const trip = trips.find((t) => t.id === openId)
    setSearchParams((prev) => { const next = new URLSearchParams(prev); next.delete('open'); return next }, { replace: true })
    if (trip) openTripView(trip)
    // openTripView only reads state setters; running once per id is the intent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, trips])

  const detailId = openTrip?.id
  useEffect(() => {
    if (detailId) {
      window.scrollTo({top:0, behavior:'instant'})
      back.current?.focus({preventScroll:true})
    } else if (lastOpened.current) {
      const { id, scrollY } = lastOpened.current
      window.scrollTo({top:scrollY, behavior:'instant'})
      document.getElementById('view-trip-' + id)?.focus({preventScroll:true})
      lastOpened.current = null
    }
  }, [detailId])

  async function openTripView(trip) {
    setActionError(false)
    try { await hydrateCustomPlaces(trip.days) } catch { setActionError(true); return }
    setShowMap(false)
    setLiveStatus('idle')
    setExcelStatus('idle')
    lastOpened.current = {id:trip.id, scrollY:window.scrollY}
    setOpenTrip(trip)
  }

  async function handleDelete(id) {
    if (!window.confirm(c.confirmDelete)) return
    if (busyId) return
    setBusyId(id); setActionError(false)
    try { await deleteItinerary(id); setTrips((prev) => prev.filter((t) => t.id !== id)); toast.success({ vi: 'Đã xoá lịch trình.', en: 'Trip deleted.' }) }
    catch { setActionError(true) } finally { setBusyId(null) }
  }

  function updatePublic(id, isPublic) {
    setTrips((prev) => prev.map((t) => t.id===id ? { ...t, is_public:isPublic } : t))
    setOpenTrip((prev) => prev?.id===id ? { ...prev, is_public:isPublic } : prev)
  }

  async function stopSharing(trip) {
    if (!window.confirm(c.confirmStopShare) || busyId) return
    setBusyId(trip.id); setActionError(false)
    try { await setItineraryPublic(trip.id,false); updatePublic(trip.id,false); setShareStatusById((s) => ({ ...s,[trip.id]:'idle' })) }
    catch { setActionError(true) } finally { setBusyId(null) }
  }

  async function handleShare(trip) {
    setShareStatusById((prev) => ({ ...prev, [trip.id]: 'sharing' }))
    try {
      if (!trip.is_public) await setItineraryPublic(trip.id, true)
      updatePublic(trip.id,true)
      const url = `${window.location.origin}/trip/${trip.id}`
      const result = await shareOrCopyLink(url, { title: c.shareTitle(tripCity(trip).name[lang]), text: c.shareText })
      const nextStatus = result === 'shared' ? 'shared' : result === 'copied' ? 'copied' : result === 'cancelled' ? 'idle' : 'error'
      setShareStatusById((prev) => ({ ...prev, [trip.id]: nextStatus }))
    } catch {
      setShareStatusById((prev) => ({ ...prev, [trip.id]: 'error' }))
    }
  }

  async function handleExportExcel(trip) {
    setExcelStatus('exporting')
    try {
      const { exportItineraryToExcel } = await import('../lib/exportItinerary.js')
      exportItineraryToExcel({
        city: tripCity(trip),
        services: trip.id===openTrip?.id ? services : trip.services ?? [],
        days: trip.days,
        hotels: trip.hotels ?? [],
        tours: trip.tours ?? [],
        startDate: trip.start_date,
        people: trip.people,
        budget: trip.budget,
        transport: trip.transport,
        lang,
      })
      setExcelStatus('idle')
    } catch {
      setExcelStatus('error')
    }
  }

  function handleExportPdf() {
    window.print()
  }

  async function handleStartLiveTrip(trip) {
    setLiveStatus('starting')
    try {
      const room = await createLiveTrip(trip.id)
      navigate(`/live/${trip.id}?room=${encodeURIComponent(room.token)}`)
    } catch {
      setLiveStatus('error')
    }
  }

  return (
    <div className={personalPage}>
          {openTrip && (
            <button
              ref={back}
              onClick={() => { setOpenTrip(null); setShowMap(false) }}
              className="no-print inline-flex items-center gap-2 min-h-11 rounded-xl font-semibold text-sm text-ink-muted hover:text-chili transition-colors mb-1"
            >
              <ArrowLeft size={15} /> {c.back}
            </button>
          )}
      <PersonalHeader icon={MapTrifold} title={openTrip ? tripCity(openTrip).name[lang] : c.eyebrow}>
        {user && !openTrip && trips.length > 0 && <Link to="/plan" className={personalAction + ' min-[23rem]:hidden sm:inline-flex md:hidden'}>
          <Sparkle weight="fill" size={17} />{c.emptyCta}
        </Link>}
      </PersonalHeader>

      {!user && (
        <EmptyState
          icon={UserCircle}
          title={c.loginTitle}
          body={c.loginHint}
          action={hasAuth && (
            <button
              onClick={() => setAuthOpen(true)}
              className="inline-flex items-center gap-2 min-h-11 font-semibold text-md px-6 py-[13px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow"
            >
              <UserCircle size={16} /> {c.loginCta}
            </button>
          )}
        />
      )}

      {user && status === 'loading' && <Spinner label={c.loading} />}
      {user && status === 'error' && <div role="alert" className="rounded-xl border border-line p-5"><p>{c.loadError}</p><button className="mt-3 text-chili underline" onClick={() => setRevision((n) => n + 1)}>{c.retry}</button></div>}
      {actionError && <p role="alert" className="mb-4 text-chili">{c.actionError}</p>}

      {user && status === 'ready' && !openTrip && (
        <>
          {trips.length === 0 ? (
            <EmptyState
              icon={Compass}
              title={c.emptyTitle}
              body={c.empty}
              action={(
                <Link
                  to="/plan"
                  className="inline-flex items-center gap-2 min-h-11 font-semibold text-md px-6 py-[13px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow"
                >
                  <MapTrifold size={16} /> {c.emptyCta}
                </Link>
              )}
            />
          ) : (
            <>
              <CollectionFilters query={query} onQuery={setQuery} label={t('Tìm theo điểm đến','Search destinations')}
                count={results.length} total={trips.length} unit={t('lịch trình', trips.length === 1 ? 'trip' : 'trips')}
                active={Boolean(query || visibility !== 'all')} reset={() => { setQuery(''); setVisibility('all') }}>
                <div className="flex w-full flex-wrap gap-1 sm:w-auto">
                  {[['all',t('Tất cả','All')],['private',c.private],['public',t('Đã chia sẻ','Shared')]].map(([key,label]) =>
                    <button key={key} type="button" aria-pressed={visibility === key} onClick={() => setVisibility(key)}
                      className="min-h-11 flex-1 whitespace-nowrap rounded-xl px-2 text-sm font-semibold hover:bg-paper aria-pressed:bg-herb aria-pressed:text-herb-ink sm:px-4">{label}</button>)}
                </div>
              </CollectionFilters>
              {!results.length && <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center">
                <p>{t('Không tìm thấy lịch trình phù hợp.', 'No matching trips.')}</p>
              </div>}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {results.map((trip) => {
                const city = tripCity(trip)
                const date = trip.start_date ? trip.start_date + 'T12:00:00+07:00' : trip.created_at
                return (
                  <article key={trip.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex min-w-0 items-center gap-2.5 text-xl font-bold [overflow-wrap:anywhere]">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-herb/10 text-herb"><MapTrifold weight="duotone" size={24} /></span>
                        {city.name[lang]}
                      </h2>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${trip.is_public ? 'bg-herb/10 text-herb' : 'bg-paper text-ink-muted'}`}>
                        {trip.is_public ? <LinkSimple size={15} /> : <LockSimple size={15} />}{trip.is_public ? c.public : c.private}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-paper/60 px-3 py-2.5 text-sm">
                      {date && <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <CalendarBlank size={18} className="text-chili" />
                        {trip.start_date ? t('Khởi hành','Departure') : t('Ngày lưu','Saved on')}
                        <time className="tabular-nums" dateTime={date}>{new Date(date).toLocaleDateString(t('vi-VN','en-GB'), {timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'})}</time>
                      </div>}
                      <div className="flex flex-wrap items-center gap-2">
                        <Users size={18} className="text-herb" />{c.peopleN(trip.people)}
                        <span className="border-l border-line-strong pl-2">{c.duration(trip.duration)}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm text-ink-muted"><Wallet size={18} />{t('Ngân sách','Budget')}</span>
                      <span className="text-sm text-ink-muted"><strong className="text-lg tabular-nums text-ink">{formatVnd(trip.budget)}</strong>{c.budgetPerPerson}</span>
                    </div>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-2">
                      <button
                        id={'view-trip-' + trip.id}
                        onClick={() => openTripView(trip)}
                        className="inline-flex items-center gap-1.5 min-h-11 font-semibold text-sm px-4 py-2 rounded-full bg-chili text-chili-ink"
                      >
                        <MapTrifold size={14} /> {c.view}
                      </button>
                      <button
                        onClick={() => handleShare(trip)}
                        disabled={shareStatusById[trip.id] === 'sharing' || Boolean(busyId)}
                        className="inline-flex items-center gap-1.5 min-h-11 font-semibold text-sm px-3 py-2 rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors disabled:opacity-70"
                      >
                        {shareStatusById[trip.id] === 'copied' || shareStatusById[trip.id] === 'shared' ? <Check size={14} /> : <ShareNetwork size={14} />}
                        {shareStatusById[trip.id] === 'copied' ? c.shareCopied : shareStatusById[trip.id] === 'shared' ? c.shareShared : c.share}
                      </button>
                      <button
                        onClick={() => handleDelete(trip.id)}
                        disabled={Boolean(busyId) || shareStatusById[trip.id] === 'sharing'}
                        title={c.delete} aria-label={c.delete}
                        className="inline-flex items-center justify-center ml-auto size-11 rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors"
                      >
                        <Trash size={17} />
                      </button>
                      {trip.is_public && <button className="min-h-11 rounded-full px-2 text-sm text-ink-muted underline disabled:opacity-50" disabled={Boolean(busyId) || shareStatusById[trip.id] === 'sharing'} onClick={() => stopSharing(trip)}>{c.stopShare}</button>}
                      {shareStatusById[trip.id] === 'error' && <p role="alert" className="w-full text-sm text-chili">{c.shareError}</p>}
                    </div>
                  </article>
                )
              })}
              </div>
            </>
          )}
        </>
      )}

      {openTrip && (
        <div>

          <div className={tripToolbar}>
            <button
              aria-label={liveStatus === 'starting' ? c.startingLive : c.startLive}
              onClick={() => handleStartLiveTrip(openTrip)}
              disabled={liveStatus === 'starting'}
              className={tripActions.live}
            >
              <PlayCircle size={18} weight="fill" /> {liveStatus === 'starting' ? c.startingLive : <><span className="sm:hidden">{t('Đi cùng nhau','Go together')}</span><span className="hidden sm:inline">{c.startLive}</span></>}
            </button>
            <button
              aria-label={showMap ? c.hideMap : c.showMap}
              aria-expanded={showMap}
              onClick={() => setShowMap((value) => !value)}
              className={tripActions.map}
            >
              <MapTrifold size={17} /> {showMap ? c.hideMap : <><span className="sm:hidden">{t('Bản đồ','Map')}</span><span className="hidden sm:inline">{c.showMap}</span></>}
            </button>
            <button
              aria-label={excelStatus === 'exporting' ? c.exportingExcel : c.exportExcel}
              onClick={() => handleExportExcel(openTrip)}
              disabled={excelStatus === 'exporting'}
              className={tripActions.compact}
            >
              <FileXls size={17} /> {excelStatus === 'exporting' ? c.exportingExcel : <><span className="sm:hidden">Excel</span><span className="hidden sm:inline">{c.exportExcel}</span></>}
            </button>
            <button
              aria-label={c.exportPdf}
              onClick={handleExportPdf}
              className={tripActions.compact}
            >
              <FilePdf size={17} /><span className="sm:hidden">PDF</span><span className="hidden sm:inline">{c.exportPdf}</span>
            </button>
            <button
              onClick={() => handleShare(openTrip)}
              disabled={shareStatusById[openTrip.id] === 'sharing' || Boolean(busyId)}
              className={tripActions.compact}
            >
              {shareStatusById[openTrip.id] === 'copied' || shareStatusById[openTrip.id] === 'shared' ? <Check size={17} /> : <ShareNetwork size={17} />}
              {shareStatusById[openTrip.id] === 'copied' ? c.shareCopied : shareStatusById[openTrip.id] === 'shared' ? c.shareShared : c.share}
            </button>
            {openTrip.is_public && <button className="col-span-full rounded-full border border-line-strong px-6 py-3 text-sm disabled:opacity-50" disabled={Boolean(busyId) || shareStatusById[openTrip.id] === 'sharing'} onClick={() => stopSharing(openTrip)}>{c.stopShare}</button>}
          </div>
          {liveStatus === 'error' && <p className="no-print mt-3 text-center text-sm text-chili">{c.startLiveError}</p>}
          {excelStatus === 'error' && <p className="no-print mt-3 text-center text-sm text-chili">{c.exportExcelError}</p>}
          {shareStatusById[openTrip.id] === 'error' && <p className="no-print mt-3 text-center text-sm text-chili">{c.shareError}</p>}
          {showMap && (
            <div className="no-print mb-5">
              <Suspense fallback={<Spinner label={c.loadingMap} />}>
                <ItineraryMapPanel days={openTrip.days} hotels={openTrip.hotels ?? []} transport={openTrip.transport} lang={lang} />
              </Suspense>
            </div>
          )}
          <ItineraryTicket
            savedView
            city={tripCity(openTrip)}
            services={orders?.length ? [] : undefined}
            days={openTrip.days}
            tours={openTrip.tours ?? []}
            people={openTrip.people}
            budget={openTrip.budget}
            transport={openTrip.transport}
            preferredTags={openTrip.prefs ?? []}
            startDate={openTrip.start_date}
            animate="mount"
          />
          {orderError&&<p role="alert" className="mb-4 text-sm">{lang==='vi'?'Chưa cập nhật được đơn chuyến đi.':'Could not refresh trip orders.'} <button className="underline" onClick={reloadOrders}>{c.retry}</button></p>}
          {orders?.map(order => <SavedOrderCard key={order.id} order={order} lang={lang} />)}
          {openTrip.start_date && (
            <div className="no-print mt-6">
              <Suspense fallback={<Spinner label={lang === 'vi' ? 'Đang tải dự báo…' : 'Loading forecast…'} />}>
                <TripWeatherAdvice
                  cityId={openTrip.city_id}
                  location={openTripWeatherLocation}
                  startDate={openTrip.start_date}
                  duration={openTrip.duration}
                  lang={lang}
                />
              </Suspense>
            </div>
          )}
          <div className="no-print mt-5">{orders && !orderError && openTrip.start_date && !services.some(item => item.kind === 'flight' || item.kind === 'bus') && (
            <GettingThere
              originId={originChoice}
              onOriginChange={setOriginChoice}
              cityId={openTrip.city_id}
              cityName={tripCity(openTrip)?.name?.[lang] ?? openTrip.custom_city_name}
              location={openTripWeatherLocation}
              startDate={openTrip.start_date}
              duration={openTrip.duration}
              people={openTrip.people}
              lang={lang}
            />
          )}</div>
        </div>
      )}

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  )
}
