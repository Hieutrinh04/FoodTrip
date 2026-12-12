import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../components/ui/Toast.jsx'
import { motion } from 'framer-motion'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Minus, Plus, Motorcycle, Car, PersonSimpleWalk, Taxi, ArrowCounterClockwise, MapTrifold, MagicWand, Warning,
  FileXls, FilePdf, Sparkle, BookmarkSimple, ShareNetwork, Check, Bed, CalendarBlank, Path, Clock, ArrowsOut, ArrowsIn, PlayCircle,
} from '@phosphor-icons/react'
import CityPattern from '../components/CityPattern.jsx'
import CategoryIcon from '../components/ui/CategoryIcon.jsx'
import Chip from '../components/ui/Chip.jsx'
import ItineraryTicket from '../components/ticket/ItineraryTicket.jsx'
import HotelCard from '../components/booking/HotelCard.jsx'
import { stayForTrip } from '../lib/bookingStay.js'
import TripWeatherAdvice from '../components/planner/TripWeatherAdvice.jsx'
import TourPicker from '../components/planner/TourPicker.jsx'
import TourReservePanel from '../components/planner/TourReservePanel.jsx'
import GettingThere from '../components/planner/GettingThere.jsx'
import { ORIGINS, readTripOrigin } from '../lib/gettingThere.js'
import AuthModal from '../components/auth/AuthModal.jsx'
import { CITIES, TAGS, TRANSPORT, CATEGORY_LABEL, getCity, registerCustomPlaces } from '../data/destinations.js'
import { generateItinerary } from '../lib/itineraryEngine.js'
import { searchCityPlaces } from '../lib/citySearch.js'
import { loadPlannerCatalog, plannerPool } from '../lib/plannerCatalog.js'
import { searchHotelsForCity, groupHotelsByBudgetTier, nightlyRoomBudget, LODGING_SHARE } from '../lib/hotelSearch.js'
import { withStopIds } from '../lib/itineraryEdit.js'
import { budgetAfterTours, clearTourHours, destinationNames, toursForTrip } from '../lib/tours.js'
import { TRIP_PARTNER_RADIUS_KM, partnerHotelsNear, withBookable } from '../lib/partnerHotels.js'
import { parseTripRequestText, resolveDestinationQuery } from '../lib/tripRequest.js'
import { cacheCustomPlaces } from '../lib/customPlacesCache.js'
import { saveItinerary, setItineraryPublic } from '../lib/itineraries.js'
import { shareOrCopyLink } from '../lib/shareLink.js'
import { createLiveTrip } from '../lib/liveTrips.js'
import { destinationWeatherLocation } from '../lib/tripWeather.js'
import { fetchRouteDetails, hasMapsKey, haversineKm, loadMapStyle } from '../lib/trackAsia.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLoginPrompt } from '../auth/LoginPromptContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { fadeUp, staggerContainer, easeOut } from '../motion/variants.js'

// Loaded on demand: the map library only when the map is opened, the
// spreadsheet library only when exporting — both are larger than the page.
const LiveTripMap = lazy(() => import('../components/map/LiveTripMap.jsx'))

const TRANSPORT_ICON = { bike: Motorcycle, car: Car, walk: PersonSimpleWalk, taxi: Taxi }
const PREFERENCE_TAGS = ['seafood', 'vegetarian', 'coffee', 'oldtown', 'nightlife', 'nature']

