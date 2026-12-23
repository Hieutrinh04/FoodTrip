// Search fields only, never passenger names, phones, tickets or auth tokens.
// sessionStorage is scoped to this browser tab and is cleared when it closes.
const memory = {}
const airportStops = { HAN: 'hanoi', SGN: 'ho-chi-minh-city', DAD: 'da-nang', CXR: 'nha-trang', DLI: 'da-lat', HUI: 'hue', PQC: 'phu-quoc', VCA: 'can-tho', HPH: 'hai-phong', VDO: 'ha-long', VII: 'vinh', VDH: 'dong-hoi', UIH: 'quy-nhon', BMV: 'buon-ma-thuot', DIN: 'dien-bien-phu', THD:'thanh-hoa',VCL:'tam-ky',TBB:'tuy-hoa',PXU:'pleiku',VKG:'rach-gia',CAH:'ca-mau',VCS:'con-dao-pier' }
const stopAirports = Object.fromEntries(Object.entries(airportStops).map(([airport, stop]) => [stop, airport]))
Object.assign(stopAirports, { 'hoi-an': 'DAD', sapa: 'HAN', 'ha-giang': 'HAN', 'ninh-binh': 'HAN', 'vung-tau': 'SGN', 'phan-thiet': 'SGN', 'cam-ranh':'CXR','dien-bien':'DIN' })
function clean(draft) {
  return Object.fromEntries(['from', 'to', 'date', 'back', 'people', 'operator'].filter(k => draft?.[k] != null).map(k => [k, String(draft[k])]))
}
export function rememberTransport(type, draft) {
  memory[type] = clean(draft)
  try { sessionStorage.setItem(`foodtrip-transport-${type}`, JSON.stringify(memory[type])) } catch { /* Search still works if storage is disabled. */ }
}
export function recallTransport(type) {
  let saved = memory[type]
  try { saved = JSON.parse(sessionStorage.getItem(`foodtrip-transport-${type}`)) || saved } catch { /* Tab memory remains available. */ }
  return clean(saved)
}
export function clearTransportSession() {
  for (const type of ['bus', 'flight']) {
    delete memory[type]
    try { sessionStorage.removeItem(`foodtrip-transport-${type}`) } catch { /* Clear memory even when storage is blocked. */ }
  }
}
export function transportLink(type, sourceType, source = {}) {
  const saved = recallTransport(type)
  const convert = type === 'flight' ? stopAirports : airportStops
  const mapped = sourceType === type ? clean(source) : { from: convert[source.from] || '', to: convert[source.to] || '', ...(source.back != null ? { back: source.back } : {}) }
  const planned = source.source === 'planner'
  const next = { ...mapped, ...(planned ? {} : clean(saved)), ...clean({ date: source.date, people: Math.min(type === 'flight' ? 9 : 10, Math.max(1, Number(source.people) || 1)) }) }
  if (planned) next.source = 'planner'
  if (next.back && next.date && next.back < next.date) next.back = next.date
  if (!next.from || !next.to || next.from === next.to) { delete next.from; delete next.to }
  return `/tickets?${new URLSearchParams({ type, ...next })}`
}
