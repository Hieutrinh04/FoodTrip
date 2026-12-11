import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AirplaneTilt, ArrowSquareOut, Bus, Info } from '@phosphor-icons/react'
import BusTicketDialog from './BusTicketDialog.jsx'
import { SimulationBadge } from '../bus/BusSimulationNotice.jsx'
import { ORIGINS, planGettingThere } from '../../lib/gettingThere.js'
import { busMoney, busTime, searchBusTrips } from '../../lib/bus.js'

const C = {
  vi: {
    title: (from, to) => `Đi từ ${from} đến ${to}`,
    ask: (to) => `Vé đi ${to}`,
    from: 'Đi từ', pick: 'Chọn nơi xuất phát',
    askHint: 'Chọn nơi bạn xuất phát để xem vé máy bay, xe khách, tàu.',
    noRoute: 'Nơi xuất phát ở gần điểm đến hoặc chưa có tuyến phù hợp. Bạn có thể đổi nơi xuất phát hoặc tìm vé xe riêng.',
    distance: (km) => `Khoảng ${km.toLocaleString('vi-VN')} km đường chim bay`,
    flight: 'Vé máy bay',
    flightRoute: (a, b) => `${a.iata} ${a.name.vi} → ${b.iata} ${b.name.vi}`,
    onward: (km) => `Sân bay cách điểm đến khoảng ${km} km, cần đi tiếp bằng xe.`,
    ground: 'Xe khách, tàu hoả, phà',
    groundNote: 'Lượt đi ngày khởi hành',
    nearbyStop: (name, km) => `Vé tới ${name}, cách điểm đến khoảng ${km} km.`,
    returnTrip: 'Chuyến về',
    roundTrip: (d, b) => (b && b !== d ? `Khứ hồi ${fmt(d)} – ${fmt(b)}` : `Ngày ${fmt(d)}`),
    suggested: 'Gợi ý',
    search: 'Tìm vé máy bay',
    findBus: 'Tìm vé xe trên FoodTrip',
    partner: (n, price, time) => `${n} chuyến của nhà xe đối tác FoodTrip, từ ${price}, sớm nhất ${time}. Chọn ghế và giữ chỗ ngay trên FoodTrip.`,
    pickSeat: 'Chọn ghế trên FoodTrip', otherOperators: 'Nhà xe khác (12Go)',
    note: 'Vé máy bay và vé 12Go: bạn so giá, đặt và thanh toán trên trang đối tác, đổi trả theo điều kiện của hãng. Vé của nhà xe đối tác FoodTrip được giữ chỗ và hoàn tiền theo chính sách hiển thị trên vé.',
  },
  en: {
    title: (from, to) => `From ${from} to ${to}`,
    ask: (to) => `Tickets to ${to}`,
    from: 'From', pick: 'Choose where you start',
    askHint: 'Choose where you set off from to see flights, buses and trains.',
    noRoute: 'Your starting point is nearby or no suitable route was found. Change the origin or search bus tickets separately.',
    distance: (km) => `About ${km.toLocaleString('en-US')} km as the crow flies`,
    flight: 'Flights',
    flightRoute: (a, b) => `${a.iata} ${a.name.en} → ${b.iata} ${b.name.en}`,
    onward: (km) => `The airport is about ${km} km from the destination; continue by road.`,
    ground: 'Bus, train, ferry',
    groundNote: 'Outbound on your start date',
    nearbyStop: (name, km) => `Tickets to ${name}, about ${km} km from the destination.`,
    returnTrip: 'Return trip',
    roundTrip: (d, b) => (b && b !== d ? `Round trip ${fmt(d)} – ${fmt(b)}` : `On ${fmt(d)}`),
    suggested: 'Suggested',
    search: 'Find flights',
    findBus: 'Find buses on FoodTrip',
    partner: (n, price, time) => `${n} departures by FoodTrip partner operators, from ${price}, earliest ${time}. Pick a seat and book here on FoodTrip.`,
    pickSeat: 'Pick a seat on FoodTrip', otherOperators: 'Other operators (12Go)',
    note: 'Flights and 12Go tickets are booked and paid on the partner site; changes and refunds follow the carrier’s rules. Tickets from FoodTrip partner operators are held and refunded as their ticket shows.',
  },
}

function fmt(iso) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

const linkClass = 'inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-utility text-sm font-semibold transition-colors'

