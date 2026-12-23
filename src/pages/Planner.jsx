import CityThumbnail from '../components/ui/CityThumbnail.jsx'
import JourneyTrail from '../motion/JourneyTrail.jsx'
import { tripToolbar, tripActions } from '../components/ticket/tripToolbar.js'
import './PlannerServices.css'
import { ServiceIcon } from '../components/booking/BookingList.jsx'
import { personalPage, PersonalHeader, personalField } from '../components/account/PersonalPage.jsx'
import { searchKey } from '../lib/searchKey.js'
import { hotelIdOf, itineraryServices } from '../lib/tripCart.js'
import SelectedServices from '../components/planner/SelectedServices.jsx'
import { useSessionDraftState } from '../hooks/useSessionDraftState.js'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../components/ui/Toast.jsx'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  MagnifyingGlass, ArrowLeft, ArrowRight, Minus, Plus, Motorcycle, Car, PersonSimpleWalk, Taxi, ArrowCounterClockwise, MapTrifold, MagicWand, Warning,
  FileXls, FilePdf, CaretDown, Sparkle, BookmarkSimple, ShareNetwork, Check, Bed, CalendarBlank, Path, Clock, ArrowsOut, ArrowsIn, PlayCircle,
} from '@phosphor-icons/react'
import CityPattern from '../components/CityPattern.jsx'
import CategoryIcon from '../components/ui/CategoryIcon.jsx'
import Chip from '../components/ui/Chip.jsx'
import { stayForTrip, todayVn, addDaysIso } from '../lib/bookingStay.js'
import { focusBookingStep } from '../lib/bookingFocus.js'
import {useTripCart} from '../components/checkout/tripCartStore.js'
import { ORIGINS, readTripOrigin } from '../lib/gettingThere.js'
import AuthModal from '../components/auth/AuthModal.jsx'
import { CITIES, TAGS, TRANSPORT, CATEGORY_LABEL, getCity, registerCustomPlaces } from '../data/destinations.js'
import { searchCityPlaces } from '../lib/citySearch.js'
import { groupHotelsByBudgetTier, nightlyRoomBudget } from '../lib/hotelSearch.js'
import { withStopIds } from '../lib/itineraryEdit.js'
import { withTourQuotes } from '../lib/tourTrip.js'
import { budgetAfterTours, clearTourHours, destinationNames, toursForTrip } from '../lib/tours.js'
import { TRIP_PARTNER_RADIUS_KM, partnerHotelsNear } from '../lib/partnerHotels.js'
import { parseTripRequestText, resolveDestinationQuery } from '../lib/tripRequest.js'
import { cacheCustomPlaces } from '../lib/customPlacesCache.js'
import { saveItinerary, setItineraryPublic } from '../lib/itineraries.js'
import { shareOrCopyLink } from '../lib/shareLink.js'
import { createLiveTrip } from '../lib/liveTrips.js'
import { destinationWeatherLocation } from '../lib/tripWeather.js'
import { fetchRouteDetails, haversineKm, loadMapStyle } from '../lib/trackAsia.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLoginPrompt } from '../auth/LoginPromptContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'

// Loaded on demand: the map library only when the map is opened, the
// spreadsheet library only when exporting — both are larger than the page.
const ItineraryTicket = lazy(() => import('../components/ticket/ItineraryTicket.jsx'))
const HotelCard = lazy(() => import('../components/booking/HotelCard.jsx'))
const TourPicker = lazy(() => import('../components/planner/TourPicker.jsx'))
const TripWeatherAdvice = lazy(() => import('../components/planner/TripWeatherAdvice.jsx'))
const GettingThere = lazy(() => import('../components/planner/GettingThere.jsx'))
const LiveTripMap = lazy(() => import('../components/map/LiveTripMap.jsx'))

const TRANSPORT_ICON = { bike: Motorcycle, car: Car, walk: PersonSimpleWalk, taxi: Taxi }
const PREFERENCE_TAGS = ['seafood', 'vegetarian', 'coffee', 'oldtown', 'nightlife', 'nature']

