// Getting to the destination: flight and bus/train/ferry searches on partner
// sites, prefilled from the itinerary. FoodTrip neither sells nor holds these
// tickets — the traveller books and pays on the partner's site. With an
// affiliate id configured (VITE_TRAVELPAYOUTS_MARKER, VITE_12GO_AFFILIATE_ID)
// the links carry it, so bookings made through them earn a commission.

/** Where travellers usually set off from. */
export const ORIGINS = [
  { id: 'hanoi', name: { vi: 'Hà Nội', en: 'Hanoi' }, lat: 21.0285, lng: 105.8542, aliases: ['ha noi','hanoi','hn','thu do'] },
  { id: 'hcmc', name: { vi: 'TP. Hồ Chí Minh', en: 'Ho Chi Minh City' }, lat: 10.8231, lng: 106.6297, aliases: ['ho chi minh','tp hcm','tphcm','hcm','sai gon','saigon','sg'] },
  { id: 'danang', name: { vi: 'Đà Nẵng', en: 'Da Nang' }, lat: 16.0544, lng: 108.2022, aliases: ['da nang','danang'] },
  { id: 'haiphong', name: { vi: 'Hải Phòng', en: 'Hai Phong' }, lat: 20.8449, lng: 106.6881, aliases: ['hai phong'] },
  { id: 'hue', name: { vi: 'Huế', en: 'Hue' }, lat: 16.4637, lng: 107.5909, aliases: ['hue'] },
  { id: 'cantho', name: { vi: 'Cần Thơ', en: 'Can Tho' }, lat: 10.0452, lng: 105.7469, aliases: ['can tho'] },
  { id: 'nhatrang', name: { vi: 'Nha Trang', en: 'Nha Trang' }, lat: 12.2388, lng: 109.1967, aliases: ['nha trang'] },
  { id: 'dalat', name: { vi: 'Đà Lạt', en: 'Da Lat' }, lat: 11.9404, lng: 108.4583, aliases: ['da lat','dalat'] },
  { id: 'vinh', name: { vi: 'Vinh', en: 'Vinh' }, lat: 18.6796, lng: 105.6813, aliases: ['vinh','nghe an'] },
  { id: 'quynhon', name: { vi: 'Quy Nhơn', en: 'Quy Nhon' }, lat: 13.782, lng: 109.2197, aliases: ['quy nhon'] },
  { id: 'buonmathuot', name: { vi: 'Buôn Ma Thuột', en: 'Buon Ma Thuot' }, lat: 12.6667, lng: 108.05, aliases: ['buon ma thuot','buon me thuot','bmt','dak lak'] },
  { id: 'vungtau', name: { vi: 'Vũng Tàu', en: 'Vung Tau' }, lat: 10.346, lng: 107.0843, aliases: ['vung tau'] },
]