/** Tickets to the destination and back, as prefilled searches on partner sites. */
export default function GettingThere({ originId, onOriginChange, cityId, cityName, location, startDate, duration, people, lang }) {
  const c = C[lang] ?? C.vi
  const [busDirection, setBusDirection] = useState(null) // null | 'out' | 'back'
  const plan = planGettingThere({ originId, destination: { cityId, name: cityName, location }, startDate, duration, people, lang })
  const groundLeg = plan?.options.find((o) => o.kind === 'ground')
  const groundKey = groundLeg ? `${groundLeg.fromStop.slug}|${groundLeg.toStop.slug}|${plan.depart}` : null
  const partnerTrips = usePartnerTrips(groundKey)
  const picker = onOriginChange && (
    <label className="flex items-center gap-2 font-utility text-sm">
      <span className="text-ink-muted">{c.from}</span>
      <select
        value={originId ?? ''}
        onChange={(event) => onOriginChange(event.target.value)}
        className="rounded-full border-[1.5px] border-line-strong bg-surface px-3 py-1.5 outline-none focus:border-chili"
      >
        <option value="">{c.pick}</option>
        {ORIGINS.map((o) => <option key={o.id} value={o.id}>{o.name[lang] ?? o.name.vi}</option>)}
      </select>
    </label>
  )
  if (!plan) {
    // Not chosen yet, but it can be: ask here instead of showing nothing.
    if (!picker || !location || !startDate) return null
    return (
      <section className="no-print mx-auto mb-8 flex max-w-[820px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-strong bg-surface p-4 shadow-soft sm:p-5" data-testid="getting-there">
        <div>
          <h3 className="font-bold">{c.ask(cityName)}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">{originId ? c.noRoute : c.askHint}</p>
          <Link to="/bus" target="_blank" rel="noopener noreferrer" className={`${linkClass} mt-3 bg-chili text-chili-ink`}>{c.findBus} <ArrowSquareOut size={14} /></Link>
        </div>
        {picker}
      </section>
    )
  }
  const flight = plan.options.find((o) => o.kind === 'flight')
  const ground = plan.options.find((o) => o.kind === 'ground')
  const external = { target: '_blank', rel: 'noopener noreferrer sponsored' }

  return (
    <section className="no-print mx-auto mb-8 max-w-[820px] rounded-2xl border border-line-strong bg-surface p-4 shadow-soft sm:p-5" data-testid="getting-there">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold">{c.title(plan.origin.name[lang] ?? plan.origin.name.vi, cityName)}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">{c.distance(plan.km)}</p>
        </div>
        {picker}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {flight && (
          <article className={`rounded-xl border p-3.5 ${plan.suggested === 'flight' ? 'border-chili bg-paper-2' : 'border-line'}`}>
            <p className="flex items-center gap-2 font-semibold">
              <AirplaneTilt size={18} className="text-chili" /> {c.flight}
              {plan.suggested === 'flight' && <span className="ml-auto rounded-full bg-chili px-2 py-0.5 font-utility text-xs font-bold text-chili-ink">{c.suggested}</span>}
            </p>
            <p className="mt-1.5 text-sm">{c.flightRoute(flight.from, flight.to)}</p>
            <p className="text-sm text-ink-muted">{c.roundTrip(plan.depart, plan.back)}</p>
            {flight.to.onwardKm > 40 && <p className="mt-1 text-sm text-ink-muted">{c.onward(flight.to.onwardKm)}</p>}
            <a href={flight.url} {...external} className={`${linkClass} mt-3 bg-chili text-chili-ink`}>
              {c.search} <ArrowSquareOut size={14} />
            </a>
          </article>
        )}
        {ground && (
          <article className={`rounded-xl border p-3.5 ${plan.suggested === 'ground' ? 'border-chili bg-paper-2' : 'border-line'}`}>
            <p className="flex items-center gap-2 font-semibold">
              <Bus size={18} className="text-chili" /> {c.ground}
              {plan.suggested === 'ground' && <span className="ml-auto rounded-full bg-chili px-2 py-0.5 font-utility text-xs font-bold text-chili-ink">{c.suggested}</span>}
            </p>
            <p className="mt-1.5 text-sm text-ink-muted">{c.groundNote} ({fmt(plan.depart)})</p>
            {ground.to && <p className="mt-1 text-sm text-ink-muted">{c.nearbyStop(ground.to.name, ground.to.onwardKm)}</p>}
            {partnerTrips.length > 0 && (
              <p className="mt-2 rounded-lg bg-herb/10 px-3 py-2 text-sm">{c.partner(partnerTrips.length, busMoney(Math.min(...partnerTrips.map((t) => t.price))), busTime(partnerTrips[0].departs_at, lang))}</p>
            )}
            {partnerTrips.some((t) => t.operator.is_simulated) && <div className="mt-2"><SimulationBadge lang={lang} /><p className="mt-1 text-sm text-ink-muted">{lang === 'vi' ? 'Có chuyến giả lập FoodTrip để thử đặt vé, không vận chuyển khách hoặc thu tiền thật.' : 'FoodTrip simulation departures are available for test bookings, with no passenger transport or real payment.'}</p></div>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to={`/bus?from=${ground.fromStop.slug}&to=${ground.toStop.slug}&date=${plan.depart}&people=${Math.min(10, people || 1)}`} target="_blank" rel="noopener noreferrer" className={`${linkClass} bg-chili text-chili-ink`}>
                {partnerTrips.length ? c.pickSeat : c.findBus} <ArrowSquareOut size={14} />
              </Link>
              <button type="button" onClick={() => setBusDirection('out')} className={`${linkClass} border-[1.5px] border-line-strong hover:border-chili`}>
                {c.otherOperators}
              </button>
              {ground.returnUrl && (
                <button type="button" onClick={() => setBusDirection('back')} className={`${linkClass} border-[1.5px] border-line-strong hover:border-chili`}>
                  {c.returnTrip} {fmt(plan.back)}
                </button>
              )}
            </div>
          </article>
        )}
      </div>
      {busDirection && ground && (
        <BusTicketDialog ground={ground} depart={plan.depart} back={plan.back} people={people} initialDirection={busDirection} lang={lang} onClose={() => setBusDirection(null)} />
      )}
      <p className="mt-3 flex items-start gap-2 text-xs text-ink-muted"><Info size={14} className="mt-0.5 shrink-0" /> {c.note}</p>
    </section>
  )
}

/** Departures FoodTrip's own partner operators run on the trip's bus leg; empty when none, or before the bus module is live. */
function usePartnerTrips(key) {
  const [found, setFound] = useState({ key: null, trips: [] })
  useEffect(() => {
    if (!key) return undefined
    let live = true
    const [from, to, date] = key.split('|')
    searchBusTrips(from, to, date).then((trips) => live && setFound({ key, trips: trips.filter((t) => t.seats_left > 0) })).catch(() => live && setFound({ key, trips: [] }))
    return () => { live = false }
  }, [key])
  return found.key === key ? found.trips : []
}