const C = {
  vi: {
    eyebrow: 'Lịch trình',
    title: 'Tạo lịch trình',
    steps: ['Điểm đến', 'Ngày & ngân sách', 'Chọn tour', 'Chọn khách sạn', 'Sở thích & đi lại', 'Xem lịch trình'],
    stepCity: 'Bạn muốn đi đâu?',
    stepTime: 'Thời gian và ngân sách',
    startDate: 'Ngày khởi hành',
    quickFrom: (name) => (name ? `từ ${name}` : null),
    origin: 'Bạn đi từ đâu?', originNone: 'Không cần, tôi đã ở gần đó', originHint: 'Dùng để tìm vé xe và vé máy bay.',
    duration: 'Thời gian',
    durationMinus: 'Giảm số ngày', durationPlus: 'Tăng số ngày',
    budget: 'Ngân sách / người / chuyến',
    people: 'Số người',
    stepHotel: 'Bạn muốn ở khách sạn nào?',
    hotelHint: "Chọn phòng theo ngân sách hoặc bỏ qua. Khách sạn mô phỏng có nhãn riêng.",
    hotelSearching: 'Đang tìm khách sạn phù hợp…',
    hotelNoKey: 'Tạm thời chưa tìm được nơi ở — bạn có thể bỏ qua bước này và tiếp tục lên lịch.',
    hotelEmpty: 'Chưa có cơ sở đối tác FoodTrip mở bán phòng tại điểm đến này. Bạn có thể bỏ qua bước chọn chỗ ở.',
    hotelError: 'Có lỗi khi tìm khách sạn, thử lại sau hoặc bỏ qua bước này.',
    tierMatch: 'Đúng tầm giá của bạn', tierValue: 'Tiết kiệm hơn', tierPremium: 'Trên ngân sách', tierUnknown: 'Chưa có giá',
    roomBudget: (amount, people, nights) => `Ngân sách gợi ý ${amount}/đêm · ${people} khách · ${nights} đêm`,
    hotelReviews: (n) => `${n} đánh giá`,
    selectHotel: 'Chọn khách sạn này', hotelSelectedChip: 'Đã chọn',
    skipHotel: 'Bỏ qua, chọn sau', nextWithHotel: 'Tiếp tục',
    stepTour: 'Bạn muốn đi tự túc hay có tour dẫn đường?',
    tourHint: 'Tour đã chọn sẽ chiếm khung giờ tương ứng và trừ vào ngân sách.',
    roomBudgetAfterTour: (amount) => `Đã trừ ${amount}/người cho tour.`,
    bookableCount: (n) => n ? `${n} cơ sở lưu trú đối tác` : 'Chưa có khách sạn đối tác đang mở đặt phòng tại điểm đến này.',
    stepPref: 'Bạn thích điều gì?',
    prefHint: 'Chọn một hoặc nhiều sở thích.',
    transport: 'Đi lại tại điểm đến',
    arrivalTickets: 'Vé xe & vé máy bay đến điểm du lịch',
    arrivalHint: 'Đã điền điểm đi, ngày đi và số khách theo lịch trình.',
    back: 'Quay lại', next: 'Tiếp tục', generate: 'Tạo lịch trình',
    resultTitle: (city) => `Lịch trình ${city} đã sẵn sàng!`,
    restart: 'Tạo lịch trình khác',
    people1: 'người', peopleN: 'người',
    generating: 'Đang xếp hạng địa điểm và so sánh các tuyến đường phù hợp…',
    showMap: 'Xem bản đồ trực tiếp', hideMap: 'Ẩn bản đồ',
    orOther: 'Hoặc nhập điểm đến khác',
    otherPlaceholder: 'vd: Phan Thiết, Quy Nhơn, Phú Quốc…',
    searchDest: 'Tìm kiếm',
    searchingDest: (name) => `Đang tìm địa điểm nổi bật tại ${name}…`,
    noKeyDest: `Tìm điểm đến khác hiện chưa khả dụng — bạn có thể chọn trong ${CITIES.length} thành phố có sẵn ở trên.`,
    emptyDest: (name) => `Không tìm thấy đủ dữ liệu cho "${name}" — thử tên khác hoặc chọn 1 thành phố có sẵn ở trên.`,
    errorDest: 'Có lỗi khi tìm kiếm, thử lại sau nhé.',
    resultsHint: 'Bỏ chọn các điểm bạn muốn loại khỏi lịch trình.',
    selectedCount: (n) => `Đã chọn ${n} địa điểm`,
    exportExcel: 'Xuất Excel', exportPdf: 'Xuất PDF',
    saveTrip: 'Lưu lịch trình', saveTripSaved: 'Đã lưu', saveTripError: 'Lưu thất bại, thử lại nhé.',
    saveTripLoginHint: 'Đăng nhập để lưu lịch trình.',
    shareTrip: 'Chia sẻ cho bạn bè', shareTripCopied: 'Đã sao chép liên kết!', shareTripShared: 'Đã chia sẻ!', shareTripError: 'Chia sẻ thất bại, thử lại nhé.',
    shareTripTitle: (dest) => `Lịch trình ${dest} trên FoodTrip`,
    shareTripText: 'Xem lịch trình mình vừa tạo trên FoodTrip nè!',
    startLiveTrip: 'Bắt đầu hành trình chung', startLiveTripStarting: 'Đang mở phòng…', startLiveTripError: 'Không thể mở phòng hành trình, thử lại nhé.',
    quickTitle: 'Mô tả chuyến đi để điền nhanh',
    quickPlaceholder: 'Hội An 3 ngày, 2 triệu/người',
    quickSubmit: 'Điền tự động',
    quickParsing: 'Đang đọc yêu cầu của bạn…',
    quickUnderstood: 'AI đã hiểu:', quickPerPerson: '/người', quickPeople: (n) => `${n} người`, quickMissing: 'Chưa nói rõ, đang để mặc định:', quickMissingNames: { duration: 'số ngày', people: 'số người', budget: 'ngân sách' },
    quickNoKey: 'Chưa đọc được mô tả chuyến đi — bạn chọn thông tin bên dưới nhé.',
    quickErrorText: 'Không đọc được yêu cầu, thử diễn đạt khác xem sao.',
    quickApplied: 'Đã điền tự động theo mô tả của bạn — kiểm tra lại bên dưới nhé!',
    quickAppliedLocal: 'Đã điền theo mô tả của bạn — kiểm tra lại bên dưới nhé!',
  },
  en: {
    eyebrow: 'Itinerary',
    title: 'Plan a trip',
    steps: ['Destination', 'Time & budget', 'Own way or tour', 'Choose a hotel', 'Preferences & transport', 'Your itinerary'],
    stepCity: 'Where do you want to go?',
    stepTime: 'Dates and budget',
    startDate: 'Departure date',
    quickFrom: (name) => (name ? `from ${name}` : null),
    origin: 'Where are you travelling from?', originNone: 'Not needed, I am already nearby', originHint: 'Used to find buses and flights.',
    duration: 'Duration',
    durationMinus: 'Decrease days', durationPlus: 'Increase days',
    budget: 'Budget / person / trip',
    people: 'Group size',
    stepHotel: 'Which hotel would you like to stay at?',
    hotelHint: "Choose a room within budget or skip this step. Simulated stays are marked.",
    hotelSearching: 'Finding hotels that fit…',
    hotelNoKey: "Hotel search is currently unavailable — you can skip this step and continue planning.",
    hotelEmpty: 'No FoodTrip partner properties are currently selling rooms here. You can skip this step.',
    hotelError: 'Something went wrong searching for hotels — try again or skip this step.',
    tierMatch: 'Right in your budget', tierValue: 'Better value', tierPremium: 'Over budget', tierUnknown: 'No price yet',
    roomBudget: (amount, people, nights) => `Suggested limit ${amount}/night · ${people} guests · ${nights} night(s)`,
    hotelReviews: (n) => `${n} reviews`,
    selectHotel: 'Select this hotel', hotelSelectedChip: 'Selected',
    skipHotel: 'Skip, choose later', nextWithHotel: 'Continue',
    stepTour: 'On your own, or with a guided tour?',
    tourHint: 'Selected tours take up time in your itinerary and count towards your budget.',
    roomBudgetAfterTour: (amount) => `Tour cost of ${amount}/person already taken out of the budget.`,
    bookableCount: (n) => n ? `${n} partner properties` : 'No FoodTrip partner properties are accepting bookings here yet.',
    stepPref: 'What do you enjoy?',
    prefHint: 'Select one or more interests.',
    transport: 'Getting around your destination',
    arrivalTickets: 'Bus tickets & flights to your destination',
    arrivalHint: 'Your departure, dates and group size come from your itinerary.',
    back: 'Back', next: 'Continue', generate: 'Generate itinerary',
    resultTitle: (city) => `Your ${city} itinerary is ready!`,
    restart: 'Plan another trip',
    people1: 'person', peopleN: 'people',
    generating: 'Ranking places and comparing suitable road routes…',
    showMap: 'Show live map', hideMap: 'Hide map',
    orOther: 'Or enter another destination',
    otherPlaceholder: 'e.g. Phan Thiet, Quy Nhon, Phu Quoc…',
    searchDest: 'Search',
    searchingDest: (name) => `Finding notable spots in ${name}…`,
    noKeyDest: `Other destination searches are currently unavailable — choose from the ${CITIES.length} cities above.`,
    emptyDest: (name) => `Couldn't find enough data for "${name}" — try another name or pick a city above.`,
    errorDest: 'Something went wrong searching — please try again.',
    resultsHint: 'Pick which places to include in the itinerary (all selected by default):',
    selectedCount: (n) => `${n} places selected`,
    exportExcel: 'Export Excel', exportPdf: 'Export PDF',
    saveTrip: 'Save itinerary', saveTripSaved: 'Saved', saveTripError: 'Save failed — please try again.',
    saveTripLoginHint: 'Log in (top right) to save this itinerary for later.',
    shareTrip: 'Share with friends', shareTripCopied: 'Link copied!', shareTripShared: 'Shared!', shareTripError: 'Share failed — please try again.',
    shareTripTitle: (dest) => `${dest} itinerary on FoodTrip`,
    shareTripText: 'Check out this trip I planned on FoodTrip!',
    startLiveTrip: 'Start live journey', startLiveTripStarting: 'Opening room…', startLiveTripError: 'Could not open the live journey room — please try again.',
    quickTitle: 'Describe your trip to autofill',
    quickPlaceholder: 'Hoi An, 3 days, 2M VND each',
    quickSubmit: 'Auto-fill',
    quickParsing: 'Reading your request…',
    quickUnderstood: 'Understood:', quickPerPerson: '/person', quickPeople: (n) => `${n} ${n === 1 ? 'person' : 'people'}`, quickMissing: 'Not stated, left at the default:', quickMissingNames: { duration: 'days', people: 'people', budget: 'budget' },
    quickNoKey: 'Could not read your trip description — please choose the details below.',
    quickErrorText: "Couldn't parse that request — try rephrasing it.",
    quickApplied: 'Auto-filled from your description — double-check below!',
    quickAppliedLocal: 'Filled in from your description — double-check below!',
  },
}

function QuickNotice({ notice, c }) {
  return (
    <div className="mt-2.5 text-sm" role="status">
      <p className="text-herb font-medium">{notice.text}</p>
      {notice.items.length > 0 && (
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-ink-muted">{c.quickUnderstood}</span>
          {notice.items.map((item) => <span key={item} className="rounded-full border border-line-strong px-2.5 py-0.5 text-ink">{item}</span>)}
        </p>
      )}
      {notice.missing.length > 0 && <p className="mt-1.5 text-ink-muted">{c.quickMissing} {notice.missing.join(', ')}.</p>}
    </div>
  )
}

function formatVnd(n) {
  return n.toLocaleString('vi-VN') + 'đ'
}

function durationLabel(n, lang) {
  if (n === 1) return lang === 'vi' ? '1 ngày' : '1 day'
  return lang === 'vi' ? `${n} ngày ${n - 1} đêm` : `${n} days, ${n - 1} nights`
}

function dateInputValue(offsetDays = 0) {
  return addDaysIso(todayVn(), offsetDays)
}

