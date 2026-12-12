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
export function transportLink(type, sourceType, source = {}) {
  let saved = memory[type]
  try { saved = JSON.parse(sessionStorage.getItem(`foodtrip-transport-${type}`)) || saved } catch { /* Use this tab's in-memory draft. */ }
  const convert = type === 'flight' ? stopAirports : airportStops
  const mapped = sourceType === type ? clean(source) : { from: convert[source.from] || '', to: convert[source.to] || '', ...(source.back != null ? { back: source.back } : {}) }
  const next = { ...mapped, ...clean(saved), ...clean({ date: source.date, people: Math.min(type === 'flight' ? 9 : 10, Math.max(1, Number(source.people) || 1)) }) }
  if (next.back && next.date && next.back < next.date) next.back = next.date
  if (!next.from || !next.to || next.from === next.to) { delete next.from; delete next.to }
  return `/tickets?${new URLSearchParams({ type, ...next })}`
}