function fold(text) {
  return String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

const ORIGIN_NAMES = ORIGINS.flatMap((o) => o.aliases.map((alias) => [alias, o.id])).sort((a, b) => b[0].length - a[0].length)

/**
 * Where the traveller sets off from, read from a request: "từ Hà Nội",
 * "xuất phát ở Sài Gòn", "bay từ HCM". Returns { originId, start, end } with
 * the span in the folded text (folding keeps positions, so it is the same
 * span in the original), or null. A bare city name is the destination, so
 * only a phrase introduced by "từ" or "xuất phát/khởi hành" counts.
 */
export function readTripOrigin(text) {
  const t = fold(text)
  const intro = /(?:\b(?:xuat phat|khoi hanh)(?:\s+(?:tu|o|tai))?|\btu)\s+(?:tp\.?\s*|thanh pho\s+)?/g
  for (const m of t.matchAll(intro)) {
    const at = m.index + m[0].length
    const hit = ORIGIN_NAMES.find(([alias]) => t.startsWith(alias, at) && !/[a-z0-9]/.test(t[at + alias.length] ?? ''))
    if (hit) return { originId: hit[1], start: m.index, end: at + hit[0].length }
  }
  return null
}

/** Airports with scheduled domestic flights. */
export const AIRPORTS = [
  { iata: 'HAN', name: { vi: 'Nội Bài', en: 'Noi Bai' }, lat: 21.2212, lng: 105.8072 },
  { iata: 'SGN', name: { vi: 'Tân Sơn Nhất', en: 'Tan Son Nhat' }, lat: 10.8188, lng: 106.6519 },
  { iata: 'DAD', name: { vi: 'Đà Nẵng', en: 'Da Nang' }, lat: 16.0439, lng: 108.1994 },
  { iata: 'CXR', name: { vi: 'Cam Ranh', en: 'Cam Ranh' }, lat: 11.9982, lng: 109.2194 },
  { iata: 'DLI', name: { vi: 'Liên Khương', en: 'Lien Khuong' }, lat: 11.75, lng: 108.3669 },
  { iata: 'HUI', name: { vi: 'Phú Bài', en: 'Phu Bai' }, lat: 16.4015, lng: 107.7026 },
  { iata: 'PQC', name: { vi: 'Phú Quốc', en: 'Phu Quoc' }, lat: 10.1698, lng: 103.9931 },
  { iata: 'VCA', name: { vi: 'Cần Thơ', en: 'Can Tho' }, lat: 10.0851, lng: 105.7119 },
  { iata: 'HPH', name: { vi: 'Cát Bi', en: 'Cat Bi' }, lat: 20.8194, lng: 106.7247 },
  { iata: 'VDO', name: { vi: 'Vân Đồn', en: 'Van Don' }, lat: 21.1178, lng: 107.4144 },
  { iata: 'VII', name: { vi: 'Vinh', en: 'Vinh' }, lat: 18.7376, lng: 105.6708 },
  { iata: 'THD', name: { vi: 'Thọ Xuân', en: 'Tho Xuan' }, lat: 19.9017, lng: 105.4678 },
  { iata: 'VDH', name: { vi: 'Đồng Hới', en: 'Dong Hoi' }, lat: 17.515, lng: 106.5906 },
  { iata: 'VCL', name: { vi: 'Chu Lai', en: 'Chu Lai' }, lat: 15.4033, lng: 108.7058 },
  { iata: 'UIH', name: { vi: 'Phù Cát', en: 'Phu Cat' }, lat: 13.955, lng: 109.0422 },
  { iata: 'TBB', name: { vi: 'Tuy Hoà', en: 'Tuy Hoa' }, lat: 13.0496, lng: 109.3339 },
  { iata: 'PXU', name: { vi: 'Pleiku', en: 'Pleiku' }, lat: 14.0045, lng: 108.0172 },
  { iata: 'BMV', name: { vi: 'Buôn Ma Thuột', en: 'Buon Ma Thuot' }, lat: 12.6683, lng: 108.12 },
  { iata: 'VKG', name: { vi: 'Rạch Giá', en: 'Rach Gia' }, lat: 9.9580, lng: 105.1324 },
  { iata: 'CAH', name: { vi: 'Cà Mau', en: 'Ca Mau' }, lat: 9.1777, lng: 105.1778 },
  { iata: 'VCS', name: { vi: 'Côn Đảo', en: 'Con Dao' }, lat: 8.7318, lng: 106.6329 },
  { iata: 'DIN', name: { vi: 'Điện Biên', en: 'Dien Bien' }, lat: 21.3975, lng: 103.0078 },
]

/**
 * The airport people actually fly into, where the nearest one as the crow
 * flies is the wrong answer (Điện Biên is closer to Sa Pa than Nội Bài, but
 * across the mountains).
 */
const GATEWAY_AIRPORT = { sapa: 'HAN', hagiang: 'HAN', halong: 'VDO', phanthiet: 'SGN', vungtau: 'SGN' }

/** 12Go's route slugs where they differ from a plain transliteration (checked on 12go.asia). */
const GROUND_SLUG = {
  hanoi: 'hanoi', hoian: 'hoi-an', danang: 'da-nang', hcmc: 'ho-chi-minh-city', dalat: 'da-lat', hue: 'hue',
  phuquoc: 'phu-quoc', nhatrang: 'nha-trang', ninhbinh: 'ninh-binh', cantho: 'can-tho', sapa: 'sapa',
  phanthiet: 'phan-thiet', halong: 'ha-long', haiphong: 'hai-phong', hagiang: 'ha-giang', quangbinh: 'dong-hoi',
  vinh: 'vinh', quynhon: 'quy-nhon', buonmathuot: 'buon-ma-thuot', vungtau: 'vung-tau',
}

/** Beyond this, the nearest airport is too far to count as "flying there". */
const MAX_AIRPORT_KM = 260
/** Closer than this, flying makes no sense. */
const MIN_FLIGHT_KM = 250
/** Closer than this, the traveller is already there. */
const SAME_PLACE_KM = 15
/** At or past this, a flight is the suggested way. */
const FLY_FROM_KM = 400

export function distanceKm(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function nearestAirport(point) {
  let best = null
  for (const airport of AIRPORTS) {
    const km = distanceKm(point, airport)
    if (!best || km < best.km) best = { ...airport, km }
  }
  return best && best.km <= MAX_AIRPORT_KM ? best : null
}

/**
 * Places 12Go has routes for, each slug checked on 12go.asia (a wrong slug is
 * a 404 there, so nothing is guessed). A destination outside this list is sent
 * to the nearest of these, and the card says which.
 */
export const GROUND_STOPS = [
  ['ha-tien', 'Hà Tiên', 10.383, 104.488],
  ['chau-doc', 'Châu Đốc', 10.705, 105.117],
  ['rach-gia', 'Rạch Giá', 10.012, 105.081],
  ['ca-mau', 'Cà Mau', 9.177, 105.150],
  ['soc-trang', 'Sóc Trăng', 9.603, 105.980],
  ['bac-lieu', 'Bạc Liêu', 9.285, 105.724],
  ['tra-vinh', 'Trà Vinh', 9.935, 106.345],
  ['vinh-long', 'Vĩnh Long', 10.254, 105.972],
  ['ben-tre', 'Bến Tre', 10.241, 106.376],
  ['my-tho', 'Mỹ Tho', 10.360, 106.360],
  ['long-xuyen', 'Long Xuyên', 10.386, 105.435],
  ['cao-lanh', 'Cao Lãnh', 10.460, 105.633],
  ['can-tho', 'Cần Thơ', 10.045, 105.747],
  ['phu-quoc', 'Phú Quốc', 10.290, 103.984],
  ['con-dao-pier', 'Côn Đảo', 8.683, 106.609],
  ['ho-chi-minh-city', 'TP. Hồ Chí Minh', 10.823, 106.630],
  ['tay-ninh', 'Tây Ninh', 11.310, 106.098],
  ['ba-ria', 'Bà Rịa', 10.496, 107.168],
  ['ho-tram', 'Hồ Tràm', 10.480, 107.420],
  ['vung-tau', 'Vũng Tàu', 10.346, 107.084],
  ['bao-loc', 'Bảo Lộc', 11.548, 107.807],
  ['gia-nghia', 'Gia Nghĩa', 12.004, 107.690],
  ['buon-ma-thuot', 'Buôn Ma Thuột', 12.667, 108.050],
  ['pleiku', 'Pleiku', 13.983, 108.000],
  ['kon-tum', 'Kon Tum', 14.350, 108.000],
  ['da-lat', 'Đà Lạt', 11.940, 108.458],
  ['phan-thiet', 'Phan Thiết', 10.929, 108.102],
  ['mui-ne', 'Mũi Né', 10.933, 108.287],
  ['phan-rang', 'Phan Rang', 11.565, 108.988],
  ['cam-ranh', 'Cam Ranh', 11.921, 109.159],
  ['nha-trang', 'Nha Trang', 12.239, 109.197],
  ['tuy-hoa', 'Tuy Hoà', 13.096, 109.300],
  ['quy-nhon', 'Quy Nhơn', 13.782, 109.220],
  ['quang-ngai', 'Quảng Ngãi', 15.120, 108.800],
  ['ly-son', 'Lý Sơn', 15.380, 109.120],
  ['tam-ky', 'Tam Kỳ', 15.573, 108.474],
  ['hoi-an', 'Hội An', 15.880, 108.338],
  ['da-nang', 'Đà Nẵng', 16.054, 108.202],
  ['hue', 'Huế', 16.464, 107.591],
  ['dong-ha', 'Đông Hà', 16.816, 107.100],
  ['quang-tri', 'Quảng Trị', 16.750, 107.190],
  ['dong-hoi', 'Đồng Hới', 17.468, 106.622],
  ['phong-nha', 'Phong Nha', 17.590, 106.283],
  ['ha-tinh', 'Hà Tĩnh', 18.343, 105.906],
  ['vinh', 'Vinh', 18.680, 105.681],
  ['thanh-hoa', 'Thanh Hoá', 19.807, 105.776],
  ['sam-son', 'Sầm Sơn', 19.735, 105.903],
  ['ninh-binh', 'Ninh Bình', 20.251, 105.975],
  ['tam-coc', 'Tam Cốc', 20.215, 105.937],
  ['nam-dinh', 'Nam Định', 20.420, 106.168],
  ['hai-phong', 'Hải Phòng', 20.845, 106.688],
  ['cat-ba', 'Cát Bà', 20.727, 107.048],
  ['ha-long', 'Hạ Long', 20.960, 107.043],
  ['mong-cai', 'Móng Cái', 21.524, 107.966],
  ['lang-son', 'Lạng Sơn', 21.853, 106.761],
  ['cao-bang', 'Cao Bằng', 22.666, 106.258],
  ['hanoi', 'Hà Nội', 21.028, 105.854],
  ['ha-giang', 'Hà Giang', 22.823, 104.984],
  ['dong-van', 'Đồng Văn', 23.278, 105.362],
  ['meo-vac', 'Mèo Vạc', 23.162, 105.408],
  ['lao-cai', 'Lào Cai', 22.486, 103.975],
  ['sapa', 'Sa Pa', 22.336, 103.844],
  ['bac-ha', 'Bắc Hà', 22.536, 104.290],
  ['mai-chau', 'Mai Châu', 20.664, 105.084],
  ['moc-chau', 'Mộc Châu', 20.849, 104.637],
  ['son-la', 'Sơn La', 21.327, 103.914],
  ['dien-bien-phu', 'Điện Biên Phủ', 21.386, 103.017],
].map(([slug, name, lat, lng]) => ({ slug, name, lat, lng }))

/** The nearest stop is the destination itself within this… */
const SAME_STOP_KM = 12
/** …and close enough to be "the bus station for it" within this. */
const MAX_STOP_KM = 90

/**
 * The 12Go place for a city: its known slug, or the nearest checked stop.
 * Returns { slug, name, km } — km 0 for the city itself — or null.
 */
export function groundStop(cityId, location) {
  const known = cityId && GROUND_SLUG[cityId] && GROUND_STOPS.find((stop) => stop.slug === GROUND_SLUG[cityId])
  if (known) return { ...known, km: 0 }
  if (!Number.isFinite(location?.lat) || !Number.isFinite(location?.lng)) return null
  let best = null
  for (const stop of GROUND_STOPS) {
    const km = distanceKm(location, stop)
    if (!best || km < best.km) best = { ...stop, km }
  }
  if (!best || best.km > MAX_STOP_KM) return null
  return { ...best, km: best.km <= SAME_STOP_KM ? 0 : Math.round(best.km) }
}

function addDays(isoDate, count) {
  const date = new Date(`${isoDate}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

const ddmm = (isoDate) => `${isoDate.slice(8, 10)}${isoDate.slice(5, 7)}`

function env(name) {
  try { return String(import.meta.env?.[name] ?? '').trim() } catch { return '' }
}

/** Aviasales round-trip search: /search/HAN2012PQC23122 = HAN→PQC 20/12, back 23/12, 2 adults. */
export function flightSearchUrl({ from, to, depart, back, people = 1, marker = env('VITE_TRAVELPAYOUTS_MARKER') }) {
  const adults = Math.min(9, Math.max(1, Math.round(people) || 1))
  const path = `${from}${ddmm(depart)}${to}${back ? ddmm(back) : ''}${adults}`
  const url = new URL(`https://www.aviasales.com/search/${path}`)
  if (marker) url.searchParams.set('marker', marker)
  return url.toString()
}

/** 12Go one-way search for buses, trains, vans and ferries. */
export function groundSearchUrl({ from, to, date, people = 1, lang = 'vi', affiliate = env('VITE_12GO_AFFILIATE_ID') }) {
  const url = new URL(`https://12go.asia/${lang === 'vi' ? 'vi' : 'en'}/travel/${from}/${to}`)
  if (date) url.searchParams.set('date', date)
  url.searchParams.set('people', String(Math.min(9, Math.max(1, Math.round(people) || 1))))
  if (affiliate) url.searchParams.set('z', affiliate)
  return url.toString()
}

/**
 * How to get from the traveller's home city to the destination and back.
 * `destination` is { cityId, name, location: {lat, lng} }. Returns null when
 * there is nothing to book: no origin chosen, no location, or already there.
 */
export function planGettingThere({ originId, destination, startDate, duration = 1, people = 1, lang = 'vi' }) {
  const origin = ORIGINS.find((o) => o.id === originId)
  const location = destination?.location
  if (!origin || !Number.isFinite(location?.lat) || !Number.isFinite(location?.lng) || !startDate) return null
  if (destination.cityId && destination.cityId === origin.id) return null
  const km = distanceKm(origin, location)
  if (km < SAME_PLACE_KM) return null

  const depart = startDate
  const back = addDays(startDate, Math.max(1, duration) - 1)
  const options = []

  const fromAirport = AIRPORTS.find((a) => a.iata === GATEWAY_AIRPORT[origin.id]) ?? nearestAirport(origin)
  const gateway = AIRPORTS.find((a) => a.iata === GATEWAY_AIRPORT[destination.cityId])
  const toAirport = gateway ? { ...gateway, km: distanceKm(location, gateway) } : nearestAirport(location)
  if (km >= MIN_FLIGHT_KM && fromAirport && toAirport && fromAirport.iata !== toAirport.iata) {
    options.push({
      kind: 'flight',
      from: fromAirport,
      to: { ...toAirport, onwardKm: Math.round(toAirport.km) },
      url: flightSearchUrl({ from: fromAirport.iata, to: toAirport.iata, depart, back: back !== depart ? back : null, people }),
    })
  }

  const fromStop = groundStop(origin.id, origin)
  const toStop = groundStop(destination.cityId, location)
  if (fromStop && toStop && fromStop.slug !== toStop.slug) {
    options.push({
      kind: 'ground',
      // Set when the tickets go to a nearby town rather than the destination itself.
      to: toStop.km ? { name: toStop.name, onwardKm: toStop.km } : null,
      fromStop: { slug: fromStop.slug, name: fromStop.name },
      toStop: { slug: toStop.slug, name: toStop.name, onwardKm: toStop.km },
      url: groundSearchUrl({ from: fromStop.slug, to: toStop.slug, date: depart, people, lang }),
      returnUrl: back ? groundSearchUrl({ from: toStop.slug, to: fromStop.slug, date: back, people, lang }) : null,
    })
  }
  if (!options.length) return null

  const suggested = km >= FLY_FROM_KM && options.some((o) => o.kind === 'flight') ? 'flight' : options.some((o) => o.kind === 'ground') ? 'ground' : 'flight'
  return { origin, km: Math.round(km), depart, back, options, suggested }
}

/** Opens 12Go beside FoodTrip, sized like a phone, so the itinerary stays in view. */
export function openBesideUs(url, win = globalThis.window) {
  const width = 520, height = Math.min(880, win.screen?.availHeight ?? 880)
  const left = Math.max(0, (win.screenX ?? 0) + (win.outerWidth ?? 1200) - width)
  const popup = win.open(url, 'foodtrip-12go', `popup=yes,width=${width},height=${height},left=${left},top=${win.screenY ?? 0}`)
  if (popup) {
    popup.opener = null
    popup.focus?.()
  }
  return Boolean(popup)
}