export default function Planner() {
  const tripCart=useTripCart()
  const toast = useToast()
  const navigate = useNavigate()
  const { lang } = useLanguage()
  const c = C[lang]
  const { user, loading: authLoading } = useAuth()
  const openLogin = useLoginPrompt()
  const [step, setStep] = useSessionDraftState('planner:step', 0, value => Number.isInteger(value) && value >= 0 && value <= 5)
  const [cityQuery, setCityQuery] = useState('')
  const cityTerm = searchKey(cityQuery)
  const visibleCities = cityTerm ? CITIES.filter(ci => Object.values(ci.name).some(name => searchKey(name).includes(cityTerm))) : CITIES
  const [cityId, setCityId] = useSessionDraftState('planner:cityId', 'hoian')
  const [destMode, setDestMode] = useSessionDraftState('planner:destMode', 'curated') // 'curated' | 'custom'
  const [duration, setDuration] = useSessionDraftState('planner:duration', 2)
  const [startDate, setStartDate] = useSessionDraftState('planner:startDate', () => dateInputValue(1))
  const [budget, setBudget] = useSessionDraftState('planner:budget', 1500000)
  const [people, setPeople] = useSessionDraftState('planner:people', 2)
  // What the party can spend on one night's room; hotels are searched and
  // grouped against this, not against the daily budget of one person.
  const [prefs, setPrefs] = useSessionDraftState('planner:prefs', ['seafood', 'coffee'])
  const [transport, setTransport] = useSessionDraftState('planner:transport', 'bike')
  const [originId, setOriginId] = useSessionDraftState('planner:originId', '')
  const [days, setDays] = useSessionDraftState('planner:days', null)
  const [hotels, setHotels] = useSessionDraftState('planner:hotels', [])
  const [hotelStatus, setHotelStatus] = useSessionDraftState('planner:hotelStatus', 'idle', value => ['idle', 'ready', 'no-key', 'empty', 'error'].includes(value))
  const selectedStay = tripCart.items.find(item => item.kind === 'hotel')
  const selectedHotelId = hotelIdOf(selectedStay)
  const [editingStayId, setEditingStayId] = useState(null)
  const editingHotel = Boolean(selectedStay && editingStayId === selectedStay.id)
  const services = itineraryServices(tripCart.items)
  const [tripStyle, setTripStyle] = useSessionDraftState('planner:tripStyle', 'self') // 'self' | 'tour'
  const { selectedTours, itineraryTours, setItineraryTours } = tripCart
  const setSelectedTours = useCallback((tours, change) => {
    try {
      tripCart.updateTours(tours, people, change)
      return true
    } catch (error) {
      toast.error({ vi: error.message, en: 'Could not update the selected tours.' })
      return false
    }
  }, [tripCart, people, toast])
  const [authOpen, setAuthOpen] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [itineraryCandidates, setItineraryCandidates] = useSessionDraftState('planner:itineraryCandidates', [])
  const [catalogResult, setCatalogResult] = useSessionDraftState('planner:catalogResult', null)
  const [showMap, setShowMap] = useSessionDraftState('planner:showMap', false)
  const [activeMapDay, setActiveMapDay] = useSessionDraftState('planner:activeMapDay', 0)

  const [customCityName, setCustomCityName] = useSessionDraftState('planner:customCityName', '')
  const [citySearchStatus, setCitySearchStatus] = useSessionDraftState('planner:citySearchStatus', 'idle', value => ['idle', 'results', 'no-key', 'empty', 'error'].includes(value))
  const [cityCandidates, setCityCandidates] = useSessionDraftState('planner:cityCandidates', [])
  const [selectedCandidateIds, setSelectedCandidateIds] = useSessionDraftState('planner:selectedCandidateIds', new Set())
  const [confirmedCustomPlaces, setConfirmedCustomPlaces] = useSessionDraftState('planner:confirmedCustomPlaces', null)
  const [customCity, setCustomCity] = useSessionDraftState('planner:customCity', null)

  const [quickText, setQuickText] = useSessionDraftState('planner:quickText', '')
  const [quickOpen, setQuickOpen] = useState(Boolean(quickText))
  const [quickStatus, setQuickStatus] = useState('idle') // idle | parsing | no-key | error
  const [quickNotice, setQuickNotice] = useSessionDraftState('planner:quickNotice', null)

  const [saveTripStatus, setSaveTripStatus] = useSessionDraftState('planner:saveTripStatus', 'idle', value => ['idle', 'saved', 'error'].includes(value)) // idle | saving | saved | error
  const [savedTripId, setSavedTripId] = useSessionDraftState('planner:savedTripId', null)
  const [paymentReturn] = useSessionDraftState('planner:paymentReturn', null)
  const serviceSignature = JSON.stringify(services)
  const [savedServices, setSavedServices] = useSessionDraftState('planner:savedServices', '')
  useEffect(() => {
    if (saveTripStatus === 'saved' && savedServices !== serviceSignature) setSaveTripStatus('idle')
  }, [saveTripStatus, savedServices, serviceSignature, setSaveTripStatus])
  const [shareStatus, setShareStatus] = useState('idle') // idle | sharing | copied | shared | error
  const [liveTripStatus, setLiveTripStatus] = useState('idle') // idle | starting | error
  const [tripBusy, setTripBusy] = useState(false)
  const [editingStop, setEditingStop] = useState(false)
  const tripLock = useRef(false), generateLock = useRef(false)
  const cityRequest = useRef(0), hotelRequest = useRef(0), quickRequest = useRef(0)
  const validStartDate = !!stayForTrip({startDate,duration,people}) && startDate >= todayVn()
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      document.getElementById('planner-step-content')?.focus({preventScroll:true})
      window.scrollTo({top:0, behavior:'instant'})
    })
    return () => cancelAnimationFrame(frame)
  }, [step])
  useEffect(() => () => { cityRequest.current++; hotelRequest.current++; quickRequest.current++ }, [user?.id])

  /**
   * Back to the first step for a new itinerary. What the traveller entered —
   * destination, dates, budget, party, tastes — is kept so a second plan is a
   * tweak rather than a retype; everything produced for the previous plan is
   * cleared, including its saved/shared status, which otherwise carried over
   * and showed "Đã lưu" on a plan that had never been saved.
   */
  function startOver() {
    if (tripLock.current || editingStop) return
    cityRequest.current++; hotelRequest.current++; quickRequest.current++
    setStep(0)
    setDays(null)
    setHotels([])
    setHotelStatus('idle')
    setTripStyle('self')
    setSelectedTours([])
    setItineraryTours([])
    setShowMap(false)
    setActiveMapDay(0)
    setSaveTripStatus('idle')
    setSavedTripId(null)
    setShareStatus('idle')
    setLiveTripStatus('idle')
    setQuickNotice(null)
    setQuickStatus('idle')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // External navigation intents are consumed once; Back/reload resumes edits.
  const location = useLocation()
  const [handledStartOver, setHandledStartOver] = useSessionDraftState('planner:handledStartOver', null)
  const [handledTour, setHandledTour] = useSessionDraftState('planner:handledTour', null)
  const startOverToken = location.state?.startOver
  useEffect(() => {
    if (!authLoading && startOverToken && handledStartOver !== startOverToken) { setHandledStartOver(startOverToken); startOver() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startOverToken, authLoading])

  // Arriving from a tour's own page (/tour/:id): the destination, the dates and
  // the tour are already chosen, so the planner opens on "dates & budget" for
  // the traveller to check them and carries on from there.
  // Arriving from the assistant's chat with a trip request: the request is
  // written into "Điền tự động" and read straight away.
  const assistantRequest = location.state?.assistantRequest
  // Each request is read once, even when an effect runs twice (React's development mode).
  const [readAssistantRequest, setReadAssistantRequest] = useSessionDraftState('planner:handledAssistant', null)
  useEffect(() => {
    if (authLoading || !assistantRequest?.text || readAssistantRequest === assistantRequest.at) return
    setReadAssistantRequest(assistantRequest.at)
    startOver()
    setQuickText(assistantRequest.text)
    runQuickFill(assistantRequest.text)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assistantRequest, authLoading])

  useEffect(() => {
    if (!authLoading && location.hash.startsWith('#tour-card-') && tripCart.editing) {
      setTripStyle('tour')
      setStep(2)
    }
  }, [authLoading, location.hash, tripCart.editing, setStep, setTripStyle])

  const planTour = location.state?.planTour
  useEffect(() => {
    if (authLoading || !planTour || handledTour === location.key) return
    setHandledTour(location.key)
    setDestMode('curated')
    setCityId(planTour.cityId)
    setStartDate(planTour.startDate)
    setDuration(Math.min(14, Math.max(1, planTour.duration)))
    setTripStyle('tour')
    setSelectedTours([planTour.tour])
    setDays(null)
    setStep(1)
  }, [planTour, authLoading, handledTour, location.key, setHandledTour, setDestMode, setCityId, setStartDate, setDuration, setTripStyle, setSelectedTours, setDays, setStep])

  useEffect(() => {
    if (confirmedCustomPlaces) registerCustomPlaces(confirmedCustomPlaces)
  }, [confirmedCustomPlaces])
  useEffect(() => {
    if (step === 5 && !days && !generating) setStep(4)

    // Restore an interrupted step without re-running a completed itinerary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, days, generating, hotelStatus])

  const city = destMode === 'custom' ? customCity : getCity(cityId)
  const tripTours = city && tripStyle === 'tour'
    ? toursForTrip(withTourQuotes(selectedTours, tripCart.items, people), { names: destinationNames(city, destMode === 'curated' ? cityId : null), startDate, duration }).onTrip
    : []
  const tourCostPerPerson = budget - budgetAfterTours(budget, tripTours)
  const nightlyBudget = nightlyRoomBudget({ budgetPerPerson: budgetAfterTours(budget, tripTours), people, duration })
  const partnerHotels = hotels.filter(hotel => hotel.bookable === true)
  const hotelGroups = groupHotelsByBudgetTier(partnerHotels, nightlyBudget)
  const weatherLocation = useMemo(() => destinationWeatherLocation(
    destMode === 'curated' ? cityId : null,
    destMode === 'custom' ? (confirmedCustomPlaces ?? cityCandidates) : [],
  ), [cityCandidates, cityId, confirmedCustomPlaces, destMode])

  function selectCuratedCity(id) {
    cityRequest.current++; quickRequest.current++
    setQuickStatus('idle')
    if (id !== cityId || destMode !== 'curated') { setHotels([]); setHotelStatus('idle'); setSelectedTours([]); setItineraryTours([]) }
    setDestMode('curated')
    setCityId(id)
    setCitySearchStatus('idle')
    setCityCandidates([])
  }

  async function runCitySearch(name) {
    if (!name) return
    setCityQuery('')
    const request = ++cityRequest.current
    setCitySearchStatus('searching')
    try {
      const { loadPlannerCatalog, plannerPool } = await import('../lib/plannerCatalog.js')
      if (request !== cityRequest.current) return
      const [live, stored] = await Promise.all([
        searchCityPlaces(name).catch(() => null),
        loadPlannerCatalog({ destinationName: name }),
      ])
      const results = live === null && !stored.places.length ? null : plannerPool(live ?? [], stored.places)
      if (request !== cityRequest.current) return
      if (results === null) {
        setCitySearchStatus('no-key')
        return
      }
      if (!results.length) {
        setCitySearchStatus('empty')
        return
      }
      setCityCandidates(results)
      setSelectedCandidateIds(new Set(results.map((r) => r.id)))
      setDestMode('custom')
      setCitySearchStatus('results')
    } catch {
      if (request === cityRequest.current) setCitySearchStatus('error')
    }
  }

  function handleSearchDestination(e) {
    e.preventDefault()
    runCitySearch(customCityName.trim())
  }

  async function handleQuickFill(e) {
    e.preventDefault()
    runQuickFill(quickText.trim())
  }

  /** What the request was read as, shown after Điền tự động so the person can check it at a glance. */
  function quickSummary(parsed) {
    const city = parsed.cityId ? CITIES.find((ci) => ci.id === parsed.cityId) : null
    const items = [
      city ? (city.name?.[lang] ?? city.name) : parsed.destinationQuery,
      parsed.duration && durationLabel(Math.min(14, Math.max(1, parsed.duration)), lang),
      parsed.people && c.quickPeople(Math.min(8, Math.max(1, parsed.people))),
      parsed.budgetPerPerson && formatVnd(Math.min(15000000, Math.max(500000, parsed.budgetPerPerson))) + c.quickPerPerson,
      parsed.transport && TRANSPORT[parsed.transport]?.[lang],
      parsed.originId && c.quickFrom(ORIGINS.find((o) => o.id === parsed.originId)?.name[lang]),
      ...(parsed.prefs ?? []).filter((t) => PREFERENCE_TAGS.includes(t)).map((t) => TAGS[t][lang]),
    ].filter((v) => typeof v === 'string' && v)
    const missing = [!parsed.duration && 'duration', !parsed.people && 'people', !parsed.budgetPerPerson && 'budget'].filter(Boolean).map((k) => c.quickMissingNames[k])
    return { text: parsed.source === 'local' ? c.quickAppliedLocal : c.quickApplied, items, missing }
  }

  async function runQuickFill(text) {
    if (!text) return
    const request = ++quickRequest.current
    setQuickStatus('parsing')
    setQuickNotice(null)
    try {
      const parsed = await parseTripRequestText(text)
      if (request !== quickRequest.current) return
      if (parsed.error === 'missing-api-key') {
        setQuickStatus('no-key')
        return
      }
      if (parsed.error || parsed.empty) {
        setQuickStatus('error')
        return
      }

      if (parsed.duration) setDuration(Math.min(14, Math.max(1, parsed.duration)))
      if (parsed.budgetPerPerson) setBudget(Math.min(15000000, Math.max(500000, parsed.budgetPerPerson)))
      if (parsed.people) setPeople(Math.min(8, Math.max(1, parsed.people)))
      if (parsed.transport && TRANSPORT[parsed.transport]) setTransport(parsed.transport)
      if (parsed.prefs?.length) setPrefs(parsed.prefs.filter((t) => PREFERENCE_TAGS.includes(t)))
      // Cached or model readings may predate the origin field; the patterns always run.
      parsed.originId ??= readTripOrigin(text)?.originId ?? null
      if (parsed.originId && ORIGINS.some((o) => o.id === parsed.originId)) setOriginId(parsed.originId)

      setQuickStatus('idle')
      setQuickNotice(quickSummary(parsed))

      // A grounded cityId from retrieval is authoritative — no re-resolve, and
      // no live city search needed. Only an unrecognised destination falls
      // through to resolveDestinationQuery / the Google city search.
      if (parsed.cityId && CITIES.some((ci) => ci.id === parsed.cityId)) {
        selectCuratedCity(parsed.cityId)
        goNext()
        return
      }
      const resolved = resolveDestinationQuery(parsed.destinationQuery)
      if (resolved?.type === 'curated') {
        selectCuratedCity(resolved.cityId)
        goNext()
      } else if (resolved?.type === 'custom') {
        setCustomCityName(resolved.name)
        runCitySearch(resolved.name)
      }
    } catch {
      if (request === quickRequest.current) setQuickStatus('error')
    }
  }

  function toggleCandidate(id) {
    setSelectedCandidateIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const canAdvanceFromCity =
    destMode === 'curated' ? visibleCities.some(ci => ci.id === cityId) : citySearchStatus === 'results' && selectedCandidateIds.size > 0

  function confirmDestinationAndAdvance() {
    setCityQuery('')
    cityRequest.current++; quickRequest.current++; setQuickStatus('idle')
    if (destMode === 'custom') {
      setHotels([]); setHotelStatus('idle')
      const selected = cityCandidates.filter((p) => selectedCandidateIds.has(p.id))
      registerCustomPlaces(selected)
      cacheCustomPlaces(selected)
      setConfirmedCustomPlaces(selected)
      setCustomCity({
        id: 'custom',
        pattern: 'skyline',
        accent: 'chili',
        name: { vi: customCityName.trim(), en: customCityName.trim() },
      })
    }
    goNext()
  }

  function togglePref(tag) {
    setPrefs((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))
  }

  function goNext() {
    if (step === 1 && !validStartDate) return
    setStep((s) => Math.min(s + 1, 5))
  }
  function goBack() {
    setEditingStayId(null)
    setStep((s) => Math.max(s - 1, 0))
  }

  async function runHotelSearch() {
    const request = ++hotelRequest.current
    setHotelStatus('searching')
    try {
      const partners = await partnerHotelsNear(weatherLocation, TRIP_PARTNER_RADIUS_KM, { strict: true })
      if (request !== hotelRequest.current) return
      setHotels(partners)
      setHotelStatus(partners.length ? 'ready' : 'empty')
    } catch {
      if (request === hotelRequest.current) { setHotelStatus('error'); setHotels([]) }
    }
  }

  useEffect(() => {
    const requests = hotelRequest
    if (!authLoading && step === 3) void runHotelSearch()
    return () => { requests.current++ }
    // Entering/resuming the step rechecks partner eligibility; draft flags are not approval.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, authLoading])

  function confirmTripStyleAndAdvance() {
    goNext()
  }
  function confirmHotelAndAdvance() {
    setEditingStayId(null)
    if (hotelStatus !== 'ready') setHotels([])
    goNext()
  }

  async function handleGenerate() {
    if (generateLock.current) return
    if (!validStartDate) { setStep(1); return }
    if (!user) { openLogin(lang === 'vi' ? 'Đăng nhập để tạo lịch trình của bạn. Các lựa chọn đang điền được giữ lại.' : 'Sign in to generate your trip. Your selections will be preserved.'); return }
    generateLock.current = true
    setStep(5)
    setGenerating(true)
    setCatalogResult(null)
    setShowMap(false)
    setActiveMapDay(0)
    setSaveTripStatus('idle')
    setSavedTripId(null)
    setShareStatus('idle')
    // Warm the external style while itinerary scoring/routing runs. By the time
    // the user opens the map, the style is normally already in memory.
    void loadMapStyle({ lightweight: true }).catch(() => null)
    const selectedHotel = hotels.find((hotel) => hotel.id === selectedHotelId) ?? null
    try {
      const { generateItinerary } = await import('../lib/itineraryEngine.js')
      const generatedDays = await generateItinerary({
        cityId: destMode === 'curated' ? cityId : undefined,
        places: destMode === 'custom' ? confirmedCustomPlaces : undefined,
        onCandidates: setItineraryCandidates,
        onCatalog: setCatalogResult,
        duration,
        startDate,
        budget,
        people,
        prefs,
        transport,
        startLocation: selectedHotel?.location ?? null,
        endLocation: selectedHotel?.location ?? null,
      })
      setItineraryTours(tripTours)
      setDays(withStopIds(clearTourHours(generatedDays, tripTours, startDate)))
      const firstDayRoutePoints = [
        ...(selectedHotel?.location ? [selectedHotel.location] : []),
        ...(generatedDays[0] ?? []).map((stop) => stop.location).filter(Boolean),
        ...(selectedHotel?.location ? [selectedHotel.location] : []),
      ]
      if (firstDayRoutePoints.length >= 2) {
        // Cache the most likely first map view, including geometry. This request
        // is deliberately non-blocking: itinerary results remain instant.
        void fetchRouteDetails(firstDayRoutePoints, transport).catch(() => null)
      }
    } catch {
      setCatalogResult({ status: 'generation-error', places: [] })
      setStep(4)
    } finally { generateLock.current = false; setGenerating(false) }
  }

  async function handleExportExcel() {
    if (!user) { openLogin(lang === 'vi' ? 'Đăng nhập để xuất lịch trình' : 'Sign in to export your itinerary'); return }
    const { exportItineraryToExcel } = await import('../lib/exportItinerary.js')
    exportItineraryToExcel({ city, days, hotels, services, tours: itineraryTours, startDate, people, budget, transport, lang })
  }

  function handleExportPdf() {
    if (!user) { openLogin(lang === 'vi' ? 'Đăng nhập để xuất lịch trình' : 'Sign in to export your itinerary'); return }
    window.print()
  }

  async function persistTrip(isPublic) {
    const id = await saveItinerary({
      id: savedTripId,
      userId: user.id,
      cityId: destMode === 'curated' ? cityId : null,
      customCityName: destMode === 'custom' ? customCityName.trim() : null,
      duration,
      startDate,
      budget,
      people,
      transport,
      prefs,
      originId,
      days,
      services,
      hotels: hotels.map((hotel) => ({ ...hotel, selected: hotel.id === selectedHotelId })),
      tours: itineraryTours,
      isPublic,
    })
    setSavedServices(serviceSignature)
    setSavedTripId(id)
    return id
  }

  async function handleSaveTrip() {
    if (!user || tripLock.current || editingStop) return
    tripLock.current = true; setTripBusy(true)
    setSaveTripStatus('saving')
    try {
      await persistTrip(false)
      setSaveTripStatus('saved')
      toast.success({ vi: 'Đã lưu lịch trình vào Chuyến đi của tôi.', en: 'Trip saved to My trips.' })
    } catch {
      setSaveTripStatus('error')
    } finally { tripLock.current = false; setTripBusy(false) }
  }

  async function handleShare() {
    if (!user || tripLock.current || editingStop) return
    tripLock.current = true; setTripBusy(true)
    setShareStatus('sharing')
    try {
      const id = savedTripId && saveTripStatus === 'saved' ? savedTripId : await persistTrip(true)
      if (savedTripId && saveTripStatus === 'saved') await setItineraryPublic(id, true)
      setSaveTripStatus('saved')
      const url = `${window.location.origin}/trip/${id}`
      const result = await shareOrCopyLink(url, { title: c.shareTripTitle(city.name[lang]), text: c.shareTripText })
      if (result === 'shared') setShareStatus('shared')
      else if (result === 'copied') setShareStatus('copied')
      else if (result === 'cancelled') setShareStatus('idle')
      else setShareStatus('error')
    } catch {
      setShareStatus('error')
    } finally { tripLock.current = false; setTripBusy(false) }
  }

  async function handleStartLiveTrip() {
    if (!user || tripLock.current || editingStop) return
    tripLock.current = true; setTripBusy(true)
    setLiveTripStatus('starting')
    try {
      const id = savedTripId && saveTripStatus === 'saved' ? savedTripId : await persistTrip(false)
      const room = await createLiveTrip(id)
      setSaveTripStatus('saved')
      navigate(`/live/${id}?room=${encodeURIComponent(room.token)}`)
    } catch {
      setLiveTripStatus('error')
    } finally { tripLock.current = false; setTripBusy(false) }
  }

  function editDays(nextDays) {
    if (tripLock.current) return
    setDays(nextDays)
    setSaveTripStatus('idle'); setShareStatus('idle'); setLiveTripStatus('idle')
  }
  function changeOrigin(next) {
    if (tripLock.current) return
    setOriginId(next)
    setSaveTripStatus('idle'); setShareStatus('idle'); setLiveTripStatus('idle')
  }

  const hasTicket = tripCart.items.some(item => item.kind === 'bus' || item.kind === 'flight')
  const ticketSearch = !hasTicket && city && (
    <GettingThere
      originId={originId}
      onOriginChange={changeOrigin}
      cityId={destMode === 'curated' ? cityId : null}
      cityName={city.name[lang]}
      location={weatherLocation}
      startDate={startDate}
      duration={duration}
      people={people}
      lang={lang}
    />
  )

  const ready = step === 5 && !generating && !!days
  return (
    <div className={personalPage}>
      <PersonalHeader title={ready ? c.resultTitle(city.name[lang]) : c.title} icon={MapTrifold}>
        {ready && (tripCart?.items.length>0||paymentReturn)&&<Link to={tripCart?.items.length>0?'/checkout':typeof paymentReturn==='string'&&/^\/(flights\/ticket\/|bus\/(ticket\/|roundtrip\/ticket\/)|checkout|pay\/|tour-payment\/)/.test(paymentReturn)?paymentReturn:'/checkout'} className="w-full rounded-full bg-chili px-4 py-3 text-center text-sm font-bold text-chili-ink sm:w-auto">{lang==='vi'?'Kiểm tra lịch trình & thanh toán':'Review itinerary & payment'}</Link>}
      </PersonalHeader>
      {!ready && <div className="no-print">
        <StepProgress steps={c.steps} current={step} />
      </div>}

      {quickNotice && step > 0 && step < 5 && <div className="mb-6 rounded-xl border border-herb/40 bg-herb/5 px-4 py-3"><QuickNotice notice={quickNotice} c={c} /></div>}

      {step < 3 && <SelectedServices lang={lang} />}
      <StepWrap key={step}>
        {step === 0 && (
          <>
            <details className="group mb-4 rounded-2xl border border-line bg-surface px-4" open={quickOpen} onToggle={event => setQuickOpen(event.currentTarget.open)}>
              <summary className="flex min-h-12 list-none items-center gap-2 text-sm font-bold text-herb">
                <Sparkle size={17} weight="fill" /> {c.quickTitle}
                <CaretDown size={16} className="ml-auto shrink-0 group-open:rotate-180" />
              </summary>
              <div className="pb-4">
                <form onSubmit={handleQuickFill} className="flex gap-2 flex-col sm:flex-row">
                  <input
                    aria-label={c.quickTitle}
                    value={quickText}
                    onChange={(e) => { quickRequest.current++; setQuickStatus('idle'); setQuickText(e.target.value) }}
                    placeholder={c.quickPlaceholder}
                    className="min-h-11 flex-1 min-w-0 rounded-xl border border-line-strong bg-paper/50 px-3 py-2.5 text-base focus:border-herb"
                  />
                  <button
                    type="submit"
                    disabled={quickStatus === 'parsing'}
                    className="inline-flex items-center justify-center gap-2 font-utility font-semibold text-md px-5 py-2.5 rounded-full bg-chili text-chili-ink shrink-0 disabled:opacity-60"
                  >
                    <MagicWand size={15} /> {c.quickSubmit}
                  </button>
                </form>
                {quickStatus === 'parsing' && <p className="mt-2.5 text-sm text-ink-muted">{c.quickParsing}</p>}
                {quickStatus === 'no-key' && <p className="mt-2.5 text-sm text-lantern">{c.quickNoKey}</p>}
                {quickStatus === 'error' && <p className="mt-2.5 text-sm text-lantern">{c.quickErrorText}</p>}
                {quickNotice && quickStatus === 'idle' && <QuickNotice notice={quickNotice} c={c} />}
              </div>
            </details>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">{c.stepCity}</h2>
              <label className="relative w-full sm:w-80">
                <MagnifyingGlass size={19} className="pointer-events-none absolute left-3 top-3 text-ink-muted" />
                <input type="search" value={cityQuery} onChange={e => setCityQuery(e.target.value)}
                  aria-label={lang === 'vi' ? 'Tìm thành phố' : 'Search cities'}
                  placeholder={lang === 'vi' ? 'Tìm thành phố' : 'Search cities'} className={personalField + ' pl-10'} />
              </label>
            </div>
            {!visibleCities.length && <p role="status" className="rounded-xl bg-surface p-4 text-sm text-ink-muted">
              {lang === 'vi' ? 'Không có trong danh sách. Nhập điểm đến khác bên dưới để tìm thêm.' : 'No matches. Search for another destination below.'}
            </p>}
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              {visibleCities.map((ci) => (
                <button
                  key={ci.id}
                  onClick={() => selectCuratedCity(ci.id)}
                  aria-pressed={destMode === 'curated' && cityId === ci.id}
                  className={`relative flex flex-col rounded-2xl overflow-hidden border-2 bg-surface transition-colors hover:border-herb text-left ${destMode === 'curated' && cityId === ci.id ? 'border-chili' : 'border-line'}`}
                >
                  {ci.image ? (
                    <CityThumbnail src={ci.image} alt={ci.name[lang]} className="h-[100px] w-full object-cover" />
                  ) : (
                    <CityPattern pattern={ci.pattern} accent={ci.accent} className="h-[100px] w-full" />
                  )}
                  {destMode === 'curated' && cityId === ci.id && <span aria-hidden className="ft-picked absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-chili text-chili-ink"><Check weight="bold" /></span>}
                  <div className="p-3">
                    <div className="font-bold">{ci.name[lang]}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-8 pt-6 border-t border-dashed border-line">
              <label className="text-sm font-bold text-ink-muted block mb-2">{c.orOther}</label>
              <form onSubmit={handleSearchDestination} className="flex flex-wrap gap-2 max-w-[540px]">
                <input
                  aria-label={c.orOther}
                  value={customCityName}
                  onChange={(e) => { cityRequest.current++; quickRequest.current++; setQuickStatus('idle'); setCitySearchStatus('idle'); setCustomCityName(e.target.value) }}
                  placeholder={c.otherPlaceholder}
                  className="min-h-11 flex-1 min-w-0 rounded-xl border border-line-strong bg-paper/50 px-3 py-2.5 text-base focus:border-herb"
                />
                <button
                  type="submit"
                  disabled={citySearchStatus === 'searching'}
                  className="inline-flex items-center gap-2 font-utility font-semibold text-md px-5 py-2.5 rounded-full bg-chili text-chili-ink shrink-0 disabled:opacity-60"
                >
                  <MagicWand size={15} /> {c.searchDest}
                </button>
              </form>

              {citySearchStatus === 'searching' && (
                <p className="mt-3 text-md text-ink-muted">{c.searchingDest(customCityName.trim())}</p>
              )}
              {(citySearchStatus === 'no-key' || citySearchStatus === 'empty' || citySearchStatus === 'error') && (
                <p className="mt-3 flex items-start gap-2 text-md text-lantern">
                  <Warning size={16} className="shrink-0 mt-0.5" />
                  {citySearchStatus === 'no-key' ? c.noKeyDest : citySearchStatus === 'empty' ? c.emptyDest(customCityName.trim()) : c.errorDest}
                </p>
              )}

              {citySearchStatus === 'results' && (
                <div className="mt-5">
                  <p className="text-md text-ink-muted mb-3">{c.resultsHint}</p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {cityCandidates.map((p) => (
                      <label
                        key={p.id}
                        className={`flex items-center gap-3 rounded-lg border-[1.5px] px-3.5 py-2.5 cursor-pointer transition-colors ${selectedCandidateIds.has(p.id) ? 'border-chili bg-paper-2' : 'border-line-strong'}`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedCandidateIds.has(p.id)}
                          onChange={() => toggleCandidate(p.id)}
                          className="accent-[var(--chili)] shrink-0"
                        />
                        <CategoryIcon category={p.category} size={16} className="shrink-0 text-ink-faint" />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-md truncate">{p.name[lang]}</div>
                          <div className="font-utility text-2xs text-ink-faint">{CATEGORY_LABEL[p.category][lang]} · {p.rating?.toFixed(1) ?? '–'}★</div>
                        </div>
                      </label>
                    ))}
                  </div>
                  <p className="mt-3 font-utility text-xs font-semibold text-chili">{c.selectedCount(selectedCandidateIds.size)}</p>
                </div>
              )}
            </div>

            <NavRow summary={canAdvanceFromCity ? (destMode === 'curated' ? city?.name?.[lang] : customCityName) : null} onNext={confirmDestinationAndAdvance} nextLabel={c.next} nextDisabled={!canAdvanceFromCity} />
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="sr-only lg:not-sr-only lg:mb-5 lg:text-xl lg:font-bold">{c.stepTime}</h2>
            <div className="grid gap-5 rounded-2xl border border-line bg-surface p-4 sm:p-6 md:grid-cols-2 md:gap-x-8 [&>div]:min-w-0 md:[&>div:nth-child(4)]:col-span-2 md:[&>div:nth-child(4)]:row-start-3">
              <div>
                <label htmlFor="trip-start-date" className="text-sm font-bold text-ink-muted block mb-2">{c.startDate}</label>
                <input
                  id="trip-start-date"
                  type="date"
                  required
                  min={dateInputValue(0)}
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="min-w-0 w-full rounded-xl border border-line-strong bg-paper/50 px-3 py-3 text-base outline-none transition-colors focus:border-chili"
                />
                {!validStartDate && <p role="alert" className="mt-2 text-sm text-chili">{lang === 'vi' ? 'Chọn ngày khởi hành hợp lệ, từ hôm nay trở đi.' : 'Choose a valid departure date from today onwards.'}</p>}
              </div>
              <div>
                <label htmlFor="trip-origin" className="text-sm font-bold text-ink-muted block mb-2">{c.origin}</label>
                <select
                  id="trip-origin"
                  value={originId}
                  onChange={(event) => setOriginId(event.target.value)}
                  className="min-w-0 w-full rounded-xl border border-line-strong bg-paper/50 px-3 py-3 text-base outline-none transition-colors focus:border-chili"
                >
                  <option value="">{c.originNone}</option>
                  {ORIGINS.map((origin) => <option key={origin.id} value={origin.id}>{origin.name[lang]}</option>)}
                </select>
                <p className="mt-1.5 text-sm text-ink-muted">{c.originHint}</p>
              </div>
              <div>
                <label className="text-sm font-bold text-ink-muted block mb-2">{c.duration}</label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setDuration((d) => Math.max(1, d - 1))}
                    aria-label={c.durationMinus}
                    className="w-11 h-11 rounded-full border-[1.5px] border-line-strong flex items-center justify-center hover:border-chili shrink-0"
                  >
                    <Minus size={16} />
                  </button>
                  <span className="font-display font-bold text-xl w-12 text-center tabular shrink-0">{duration}</span>
                  <button
                    onClick={() => setDuration((d) => Math.min(14, d + 1))}
                    aria-label={c.durationPlus}
                    className="w-11 h-11 rounded-full border-[1.5px] border-line-strong flex items-center justify-center hover:border-chili shrink-0"
                  >
                    <Plus size={16} />
                  </button>
                  <span className="text-ink-muted">{durationLabel(duration, lang)}</span>
                </div>
              </div>

              <div>
                <label htmlFor="trip-budget" className="text-sm font-bold text-ink-muted block mb-2">
                  {c.budget}: <span className="text-chili tabular">{formatVnd(budget)}</span>
                </label>
                <input
                  type="range"
                  id="trip-budget"
                  min={500000}
                  max={15000000}
                  step={250000}
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="w-full accent-[var(--chili)]"
                />
              </div>

              <div>
                <label className="text-sm font-bold text-ink-muted block mb-2">{c.people}</label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setPeople((p) => Math.max(1, p - 1))}
                    aria-label={lang === 'vi' ? 'Giảm số người' : 'Fewer travellers'}
                    className="w-11 h-11 rounded-full border-[1.5px] border-line-strong flex items-center justify-center hover:border-chili"
                  >
                    <Minus size={16} />
                  </button>
                  <span className="font-display font-bold text-xl w-12 text-center tabular">{people}</span>
                  <button
                    onClick={() => setPeople((p) => Math.min(8, p + 1))}
                    aria-label={lang === 'vi' ? 'Tăng số người' : 'More travellers'}
                    className="w-11 h-11 rounded-full border-[1.5px] border-line-strong flex items-center justify-center hover:border-chili"
                  >
                    <Plus size={16} />
                  </button>
                  <span className="text-ink-muted">{people === 1 ? c.people1 : c.peopleN}</span>
                </div>
              </div>
            </div>
            <div className="mt-6">
              <TripWeatherAdvice
                cityId={destMode === 'curated' ? cityId : null}
                location={weatherLocation}
                startDate={startDate}
                duration={duration}
                lang={lang}
              />
            </div>
            <NavRow onBack={goBack} onNext={goNext} backLabel={c.back} nextLabel={c.next} nextDisabled={!validStartDate} />
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="mb-2 flex items-center gap-3 text-xl font-bold"><ServiceIcon kind="tour" />{c.stepTour}</h2>
            <p className="mb-4 text-sm text-ink-muted">{c.tourHint}</p>
            <TourPicker
              city={city}
              cityId={destMode === 'curated' ? cityId : null}
              startDate={startDate}
              duration={duration}
              people={people}
              budget={budget}
              mode={tripStyle}
              onModeChange={setTripStyle}
              selected={selectedTours}
              onChange={setSelectedTours}
              cartItems={tripCart.items}
              lang={lang}
            />
            <NavRow onBack={goBack} onNext={confirmTripStyleAndAdvance} backLabel={c.back} nextLabel={c.next} />
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="mb-2 flex items-center gap-3 text-xl font-bold"><ServiceIcon kind="hotel" />{c.stepHotel}</h2>
            {selectedStay && <SelectedServices
              lang={lang}
              hotelOnly
              editingHotel={editingHotel}
              onEditHotel={() => setEditingStayId(editingHotel ? null : selectedStay.id)}
            />}
            {(!selectedStay || editingHotel) && <>
              <p className="mb-3 text-sm text-ink-muted">{c.hotelHint}</p>
              <p className="mb-3 rounded-xl border border-herb/20 bg-herb/5 px-3 py-2 text-sm font-semibold text-herb">
                {c.roomBudget(`${nightlyBudget.toLocaleString('vi-VN')}đ`, people, Math.max(1, duration - 1))}
                {tourCostPerPerson > 0 && <span className="mt-1 block font-normal">{c.roomBudgetAfterTour(`${tourCostPerPerson.toLocaleString('vi-VN')}đ`)}</span>}
              </p>

              {hotelStatus === 'ready' && (
                <p className="mb-5 max-w-[70ch] text-sm text-ink-muted">{c.bookableCount(partnerHotels.length)}</p>
              )}
              {hotelStatus === 'searching' && <p className="text-ink-muted text-md">{c.hotelSearching}</p>}
              {(hotelStatus === 'no-key' || hotelStatus === 'empty' || hotelStatus === 'error') && (
                <p className="flex items-start gap-2 text-md text-lantern">
                  <Warning size={16} className="shrink-0 mt-0.5" />
                  {hotelStatus === 'no-key' ? c.hotelNoKey : hotelStatus === 'empty' ? c.hotelEmpty : c.hotelError}
                </p>
              )}

              {hotelStatus === 'ready' && (
                <div className="flex flex-col gap-6">
                  {[
                    { key: 'match', label: c.tierMatch },
                    { key: 'value', label: c.tierValue },
                    { key: 'unknown', label: c.tierUnknown },
                    { key: 'premium', label: c.tierPremium },
                  ].map(({ key, label }) => {
                    const group = hotelGroups[key]
                    if (!group.length) return null
                    return (
                      <div key={key}>
                        <h3 className="mb-3 flex items-center gap-2 text-base font-bold">{label}<span className="rounded-full bg-herb/10 px-2.5 py-1 text-xs text-herb">{group.length}</span></h3>
                        <div className="planner-offers">
                          {group.map((hotel) => (
                            <HotelCard
                              fromPlanner
                              onRoomSelected={() => {
                                setEditingStayId(null)
                                requestAnimationFrame(() => focusBookingStep('planner-step-content'))
                              }}
                              key={hotel.id}
                              hotel={hotel}
                              cityName={city.name.vi}
                              selected={selectedHotelId === hotel.id}
                              stay={stayForTrip({ startDate, duration, people })}
                            />
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>}

            <NavRow onBack={goBack} onNext={confirmHotelAndAdvance} backLabel={c.back} nextLabel={selectedHotelId ? c.nextWithHotel : c.skipHotel} />
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="text-xl font-bold mb-2">{c.stepPref}</h2>
            {catalogResult?.status === 'generation-error' && <p role="alert" className="mb-3 text-sm text-chili">{lang === 'vi' ? 'Chưa xếp được lịch trình. Các lựa chọn của bạn vẫn được giữ; bạn thử tạo lại nhé.' : 'Could not build the itinerary. Your selections are preserved; please retry.'}</p>}
            <p className="text-md text-ink-muted mb-5 max-w-[52ch]">{c.prefHint}</p>
            <div className="flex flex-wrap gap-2 mb-8">
              {PREFERENCE_TAGS.map((tag) => (
                <Chip key={tag} active={prefs.includes(tag)} onClick={() => togglePref(tag)}>
                  {TAGS[tag][lang]}
                </Chip>
              ))}
            </div>

            <label className="text-sm font-bold text-ink-muted block mb-2">{c.transport}</label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(TRANSPORT).map(([key, label]) => {
                const Icon = TRANSPORT_ICON[key]
                return (
                  <button
                    key={key}
                    onClick={() => setTransport(key)}
                    className={`flex items-center gap-2 font-utility text-sm font-semibold px-4 py-2.5 rounded-full border-[1.5px] transition-colors ${transport === key ? 'bg-herb border-herb text-herb-ink' : 'border-line-strong hover:border-chili'}`}
                  >
                    <Icon size={16} /> {label[lang]}
                  </button>
                )
              })}
            </div>
            {hasTicket ? <SelectedServices lang={lang} /> : (
              <section className="mt-8" aria-labelledby="arrival-tickets-title">
                <h2 id="arrival-tickets-title" className="mb-2 flex items-center gap-3 text-xl font-bold"><ServiceIcon kind="bus" />{c.arrivalTickets}</h2>
                <p className="mb-4 max-w-[70ch] text-sm text-ink-muted">{c.arrivalHint}</p>
                <SelectedServices lang={lang} />
                {ticketSearch}
              </section>
            )}
            <NavRow onBack={goBack} onNext={handleGenerate} backLabel={c.back} nextLabel={c.generate} nextLoading={generating} />
          </>
        )}

        {step === 5 && (
          <>
            {generating || !days ? (
              <div className="flex flex-col items-center gap-4 py-20 text-center">
                <JourneyTrail className="w-52 max-w-full text-herb" />
                <p role="status" className="text-ink-muted text-md max-w-[40ch]">{c.generating}</p>
              </div>
            ) : (
              <>
                <div className={tripToolbar}>
                  {user && (
                    <button
                      aria-label={liveTripStatus === 'starting' ? c.startLiveTripStarting : c.startLiveTrip}
                      onClick={handleStartLiveTrip}
                      disabled={tripBusy || editingStop}
                      className={tripActions.live}
                    >
                      <PlayCircle size={18} weight="fill" />
                      {liveTripStatus === 'starting' ? c.startLiveTripStarting : <><span className="sm:hidden">{lang === 'vi' ? 'Đi cùng nhau' : 'Go together'}</span><span className="hidden sm:inline">{c.startLiveTrip}</span></>}
                    </button>
                  )}
                  <button
                    aria-label={showMap ? c.hideMap : c.showMap}
                    aria-expanded={showMap}
                    onClick={() => setShowMap((v) => !v)}
                    className={tripActions.map}
                  >
                    <MapTrifold size={16} /> {showMap ? c.hideMap : <><span className="sm:hidden">{lang === 'vi' ? 'Bản đồ' : 'Map'}</span><span className="hidden sm:inline">{c.showMap}</span></>}
                  </button>
                  {user && (
                    <button
                      onClick={handleSaveTrip}
                      disabled={tripBusy || editingStop || saveTripStatus === 'saved'}
                      className={tripActions.regular}
                    >
                      <BookmarkSimple size={16} weight={saveTripStatus === 'saved' ? 'fill' : 'regular'} />
                      {saveTripStatus === 'saved' ? c.saveTripSaved : c.saveTrip}
                    </button>
                  )}
                  {user && (
                    <button
                      aria-label={shareStatus === 'copied' ? c.shareTripCopied : shareStatus === 'shared' ? c.shareTripShared : c.shareTrip}
                      onClick={handleShare}
                      disabled={tripBusy || editingStop}
                      className={tripActions.regular}
                    >
                      {shareStatus === 'copied' || shareStatus === 'shared' ? <Check size={16} /> : <ShareNetwork size={16} />}
                      {shareStatus === 'copied' ? c.shareTripCopied : shareStatus === 'shared' ? c.shareTripShared : <><span className="sm:hidden">{lang === 'vi' ? 'Chia sẻ' : 'Share'}</span><span className="hidden sm:inline">{c.shareTrip}</span></>}
                    </button>
                  )}
                  <button
                    aria-label={c.exportExcel}
                    onClick={handleExportExcel}
                    className={tripActions.compact}
                  >
                    <FileXls size={16} /> <span className="sm:hidden">Excel</span><span className="hidden sm:inline">{c.exportExcel}</span>
                  </button>
                  <button
                    aria-label={c.exportPdf}
                    onClick={handleExportPdf}
                    className={tripActions.compact}
                  >
                    <FilePdf size={16} /> <span className="sm:hidden">PDF</span><span className="hidden sm:inline">{c.exportPdf}</span>
                  </button>
                  <button
                    aria-label={c.restart}
                    onClick={startOver}
                    disabled={tripBusy || editingStop}
                    className={tripActions.compact}
                  >
                    <ArrowCounterClockwise size={16} /> <span className="sm:hidden">{lang === 'vi' ? 'Tạo mới' : 'New'}</span><span className="hidden sm:inline">{c.restart}</span>
                  </button>
                </div>
                {!user && <p className="no-print text-center text-sm text-ink-muted mb-3">{c.saveTripLoginHint}</p>}
                {saveTripStatus === 'error' && <p className="no-print text-center text-sm text-chili mb-3">{c.saveTripError}</p>}
                {shareStatus === 'error' && <p className="no-print text-center text-sm text-chili mb-3">{c.shareTripError}</p>}
                {liveTripStatus === 'error' && <p className="no-print text-center text-sm text-chili mb-3">{c.startLiveTripError}</p>}
                {showMap && (
                  <div className="no-print mb-4">
                    <DailyItineraryMap
                      days={days}
                      hotels={hotels}
                      selectedHotelId={selectedHotelId}
                      activeDay={activeMapDay}
                      onActiveDayChange={setActiveMapDay}
                      transport={transport}
                      lang={lang}
                    />
                  </div>
                )}
                {catalogResult?.status === 'error' && <p role="alert" className="no-print mb-3 text-sm text-chili">
                  {lang === 'vi' ? 'Chưa tải được quán đã lưu. Lịch trình dùng dữ liệu mẫu và kết quả tìm kiếm hiện có.' : 'Saved places unavailable. This itinerary uses sample data and available search results.'}
                </p>}
                <ItineraryTicket
                  savedView
                  city={city}
                  days={days}
                  tours={itineraryTours}
                  startDate={startDate}
                  people={people}
                  budget={budget}
                  transport={transport}
                  preferredTags={prefs}
                  animate="mount"
                  editable={!tripBusy}
                  onDaysChange={editDays}
                  onBusyChange={setEditingStop}
                  candidatePlaces={itineraryCandidates}
                  cityId={destMode === 'curated' ? cityId : null}
                />
                {ticketSearch && <details className="no-print mt-4 rounded-2xl border border-line bg-surface p-4">
                  <summary className="cursor-pointer font-semibold text-herb">{lang === 'vi' ? 'Tìm vé xe và vé máy bay' : 'Find bus tickets and flights'}</summary>
                  {ticketSearch}
                </details>}
              </>
            )}
          </>
        )}
      </StepWrap>
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  )
}

function DailyItineraryMap({ days, hotels, selectedHotelId, activeDay, onActiveDayChange, transport, lang }) {
  const [expanded, setExpanded] = useState(false)
  const [liveRouteMetrics, setLiveRouteMetrics] = useState(null)
  const selectedHotel = hotels.find((hotel) => hotel.id === selectedHotelId) ?? null
  const isOverview = activeDay === 0
  const selectedDay = isOverview ? null : days[activeDay - 1]

  const hotelStart = selectedHotel?.location
    ? {
        placeId: `hotel-${selectedHotel.id}`,
        kind: 'hotel',
        name: selectedHotel.name,
        address: selectedHotel.address,
        location: selectedHotel.location,
        time: lang === 'vi' ? 'Bắt đầu' : 'Start',
      }
    : null

  const dayStops = selectedDay?.map((stop, index) => ({ ...stop, displayIndex: index + 1 })) ?? []
  const overviewColors = ['#d8481f', '#2f7f70', '#7357a6', '#2776a8', '#b06a24', '#5c7853']
  const mappedStops = isOverview
    ? [
        ...(hotelStart ? [hotelStart] : []),
        ...days.flatMap((day, dayIndex) => day.map((stop, stopIndex) => ({
          ...stop,
          displayIndex: stopIndex + 1,
          markerColor: overviewColors[dayIndex % overviewColors.length],
        }))),
      ]
    : [
        ...(hotelStart ? [hotelStart] : []),
        ...dayStops,
        ...(hotelStart ? [{ ...hotelStart, placeId: `${hotelStart.placeId}-return`, hideMarker: true }] : []),
      ]

  const overviewRoutes = isOverview
    ? days.map((day, index) => ({
        color: overviewColors[index % overviewColors.length],
        stops: [...(hotelStart ? [hotelStart] : []), ...day, ...(hotelStart ? [hotelStart] : [])],
      }))
    : []

  const routeDistanceKm = !isOverview
    ? mappedStops.slice(1).reduce((total, stop, index) => {
        const previous = mappedStops[index]
        return total + (haversineKm(previous?.location, stop.location) ?? 0)
      }, 0)
    : 0
  const speedKmH = { walk: 4.5, bike: 28, car: 32, taxi: 32 }[transport] ?? 28
  const estimatedMinutes = Math.max(0, Math.round((routeDistanceKm / speedKmH) * 60))
  const hasRoadMetrics = liveRouteMetrics?.distanceMeters != null && liveRouteMetrics?.durationSeconds != null
  const displayedDistanceKm = hasRoadMetrics ? liveRouteMetrics.distanceMeters / 1000 : routeDistanceKm
  const displayedMinutes = hasRoadMetrics ? Math.max(1, Math.round(liveRouteMetrics.durationSeconds / 60)) : estimatedMinutes

  useEffect(() => {
    setLiveRouteMetrics(null)
  }, [activeDay, selectedHotelId, transport])

  useEffect(() => {
    const resizeTimer = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 50)
    if (!expanded) return () => window.clearTimeout(resizeTimer)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setExpanded(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(resizeTimer)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      window.setTimeout(() => window.dispatchEvent(new Event('resize')), 50)
    }
  }, [expanded])

  return (
    <section className={`${expanded ? 'fixed inset-3 z-[100] flex flex-col shadow-lifted sm:inset-6' : ''} overflow-hidden rounded-[16px] border border-line-strong bg-surface shadow-soft`}>
      <div className="flex flex-col gap-4 border-b border-line px-4 py-4 sm:px-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 font-bold text-base">
              {selectedHotel ? <Bed size={19} className="text-herb" weight="fill" /> : <CalendarBlank size={19} className="text-chili" />}
              {isOverview
                ? (lang === 'vi' ? 'Tổng quan chuyến đi' : 'Trip overview')
                : (lang === 'vi' ? `Tuyến đường ngày ${activeDay}` : `Day ${activeDay} route`)}
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              {selectedHotel
                ? (isOverview
                    ? (lang === 'vi' ? `Mỗi ngày bắt đầu và kết thúc tại ${selectedHotel.name}.` : `Every day starts and ends at ${selectedHotel.name}.`)
                    : (lang === 'vi' ? `${selectedHotel.name} → các điểm trong ngày → quay về nơi lưu trú` : `${selectedHotel.name} → daily stops → return to accommodation`))
                : (lang === 'vi' ? 'Chọn khách sạn để dùng làm điểm đầu và cuối của từng ngày.' : 'Choose a hotel to anchor the start and end of every day.')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!isOverview && (
              <span className="rounded-full bg-paper-2 px-3 py-1.5 font-utility text-2xs font-bold uppercase tracking-wide text-herb">
                {dayStops.length} {lang === 'vi' ? 'điểm dừng' : 'stops'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-paper-2 text-ink-muted transition-colors hover:text-chili"
              aria-label={expanded ? (lang === 'vi' ? 'Thu nhỏ bản đồ' : 'Exit full map') : (lang === 'vi' ? 'Mở rộng bản đồ' : 'Expand map')}
            >
              {expanded ? <ArrowsIn size={17} /> : <ArrowsOut size={17} />}
            </button>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={lang === 'vi' ? 'Chọn ngày trên bản đồ' : 'Select map day'}>
          <MapDayTab active={isOverview} onClick={() => onActiveDayChange(0)} label={lang === 'vi' ? 'Tổng quan' : 'Overview'} />
          {days.map((_, index) => (
            <MapDayTab
              key={index}
              active={activeDay === index + 1}
              onClick={() => onActiveDayChange(index + 1)}
              label={lang === 'vi' ? `Ngày ${index + 1}` : `Day ${index + 1}`}
            />
          ))}
        </div>
        {isOverview && (
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-muted">
            {days.map((_, index) => (
              <span key={index} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: overviewColors[index % overviewColors.length] }} />
                {lang === 'vi' ? `Ngày ${index + 1}` : `Day ${index + 1}`}
              </span>
            ))}
          </div>
        )}
        {!isOverview && (
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <div className="flex items-center gap-2 rounded-lg bg-paper-2 px-3 py-2 text-xs text-ink-muted">
              <Path size={15} className="text-chili" />
              <span><strong className="text-ink">{displayedDistanceKm.toFixed(1)} km</strong> {hasRoadMetrics ? (lang === 'vi' ? 'theo đường' : 'by road') : (lang === 'vi' ? 'ước tính' : 'estimated')}</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-paper-2 px-3 py-2 text-xs text-ink-muted">
              <Clock size={15} className="text-herb" />
              <span><strong className="text-ink">{displayedMinutes} {lang === 'vi' ? 'phút' : 'min'}</strong> {hasRoadMetrics ? (lang === 'vi' ? 'theo tuyến thực tế' : 'on the road route') : (lang === 'vi' ? 'di chuyển ước tính' : 'estimated travel')}</span>
            </div>
          </div>
        )}
      </div>

      <Suspense fallback={<div className="flex h-[360px] items-center justify-center text-sm text-ink-muted">{lang === 'vi' ? 'Đang tải bản đồ…' : 'Loading map…'}</div>}>
      <LiveTripMap
        key={`${activeDay}-${selectedHotelId ?? 'no-hotel'}`}
        stops={mappedStops}
        transport={transport}
        showRoute={!isOverview}
        overviewRoutes={overviewRoutes}
        onRouteMetrics={setLiveRouteMetrics}
        className={`${expanded ? 'min-h-0 flex-1 [&>div:first-child]:h-full [&>div:first-child>div:first-child]:h-full' : ''} [&>div:first-child]:rounded-none [&>div:first-child]:border-0`}
      />
      </Suspense>
    </section>
  )
}

function MapDayTab({ active, onClick, label }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`shrink-0 rounded-full px-4 py-2 font-utility text-sm font-semibold transition-colors ${
        active ? 'bg-chili text-chili-ink shadow-soft' : 'bg-paper-2 text-ink-muted hover:text-chili'
      }`}
    >
      {label}
    </button>
  )
}

function StepWrap({ children }) {
  const { lang } = useLanguage()
  return (
    <div id="planner-step-content" tabIndex={-1} className="scroll-mt-28 focus-visible:outline-none!">
      <Suspense fallback={<p role="status" className="py-8 text-center text-ink-muted">{lang === 'vi' ? 'Đang tải…' : 'Loading…'}</p>}>
        {children}
      </Suspense>
    </div>
  )
}

function NavRow({ summary, onBack, onNext, backLabel, nextLabel, nextLoading = false, nextDisabled = false }) {
  return (
    <div className="no-print sticky bottom-2 z-10 mx-auto mt-6 flex max-w-[780px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-2 shadow-soft pr-16 sm:pr-56 xl:pr-3">
      {onBack ? (
        <button onClick={onBack} className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-ink-muted hover:text-chili transition-colors">
          <ArrowLeft size={16} /> {backLabel}
        </button>
      ) : <span className="min-w-0 flex-1 truncate pl-2 text-sm font-bold text-herb">{summary}</span>}
      <button
        onClick={onNext}
        disabled={nextLoading || nextDisabled}
        className="ft-forward inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-chili px-4 py-2 text-sm font-bold text-chili-ink hover:shadow-soft disabled:opacity-60"
      >
        {nextLabel} <ArrowRight size={16} />
      </button>
    </div>
  )
}

function StepProgress({ steps, current }) {
  const { lang } = useLanguage()
  return (
    <nav className="mb-4 rounded-2xl border border-line bg-surface p-3 lg:p-2" aria-label={lang === 'vi' ? 'Tiến trình' : 'Progress'}>
      <div className="mb-2 flex justify-between gap-2 text-sm font-bold lg:hidden">
        <span>{steps[current]}</span>
        <span className="tabular-nums text-herb">{current + 1} / {steps.length}</span>
      </div>
      <ol className="ft-progress grid grid-cols-6 gap-1.5">
        {steps.map((label, i) => (
          <li key={label} aria-current={i === current ? 'step' : undefined}
            className={'flex h-1.5 items-center gap-2 rounded-xl lg:h-auto lg:min-h-11 lg:px-2 ' +
              (i === current ? 'bg-chili text-chili-ink' : i < current ? 'bg-herb lg:bg-herb/10 lg:text-herb' : 'bg-paper-2 text-ink-muted')}>
            <span aria-hidden className="hidden size-6 shrink-0 place-items-center rounded-full bg-surface/20 text-sm font-bold lg:grid">{i < current ? <Check weight="bold" /> : i + 1}</span>
            <span className="sr-only text-sm font-semibold leading-tight lg:not-sr-only">{label}</span>
          </li>
        ))}
      </ol>
    </nav>
  )
}