const C = {
  vi: {
    eyebrow: 'Lịch trình',
    title: 'Cùng dựng lịch trình vừa ý bạn.',
    steps: ['Điểm đến', 'Thời gian & ngân sách', 'Tự túc hay đi tour', 'Chọn khách sạn', 'Sở thích & di chuyển', 'Lịch trình của bạn'],
    stepCity: 'Bạn muốn đi đâu?',
    stepTime: 'Khi nào, đi bao lâu và với ngân sách nào?',
    startDate: 'Ngày khởi hành',
    quickFrom: (name) => (name ? `từ ${name}` : null),
    origin: 'Bạn đi từ đâu?', originNone: 'Không cần, tôi đã ở gần đó', originHint: 'Để gợi ý vé máy bay, xe khách, tàu cho lượt đi và về.',
    duration: 'Thời gian',
    durationMinus: 'Giảm số ngày', durationPlus: 'Tăng số ngày',
    budget: 'Ngân sách / người / chuyến',
    people: 'Số người',
    stepHotel: 'Bạn muốn ở khách sạn nào?',
    hotelHint: 'FoodTrip tìm khách sạn thật quanh điểm đến, xếp theo tầm giá bạn vừa chọn. Chọn 1 khách sạn hoặc bỏ qua, chọn sau cũng được.',
    hotelSearching: 'Đang tìm khách sạn phù hợp…',
    hotelNoKey: 'Tạm thời chưa tìm được nơi ở — bạn có thể bỏ qua bước này và tiếp tục lên lịch.',
    hotelEmpty: 'Không tìm thấy khách sạn nào ở điểm đến này — bỏ qua bước này cũng được.',
    hotelError: 'Có lỗi khi tìm khách sạn, thử lại sau hoặc bỏ qua bước này.',
    tierMatch: 'Đúng tầm giá của bạn', tierValue: 'Tiết kiệm hơn', tierPremium: 'Vượt tầm giá — cao cấp hơn', tierUnknown: 'Chưa có giá',
    roomBudget: (amount, share, people, nights) => `Tiền phòng hợp lý: tối đa ${amount}/đêm — khoảng ${share}% ngân sách của ${people} người cho ${nights} đêm, phần còn lại dành cho ăn uống và đi lại.`,
    hotelReviews: (n) => `${n} đánh giá`,
    selectHotel: 'Chọn khách sạn này', hotelSelectedChip: 'Đã chọn',
    skipHotel: 'Bỏ qua, chọn sau', nextWithHotel: 'Tiếp tục',
    stepTour: 'Bạn muốn đi tự túc hay có tour dẫn đường?',
    tourHint: 'Tour của các đơn vị đối tác trong đúng những ngày bạn ở đây. Tour bạn chọn được xếp vào ngày đó, lịch trình chừa trống giờ tour, và tiền tour được trừ khỏi ngân sách trước khi gợi ý khách sạn.',
    roomBudgetAfterTour: (amount) => `Đã trừ tiền tour ${amount}/người khỏi ngân sách.`,
    bookableCount: (n, total) => (n ? `${n}/${total} khách sạn đặt được ngay trên FoodTrip (đối tác, phòng và giá do khách sạn quản lý). Các khách sạn còn lại để tham khảo — vẫn chọn làm nơi ở để xếp lịch trình, nhưng đặt phòng ở Agoda/Traveloka hoặc liên hệ trực tiếp.` : 'Chưa có khách sạn đối tác nào ở đây — các khách sạn dưới đây để tham khảo: vẫn chọn làm nơi ở để xếp lịch trình, nhưng đặt phòng ở Agoda/Traveloka hoặc liên hệ trực tiếp.'),
    stepPref: 'Bạn thích điều gì?',
    prefHint: 'Chọn sở thích để FoodTrip đánh dấu những điểm dừng hợp gu bạn nhất.',
    transport: 'Đi lại tại điểm đến',
    arrivalTickets: 'Vé xe & vé máy bay đến điểm du lịch',
    arrivalHint: 'Chọn nơi xuất phát để tìm vé theo ngày đi và số khách của chuyến này. Phương tiện đi lại tại điểm đến được chọn riêng ở trên.',
    back: 'Quay lại', next: 'Tiếp tục', generate: 'Tạo lịch trình',
    resultTitle: (city) => `Lịch trình ${city} đã sẵn sàng!`,
    resultSub: 'FoodTrip đã đối chiếu khung giờ có dữ liệu và tối ưu thời gian di chuyển theo tuyến đường thực tế.',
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
    resultsHint: 'Chọn những địa điểm bạn muốn đưa vào lịch trình (đã chọn sẵn hết):',
    selectedCount: (n) => `Đã chọn ${n} địa điểm`,
    exportExcel: 'Xuất Excel', exportPdf: 'Xuất PDF',
    saveTrip: 'Lưu lịch trình', saveTripSaved: 'Đã lưu', saveTripError: 'Lưu thất bại, thử lại nhé.',
    saveTripLoginHint: 'Đăng nhập (góc trên) để lưu lịch trình này lại xem sau.',
    shareTrip: 'Chia sẻ cho bạn bè', shareTripCopied: 'Đã sao chép liên kết!', shareTripShared: 'Đã chia sẻ!', shareTripError: 'Chia sẻ thất bại, thử lại nhé.',
    shareTripTitle: (dest) => `Lịch trình ${dest} trên FoodTrip`,
    shareTripText: 'Xem lịch trình mình vừa tạo trên FoodTrip nè!',
    startLiveTrip: 'Bắt đầu hành trình chung', startLiveTripStarting: 'Đang mở phòng…', startLiveTripError: 'Không thể mở phòng hành trình, thử lại nhé.',
    quickTitle: 'Mô tả nhanh chuyến đi của bạn (điền tự động)',
    quickPlaceholder: 'vd: Lên lịch 3 ngày biển dưới 2 triệu, thích hải sản, đi xe máy…',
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
    title: 'Let’s build a plan you’ll love.',
    steps: ['Destination', 'Time & budget', 'Own way or tour', 'Choose a hotel', 'Preferences & transport', 'Your itinerary'],
    stepCity: 'Where do you want to go?',
    stepTime: 'When, for how long, and what budget?',
    startDate: 'Departure date',
    quickFrom: (name) => (name ? `from ${name}` : null),
    origin: 'Where are you travelling from?', originNone: 'Not needed, I am already nearby', originHint: 'Used to suggest flights, buses and trains there and back.',
    duration: 'Duration',
    durationMinus: 'Decrease days', durationPlus: 'Increase days',
    budget: 'Budget / person / trip',
    people: 'Group size',
    stepHotel: 'Which hotel would you like to stay at?',
    hotelHint: "FoodTrip finds real hotels near your destination, ranked by the budget you just set. Pick one or skip this — you can always choose later.",
    hotelSearching: 'Finding hotels that fit…',
    hotelNoKey: "Hotel search is currently unavailable — you can skip this step and continue planning.",
    hotelEmpty: 'No hotels found for this destination — feel free to skip this step.',
    hotelError: 'Something went wrong searching for hotels — try again or skip this step.',
    tierMatch: 'Right in your budget', tierValue: 'Better value', tierPremium: 'Over budget — more upscale', tierUnknown: 'No price yet',
    roomBudget: (amount, share, people, nights) => `A sensible room price: up to ${amount} a night — about ${share}% of the budget for ${people} people over ${nights} night(s), leaving the rest for food and getting around.`,
    hotelReviews: (n) => `${n} reviews`,
    selectHotel: 'Select this hotel', hotelSelectedChip: 'Selected',
    skipHotel: 'Skip, choose later', nextWithHotel: 'Continue',
    stepTour: 'On your own, or with a guided tour?',
    tourHint: 'Tours from partner operators on exactly the days you are here. A tour you choose goes on its day, the itinerary keeps those hours free, and its price comes out of the budget before hotels are suggested.',
    roomBudgetAfterTour: (amount) => `Tour cost of ${amount}/person already taken out of the budget.`,
    bookableCount: (n, total) => (n ? `${n} of ${total} hotels can be booked on FoodTrip (partners who manage their own rooms and prices). The rest are for reference — you can still stay there for planning, but book on Agoda/Traveloka or with the hotel.` : 'No partner hotels here yet — the hotels below are for reference: you can still stay there for planning, but book on Agoda/Traveloka or with the hotel.'),
    stepPref: 'What do you enjoy?',
    prefHint: 'Pick preferences and FoodTrip will flag the stops that match your taste best.',
    transport: 'Getting around your destination',
    arrivalTickets: 'Bus tickets & flights to your destination',
    arrivalHint: 'Choose where you start to find tickets for this trip’s date and party size. Choose local transport separately above.',
    back: 'Back', next: 'Continue', generate: 'Generate itinerary',
    resultTitle: (city) => `Your ${city} itinerary is ready!`,
    resultSub: 'FoodTrip checked the available opening-hour data and optimised travel time using real road routes.',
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
    quickTitle: 'Describe your trip in a sentence (automatic fill)',
    quickPlaceholder: 'e.g. Plan a 3-day beach trip under 2 million, love seafood, on a motorbike…',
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
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function Planner() {
  const toast = useToast()
  const navigate = useNavigate()
  const { lang } = useLanguage()
  const c = C[lang]
  const { user } = useAuth()
  const openLogin = useLoginPrompt()
  const [step, setStep] = useState(0)
  const [cityId, setCityId] = useState('hoian')
  const [destMode, setDestMode] = useState('curated') // 'curated' | 'custom'
  const [duration, setDuration] = useState(2)
  const [startDate, setStartDate] = useState(() => dateInputValue(1))
  const [budget, setBudget] = useState(1500000)
  const [people, setPeople] = useState(2)
  // What the party can spend on one night's room; hotels are searched and
  // grouped against this, not against the daily budget of one person.
  const [prefs, setPrefs] = useState(['seafood', 'coffee'])
  const [transport, setTransport] = useState('bike')
  const [originId, setOriginId] = useState('')
  const [days, setDays] = useState(null)
  const [hotels, setHotels] = useState([])
  const [hotelStatus, setHotelStatus] = useState('idle') // idle | searching | ready | no-key | empty | error
  const [selectedHotelId, setSelectedHotelId] = useState(null)
  const [tripStyle, setTripStyle] = useState('self') // 'self' | 'tour'
  const [selectedTours, setSelectedTours] = useState([])
  const [itineraryTours, setItineraryTours] = useState([])
  const [authOpen, setAuthOpen] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [itineraryCandidates, setItineraryCandidates] = useState([])
  const [catalogResult, setCatalogResult] = useState(null)
  const [showMap, setShowMap] = useState(false)
  const [activeMapDay, setActiveMapDay] = useState(0)

  const [customCityName, setCustomCityName] = useState('')
  const [citySearchStatus, setCitySearchStatus] = useState('idle') // idle | searching | results | no-key | empty | error
  const [cityCandidates, setCityCandidates] = useState([])
  const [selectedCandidateIds, setSelectedCandidateIds] = useState(new Set())
  const [confirmedCustomPlaces, setConfirmedCustomPlaces] = useState(null)
  const [customCity, setCustomCity] = useState(null)

  const [quickText, setQuickText] = useState('')
  const [quickStatus, setQuickStatus] = useState('idle') // idle | parsing | no-key | error
  const [quickNotice, setQuickNotice] = useState(null)

  const [saveTripStatus, setSaveTripStatus] = useState('idle') // idle | saving | saved | error
  const [savedTripId, setSavedTripId] = useState(null)
  const [shareStatus, setShareStatus] = useState('idle') // idle | sharing | copied | shared | error
  const [liveTripStatus, setLiveTripStatus] = useState('idle') // idle | starting | error

  /**
   * Back to the first step for a new itinerary. What the traveller entered —
   * destination, dates, budget, party, tastes — is kept so a second plan is a
   * tweak rather than a retype; everything produced for the previous plan is
   * cleared, including its saved/shared status, which otherwise carried over
   * and showed "Đã lưu" on a plan that had never been saved.
   */
  function startOver() {
    setStep(0)
    setDays(null)
    setHotels([])
    setHotelStatus('idle')
    setSelectedHotelId(null)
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
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // The nav's "Tạo lịch trình" button points at this same page. Clicked from
  // here, a plain link did nothing at all, so it sends a fresh token in the
  // navigation state and the planner starts over when it sees a new one.
  const location = useLocation()
  const startOverToken = location.state?.startOver
  useEffect(() => {
    if (startOverToken) startOver()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startOverToken])

  // Arriving from a tour's own page (/tour/:id): the destination, the dates and
  // the tour are already chosen, so the planner opens on "dates & budget" for
  // the traveller to check them and carries on from there.
  // Arriving from the assistant's chat with a trip request: the request is
  // written into "Điền tự động" and read straight away.
  const assistantRequest = location.state?.assistantRequest
  // Each request is read once, even when an effect runs twice (React's development mode).
  const readAssistantRequest = useRef(null)
  useEffect(() => {
    if (!assistantRequest?.text || readAssistantRequest.current === assistantRequest.at) return
    readAssistantRequest.current = assistantRequest.at
    startOver()
    setQuickText(assistantRequest.text)
    runQuickFill(assistantRequest.text)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assistantRequest])

  const planTour = location.state?.planTour
  useEffect(() => {
    if (!planTour) return
    setDestMode('curated')
    setCityId(planTour.cityId)
    setStartDate(planTour.startDate)
    setDuration(Math.min(14, Math.max(1, planTour.duration)))
    setTripStyle('tour')
    setSelectedTours([planTour.tour])
    setDays(null)
    setStep(1)
  }, [planTour])

  const city = destMode === 'custom' ? customCity : getCity(cityId)
  const tripTours = city && tripStyle === 'tour'
    ? toursForTrip(selectedTours, { names: destinationNames(city, destMode === 'curated' ? cityId : null), startDate, duration }).onTrip
    : []
  const tourCostPerPerson = budget - budgetAfterTours(budget, tripTours)
  const nightlyBudget = nightlyRoomBudget({ budgetPerPerson: budgetAfterTours(budget, tripTours), people, duration })
  const weatherLocation = useMemo(() => destinationWeatherLocation(
    destMode === 'curated' ? cityId : null,
    destMode === 'custom' ? (confirmedCustomPlaces ?? cityCandidates) : [],
  ), [cityCandidates, cityId, confirmedCustomPlaces, destMode])

  useEffect(() => {
    if (hasMapsKey) void loadMapStyle({ lightweight: true }).catch(() => null)
  }, [])

  function selectCuratedCity(id) {
    setDestMode('curated')
    setCityId(id)
    setCitySearchStatus('idle')
    setCityCandidates([])
  }

  async function runCitySearch(name) {
    if (!name) return
    setCitySearchStatus('searching')
    try {
      const [live, stored] = await Promise.all([
        searchCityPlaces(name).catch(() => null),
        loadPlannerCatalog({ destinationName: name }),
      ])
      const results = live === null && !stored.places.length ? null : plannerPool(live ?? [], stored.places)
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
      setCitySearchStatus('error')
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
    setQuickStatus('parsing')
    setQuickNotice(null)
    try {
      const parsed = await parseTripRequestText(text)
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
      setQuickStatus('error')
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
    destMode === 'curated' ? Boolean(cityId) : citySearchStatus === 'results' && selectedCandidateIds.size > 0

  function confirmDestinationAndAdvance() {
    if (destMode === 'custom') {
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
    setStep((s) => Math.min(s + 1, 5))
  }
  function goBack() {
    setStep((s) => Math.max(s - 1, 0))
  }

  async function runHotelSearch() {
    setSelectedHotelId(null)
    setHotelStatus('searching')
    try {
      // Hotelbeds prices per occupancy, so the party size decides which rates
      // come back at all — a room for four is not the same tariff as for two.
      // The budget is one traveller's for the whole trip, so what a night can
      // cost is that spread across the days; the party size never divides it.
      // Partner properties near the destination come too: a homestay no
      // search finds still reaches travellers planning a trip nearby.
      let searchFailed = false
      const [results, partners] = await Promise.all([
        searchHotelsForCity({ cityName: city.name.vi, nightlyBudget, adults: people }).catch(() => { searchFailed = true; return [] }),
        partnerHotelsNear(weatherLocation, TRIP_PARTNER_RADIUS_KM),
      ])
      const found = results ?? []
      const extra = partners.filter((p) => !found.some((hotel) => hotel.id === p.id))
      if (searchFailed && !extra.length) {
        setHotelStatus('error')
        return
      }
      if (results === null && !extra.length) {
        setHotelStatus('no-key')
        return
      }
      if (!found.length && !extra.length) {
        setHotelStatus('empty')
        return
      }
      setHotels(await withBookable([...extra, ...found]))
      setHotelStatus('ready')
    } catch {
      setHotelStatus('error')
    }
  }

  function confirmTripStyleAndAdvance() {
    runHotelSearch()
    goNext()
  }

  async function handleGenerate() {
    if (!user) { openLogin(lang === 'vi' ? 'Đăng nhập để tạo lịch trình của bạn. Các lựa chọn đang điền được giữ lại.' : 'Sign in to generate your trip. Your selections will be preserved.'); return }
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
    } finally { setGenerating(false) }
  }

  async function handleExportExcel() {
    if (!user) { openLogin(lang === 'vi' ? 'Đăng nhập để xuất lịch trình' : 'Sign in to export your itinerary'); return }
    const { exportItineraryToExcel } = await import('../lib/exportItinerary.js')
    exportItineraryToExcel({ city, days, hotels, tours: itineraryTours, startDate, people, budget, transport, lang })
  }

  function handleExportPdf() {
    if (!user) { openLogin(lang === 'vi' ? 'Đăng nhập để xuất lịch trình' : 'Sign in to export your itinerary'); return }
    window.print()
  }

  async function persistTrip(isPublic) {
    const id = await saveItinerary({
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
      hotels: hotels.map((hotel) => ({ ...hotel, selected: hotel.id === selectedHotelId })),
      tours: itineraryTours,
      isPublic,
    })
    setSavedTripId(id)
    return id
  }

  async function handleSaveTrip() {
    if (!user) return
    setSaveTripStatus('saving')
    try {
      await persistTrip(false)
      setSaveTripStatus('saved')
      toast.success({ vi: 'Đã lưu lịch trình vào Chuyến đi của tôi.', en: 'Trip saved to My trips.' })
    } catch {
      setSaveTripStatus('error')
    }
  }

  async function handleShare() {
    if (!user) return
    setShareStatus('sharing')
    try {
      const id = savedTripId ?? (await persistTrip(true))
      if (savedTripId) await setItineraryPublic(id, true)
      setSaveTripStatus('saved')
      const url = `${window.location.origin}/trip/${id}`
      const result = await shareOrCopyLink(url, { title: c.shareTripTitle(city.name[lang]), text: c.shareTripText })
      if (result === 'shared') setShareStatus('shared')
      else if (result === 'copied') setShareStatus('copied')
      else if (result === 'cancelled') setShareStatus('idle')
      else setShareStatus('error')
    } catch {
      setShareStatus('error')
    }
  }

  async function handleStartLiveTrip() {
    if (!user) return
    setLiveTripStatus('starting')
    try {
      const id = savedTripId ?? (await persistTrip(false))
      const room = await createLiveTrip(id)
      setSaveTripStatus('saved')
      navigate(`/live/${id}?room=${encodeURIComponent(room.token)}`)
    } catch {
      setLiveTripStatus('error')
    }
  }

  return (
    <div className="max-w-[1180px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <motion.div initial="hidden" animate="show" variants={staggerContainer(0.08)} className="no-print max-w-[700px] mb-10">
        <motion.span variants={fadeUp} className="eyebrow eyebrow-tick">
          {c.eyebrow}
        </motion.span>
        <motion.h1 variants={fadeUp} className="text-3xl md:text-4xl font-bold leading-[1.15] mt-3">{c.title}</motion.h1>
      </motion.div>

      <div className="no-print">
        <StepProgress steps={c.steps} current={step} />
      </div>

      {quickNotice && step > 0 && step < 5 && <div className="mb-6 rounded-xl border border-herb/40 bg-herb/5 px-4 py-3"><QuickNotice notice={quickNotice} c={c} /></div>}

      <StepWrap key={step}>
        {step === 0 && (
          <>
            <div className="mb-8 rounded-xl border-[1.5px] border-dashed border-line-strong p-4 sm:p-5">
              <label className="font-utility text-xs font-bold uppercase tracking-wide text-chili flex items-center gap-1.5 mb-2">
                <Sparkle size={14} weight="fill" /> {c.quickTitle}
              </label>
              <form onSubmit={handleQuickFill} className="flex gap-2 flex-col sm:flex-row">
                <input
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder={c.quickPlaceholder}
                  className="flex-1 min-w-0 rounded-full border-[1.5px] border-line-strong px-4 py-2.5 text-md outline-none focus:border-chili"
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

            <h2 className="text-xl font-bold mb-5">{c.stepCity}</h2>
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3">
              {CITIES.map((ci) => (
                <button
                  key={ci.id}
                  onClick={() => selectCuratedCity(ci.id)}
                  className={`rounded-xl overflow-hidden border-2 transition-colors text-left ${destMode === 'curated' && cityId === ci.id ? 'border-chili' : 'border-transparent'}`}
                >
                  {ci.image ? (
                    <img src={ci.image} alt={ci.name[lang]} loading="lazy" className="h-[100px] w-full object-cover" />
                  ) : (
                    <CityPattern pattern={ci.pattern} accent={ci.accent} className="h-[100px]" />
                  )}
                  <div className="bg-surface p-3">
                    <div className="font-bold text-md">{ci.name[lang]}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-8 pt-6 border-t border-dashed border-line">
              <label className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint block mb-2">{c.orOther}</label>
              <form onSubmit={handleSearchDestination} className="flex gap-2 max-w-[480px]">
                <input
                  value={customCityName}
                  onChange={(e) => setCustomCityName(e.target.value)}
                  placeholder={c.otherPlaceholder}
                  className="flex-1 min-w-0 rounded-full border-[1.5px] border-line-strong px-4 py-2.5 text-md outline-none focus:border-chili"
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

            <NavRow onNext={confirmDestinationAndAdvance} nextLabel={c.next} nextDisabled={!canAdvanceFromCity} />
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="text-xl font-bold mb-5">{c.stepTime}</h2>
            <div className="flex flex-col gap-7 max-w-[520px]">
              <div>
                <label htmlFor="trip-start-date" className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint block mb-2">{c.startDate}</label>
                <input
                  id="trip-start-date"
                  type="date"
                  min={dateInputValue(0)}
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="w-full rounded-xl border-[1.5px] border-line-strong bg-surface px-4 py-3 font-utility text-md outline-none transition-colors focus:border-chili"
                />
              </div>
              <div>
                <label htmlFor="trip-origin" className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint block mb-2">{c.origin}</label>
                <select
                  id="trip-origin"
                  value={originId}
                  onChange={(event) => setOriginId(event.target.value)}
                  className="w-full rounded-xl border-[1.5px] border-line-strong bg-surface px-4 py-3 font-utility text-md outline-none transition-colors focus:border-chili"
                >
                  <option value="">{c.originNone}</option>
                  {ORIGINS.map((origin) => <option key={origin.id} value={origin.id}>{origin.name[lang]}</option>)}
                </select>
                <p className="mt-1.5 text-sm text-ink-muted">{c.originHint}</p>
              </div>
              <div>
                <label className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint block mb-2">{c.duration}</label>
                <div className="flex items-center gap-4">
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
                <label className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint block mb-2">
                  {c.budget}: <span className="text-chili tabular">{formatVnd(budget)}</span>
                </label>
                <input
                  type="range"
                  min={500000}
                  max={15000000}
                  step={250000}
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="w-full accent-[var(--chili)]"
                />
              </div>

              <div>
                <label className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint block mb-2">{c.people}</label>
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setPeople((p) => Math.max(1, p - 1))}
                    aria-label="Giảm số người"
                    className="w-11 h-11 rounded-full border-[1.5px] border-line-strong flex items-center justify-center hover:border-chili"
                  >
                    <Minus size={16} />
                  </button>
                  <span className="font-display font-bold text-xl w-12 text-center tabular">{people}</span>
                  <button
                    onClick={() => setPeople((p) => Math.min(8, p + 1))}
                    aria-label="Tăng số người"
                    className="w-11 h-11 rounded-full border-[1.5px] border-line-strong flex items-center justify-center hover:border-chili"
                  >
                    <Plus size={16} />
                  </button>
                  <span className="text-ink-muted">{people === 1 ? c.people1 : c.peopleN}</span>
                </div>
              </div>
            </div>
            <div className="mt-7 max-w-[820px]">
              <TripWeatherAdvice
                cityId={destMode === 'curated' ? cityId : null}
                location={weatherLocation}
                startDate={startDate}
                duration={duration}
                lang={lang}
              />
            </div>
            <NavRow onBack={goBack} onNext={goNext} backLabel={c.back} nextLabel={c.next} />
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-xl font-bold mb-2">{c.stepTour}</h2>
            <p className="text-md text-ink-muted mb-5 max-w-[60ch]">{c.tourHint}</p>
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
              lang={lang}
            />
            <NavRow onBack={goBack} onNext={confirmTripStyleAndAdvance} backLabel={c.back} nextLabel={c.next} />
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-xl font-bold mb-2">{c.stepHotel}</h2>
            <p className="text-md text-ink-muted mb-3 max-w-[52ch]">{c.hotelHint}</p>
            <p className="mb-5 max-w-[60ch] rounded-xl bg-paper-2 px-4 py-3 text-sm text-ink-muted">
              {c.roomBudget(`${nightlyBudget.toLocaleString('vi-VN')}đ`, Math.round(LODGING_SHARE * 100), people, Math.max(1, duration - 1))}
              {tourCostPerPerson > 0 && ` ${c.roomBudgetAfterTour(`${tourCostPerPerson.toLocaleString('vi-VN')}đ`)}`}
            </p>

            {hotelStatus === 'ready' && (
              <p className="mb-5 max-w-[70ch] text-sm text-ink-muted">{c.bookableCount(hotels.filter((hotel) => hotel.bookable).length, hotels.length)}</p>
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
                  // Within a price group, hotels bookable on FoodTrip come first.
                  const group = [...groupHotelsByBudgetTier(hotels, nightlyBudget)[key]].sort((a, b) => Number(Boolean(b.bookable)) - Number(Boolean(a.bookable)))
                  if (!group.length) return null
                  return (
                    <div key={key}>
                      <div className="font-utility text-xs font-bold uppercase tracking-wide text-chili mb-3">{label}</div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {group.map((hotel) => (
                          <HotelCard
                            key={hotel.id}
                            hotel={hotel}
                            cityName={city.name.vi}
                            selected={selectedHotelId === hotel.id}
                            onSelect={() => setSelectedHotelId(selectedHotelId === hotel.id ? null : hotel.id)}
                            stay={stayForTrip({ startDate, duration, people })}
                          />
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <NavRow onBack={goBack} onNext={goNext} backLabel={c.back} nextLabel={selectedHotelId ? c.nextWithHotel : c.skipHotel} />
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

            <label className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint block mb-2">{c.transport}</label>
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
            <section className="mt-8" aria-labelledby="arrival-tickets-title">
              <h2 id="arrival-tickets-title" className="mb-2 text-xl font-bold">{c.arrivalTickets}</h2>
              <p className="mb-4 max-w-[70ch] text-sm text-ink-muted">{c.arrivalHint}</p>
              <GettingThere
                originId={originId}
                onOriginChange={setOriginId}
                cityId={destMode === 'curated' ? cityId : null}
                cityName={city.name[lang]}
                location={weatherLocation}
                startDate={startDate}
                duration={duration}
                people={people}
                lang={lang}
              />
            </section>
            <NavRow onBack={goBack} onNext={handleGenerate} backLabel={c.back} nextLabel={c.generate} nextLoading={generating} />
          </>
        )}

        {step === 5 && (
          <>
            {generating || !days ? (
              <div className="flex flex-col items-center gap-4 py-20 text-center">
                <motion.div
                  className="w-10 h-10 rounded-full border-[3px] border-line-strong border-t-chili"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
                />
                <p className="text-ink-muted text-md max-w-[40ch]">{c.generating}</p>
              </div>
            ) : (
              <>
                <div className="no-print text-center mb-8">
                  <h2 className="text-2xl font-bold mb-2">{c.resultTitle(city.name[lang])}</h2>
                  <p className="text-ink-muted">{c.resultSub}</p>
                  {catalogResult && <p className="mt-2 text-sm text-ink-muted">{catalogResult.status === 'error'
                    ? (lang === 'vi' ? 'Chưa tải được quán đã lưu. Lịch trình lần này dùng dữ liệu mẫu và tìm kiếm hiện có; bạn có thể tạo lại để thử tải danh sách đã lưu.' : 'Saved places could not be loaded. This itinerary uses available sample and search data; regenerate to retry.')
                    : (lang === 'vi' ? `Đã xét ${itineraryCandidates.filter((p) => p.inCatalog).length} địa điểm đã lưu trong danh sách gợi ý cho điểm đến này, cùng các địa điểm có sẵn khác.` : `Considered ${itineraryCandidates.filter((p) => p.inCatalog).length} saved places for this destination alongside the other available candidates.`)}</p>}
                </div>
                <GettingThere
                  originId={originId}
                  onOriginChange={setOriginId}
                  cityId={destMode === 'curated' ? cityId : null}
                  cityName={city.name[lang]}
                  location={weatherLocation}
                  startDate={startDate}
                  duration={duration}
                  people={people}
                  lang={lang}
                />
                <ItineraryTicket
                  city={city}
                  days={days}
                  hotels={hotels}
                  selectedHotelId={selectedHotelId}
                  tours={itineraryTours}
                  startDate={startDate}
                  people={people}
                  budget={budget}
                  transport={transport}
                  preferredTags={prefs}
                  animate="mount"
                  editable
                  onDaysChange={setDays}
                  candidatePlaces={itineraryCandidates}
                  cityId={destMode === 'curated' ? cityId : null}
                />
                <div className="no-print flex justify-center gap-3 mt-8 flex-wrap">
                  {user && (
                    <button
                      onClick={handleStartLiveTrip}
                      disabled={liveTripStatus === 'starting'}
                      className="inline-flex items-center gap-2 rounded-full bg-herb px-6 py-[14px] font-utility text-md font-semibold text-herb-ink shadow-soft transition-shadow hover:shadow-lifted disabled:opacity-70"
                    >
                      <PlayCircle size={18} weight="fill" />
                      {liveTripStatus === 'starting' ? c.startLiveTripStarting : c.startLiveTrip}
                    </button>
                  )}
                  <button
                    onClick={() => setShowMap((v) => !v)}
                    className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow"
                  >
                    <MapTrifold size={16} /> {showMap ? c.hideMap : c.showMap}
                  </button>
                  {user && (
                    <button
                      onClick={handleSaveTrip}
                      disabled={saveTripStatus === 'saving' || saveTripStatus === 'saved'}
                      className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors disabled:opacity-70"
                    >
                      <BookmarkSimple size={16} weight={saveTripStatus === 'saved' ? 'fill' : 'regular'} />
                      {saveTripStatus === 'saved' ? c.saveTripSaved : c.saveTrip}
                    </button>
                  )}
                  {user && (
                    <button
                      onClick={handleShare}
                      disabled={shareStatus === 'sharing'}
                      className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors disabled:opacity-70"
                    >
                      {shareStatus === 'copied' || shareStatus === 'shared' ? <Check size={16} /> : <ShareNetwork size={16} />}
                      {shareStatus === 'copied' ? c.shareTripCopied : shareStatus === 'shared' ? c.shareTripShared : c.shareTrip}
                    </button>
                  )}
                  <button
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors"
                  >
                    <FileXls size={16} /> {c.exportExcel}
                  </button>
                  <button
                    onClick={handleExportPdf}
                    className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors"
                  >
                    <FilePdf size={16} /> {c.exportPdf}
                  </button>
                  <button
                    onClick={startOver}
                    className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[14px] rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors"
                  >
                    <ArrowCounterClockwise size={16} /> {c.restart}
                  </button>
                </div>
                {!user && <p className="no-print text-center text-sm text-ink-faint mt-3">{c.saveTripLoginHint}</p>}
                {itineraryTours.length > 0 && (
                  <TourReservePanel
                    key={itineraryTours.map((tour) => tour.id).join()}
                    tours={itineraryTours}
                    people={people}
                    user={user}
                    onLogin={() => setAuthOpen(true)}
                    lang={lang}
                  />
                )}
                {saveTripStatus === 'error' && <p className="no-print text-center text-sm text-chili mt-3">{c.saveTripError}</p>}
                {shareStatus === 'error' && <p className="no-print text-center text-sm text-chili mt-3">{c.shareTripError}</p>}
                {liveTripStatus === 'error' && <p className="no-print text-center text-sm text-chili mt-3">{c.startLiveTripError}</p>}
                {showMap && (
                  <div className="no-print mt-6 max-w-[880px] mx-auto">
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
  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, ease: easeOut }}
    >
      {children}
    </motion.div>
  )
}

function NavRow({ onBack, onNext, backLabel, nextLabel, nextLoading = false, nextDisabled = false }) {
  return (
    <div className="flex items-center justify-between mt-8">
      {onBack ? (
        <button onClick={onBack} className="inline-flex items-center gap-2 font-utility font-semibold text-md text-ink-muted hover:text-chili transition-colors">
          <ArrowLeft size={16} /> {backLabel}
        </button>
      ) : <span />}
      <button
        onClick={onNext}
        disabled={nextLoading || nextDisabled}
        className="inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[13px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted active:scale-[0.97] transition-all disabled:opacity-60"
      >
        {nextLabel} <ArrowRight size={16} />
      </button>
    </div>
  )
}

function StepProgress({ steps, current }) {
  const { lang } = useLanguage()
  return (
    <div className="mb-10" aria-label={lang === 'vi' ? 'Tiến trình' : 'Progress'}>
      <div className="mb-3 flex items-baseline justify-between gap-3 sm:hidden">
        <span className="font-utility text-xs font-bold text-chili">{steps[current]}</span>
        <span className="font-utility text-2xs font-semibold text-ink-faint tabular">{current + 1} / {steps.length}</span>
      </div>
      <div className="flex items-center gap-2">
      {steps.map((label, i) => (
        <div key={label} className="flex items-center gap-2 flex-1">
          <div className="flex flex-col gap-2 w-full">
            <div className="h-[3px] rounded-full bg-line overflow-hidden">
              <motion.div
                className="h-full bg-chili rounded-full"
                initial={false}
                animate={{ width: i <= current ? '100%' : '0%' }}
                transition={{ duration: 0.4, ease: easeOut }}
              />
            </div>
            <span className={`font-utility text-2xs font-semibold hidden sm:block ${i <= current ? 'text-chili' : 'text-ink-faint'}`}>
              {label}
            </span>
          </div>
        </div>
      ))}
      </div>
    </div>
  )
}
