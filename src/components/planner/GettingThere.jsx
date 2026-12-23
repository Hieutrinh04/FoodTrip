import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ServiceIcon } from '../booking/BookingList.jsx'
import { CalendarBlank, ArrowRight, Info } from '@phosphor-icons/react'
import { SimulationBadge } from '../bus/BusSimulationNotice.jsx'
import { ORIGINS, planGettingThere } from '../../lib/gettingThere.js'
import { busMoney, busTime, searchBusTrips } from '../../lib/bus.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { resetPlannerTicketDraft } from '../../lib/plannerTicketDraft.js'

const C = {
  vi: {
    title: (from, to) => `Đi từ ${from} đến ${to}`,
    ask: (to) => `Vé đi ${to}`,
    from: 'Đi từ', pick: 'Không cần, tôi đã ở gần đó', changeOrigin: 'Đổi điểm đi', nearby: 'Bạn đã chọn đang ở gần điểm đến, không cần đặt vé liên tỉnh. Bạn có thể dùng phương tiện đi lại đã chọn ở trên.', savedOrigin: name => `Điểm đi đã lưu: ${name}.`,
    askHint: 'Chọn nơi bạn xuất phát để xem vé máy bay, xe khách, tàu.',
    noRoute: 'Điểm đi ở gần điểm đến hoặc chưa có tuyến liên tỉnh phù hợp. Chọn Đổi điểm đi nếu bạn muốn tìm cho hành trình khác.',
    distance: (km) => `Khoảng ${km.toLocaleString('vi-VN')} km đường chim bay`,
    flight: 'Vé máy bay',
    flightRoute: (a, b) => `${a.iata} ${a.name.vi} → ${b.iata} ${b.name.vi}`,
    onward: (km) => `Sân bay cách điểm đến khoảng ${km} km, cần đi tiếp bằng xe.`,
    ground: 'Xe khách FoodTrip',
    groundNote: 'Lượt đi ngày khởi hành',
    nearbyStop: (name, km) => `Vé tới ${name}, cách điểm đến khoảng ${km} km.`,
    returnTrip: 'Chuyến về',
    roundTrip: (d, b) => (b && b !== d ? `Khứ hồi ${fmt(d)} – ${fmt(b)}` : `Ngày ${fmt(d)}`),
    suggested: 'Gợi ý',
    search: "Tìm chuyến bay",
    findBus: 'Tìm vé xe trên FoodTrip',
    partner: (n, price, time) => `${n} chuyến của nhà xe đối tác FoodTrip, từ ${price}, sớm nhất ${time}. Lưu ghế vào giỏ chuyến đi.`,
    pickSeat: 'Chọn ghế trên FoodTrip',
    note: "Xe khách: chọn ghế và thanh toán trên FoodTrip theo chính sách nhà xe. Máy bay không xuất vé bay thật; kiểm tra số tiền trước khi thanh toán QR.",
  },
  en: {
    title: (from, to) => `From ${from} to ${to}`,
    ask: (to) => `Tickets to ${to}`,
    from: 'From', pick: 'Not needed, I am already nearby', changeOrigin: 'Change starting point', nearby: 'You selected that you are already nearby, so intercity tickets are not needed. Use your local transport choice above.', savedOrigin: name => `Saved starting point: ${name}.`,
    askHint: 'Choose where you set off from to see flights, buses and trains.',
    noRoute: 'The starting point is nearby or no suitable intercity route is available. Change the starting point to search for another journey.',
    distance: (km) => `About ${km.toLocaleString('en-US')} km as the crow flies`,
    flight: 'Flights',
    flightRoute: (a, b) => `${a.iata} ${a.name.en} → ${b.iata} ${b.name.en}`,
    onward: (km) => `The airport is about ${km} km from the destination; continue by road.`,
    ground: 'FoodTrip buses',
    groundNote: 'Outbound on your start date',
    nearbyStop: (name, km) => `Tickets to ${name}, about ${km} km from the destination.`,
    returnTrip: 'Return trip',
    roundTrip: (d, b) => (b && b !== d ? `Round trip ${fmt(d)} – ${fmt(b)}` : `On ${fmt(d)}`),
    suggested: 'Suggested',
    search: 'Find flights',
    findBus: 'Find buses on FoodTrip',
    partner: (n, price, time) => `${n} departures by FoodTrip partner operators, from ${price}, earliest ${time}. Pick a seat and book here on FoodTrip.`,
    pickSeat: 'Pick a seat on FoodTrip',
    note: "Buses: choose seats and pay on FoodTrip under operator policies. Flights do not issue airline tickets; check the amount before paying by QR.",
  },
}

function fmt(iso) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

const linkClass = 'inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-center text-sm font-semibold transition-colors'

/** Keep the planner's origin and dates through direct FoodTrip ticket searches. */
export default function GettingThere({ originId, onOriginChange, cityId, cityName, location, startDate, duration, people, lang }) {
  const { user } = useAuth()
  const openSearch = event => resetPlannerTicketDraft(user?.id, event.currentTarget.getAttribute('href'))
  const c = C[lang] ?? C.vi
  const plan = planGettingThere({ originId, destination: { cityId, name: cityName, location }, startDate, duration, people, lang })
  const groundLeg = plan?.options.find((o) => o.kind === 'ground')
  const groundKey = groundLeg ? `${groundLeg.fromStop.slug}|${groundLeg.toStop.slug}|${plan.depart}` : null
  const partnerTrips = usePartnerTrips(groundKey)
  const [editingOrigin, setEditingOrigin] = useState(false)
  const selectedOrigin = ORIGINS.find(origin => origin.id === originId)
  const picker = onOriginChange && (editingOrigin ? (
    <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
      <span className="text-ink-muted">{c.from}</span>
      <select
        value={originId ?? ''}
        onChange={(event) => { onOriginChange(event.target.value); setEditingOrigin(false) }}
        className="min-h-11 min-w-0 max-w-full rounded-xl border border-line-strong bg-surface px-3 py-1.5 outline-none focus:border-chili"
      >
        <option value="">{c.pick}</option>
        {ORIGINS.map((o) => <option key={o.id} value={o.id}>{o.name[lang] ?? o.name.vi}</option>)}
      </select>
    </label>
  ) : <button type="button" onClick={() => setEditingOrigin(true)} className="min-h-11 rounded-full border border-line-strong px-4 py-2 text-sm text-chili">{c.changeOrigin}</button>)
  if (!plan) {
    // The empty origin is an explicit nearby choice, shared with the budget step.
    if (!onOriginChange) return null
    return (
      <section className="no-print mx-auto mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5" data-testid="getting-there">
        <div>
          <h3 className="text-lg font-bold">{c.ask(cityName)}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">{selectedOrigin ? <>{c.savedOrigin(selectedOrigin.name[lang] ?? selectedOrigin.name.vi)} {c.noRoute}</> : c.nearby}</p>
        </div>
        {picker}
      </section>
    )
  }
  const flight = plan.options.find((o) => o.kind === 'flight')
  const ground = plan.options.find((o) => o.kind === 'ground')
  const flightPath = flight ? '/tickets?type=flight&' + new URLSearchParams({ from: flight.from.iata, to: flight.to.iata, date: plan.depart, ...(plan.back !== plan.depart ? { back: plan.back } : {}), people: String(Math.min(9, people || 1)), source: 'planner' }) : '/tickets?type=flight'

  return (
    <section className="no-print mx-auto mb-8 rounded-2xl border border-line bg-surface p-4 sm:p-5" data-testid="getting-there">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">{c.title(plan.origin.name[lang] ?? plan.origin.name.vi, cityName)}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">{c.distance(plan.km)}</p>
        </div>
        {picker}
      </div>

      <div className={'mt-4 grid gap-4' + (flight && ground ? ' sm:grid-cols-2' : '')}>
        {flight && <TransportOption kind="flight" title={c.flight}
          route={c.flightRoute(flight.from,flight.to)} dates={c.roundTrip(plan.depart,plan.back)}
          suggested={plan.suggested==='flight'?c.suggested:null} href={flightPath} action={c.search}
          returnHref={plan.back!==plan.depart?'/tickets?'+new URLSearchParams({type:'flight',from:flight.to.iata,to:flight.from.iata,date:plan.back,people:String(Math.min(9,people||1)),source:'planner'}):null}
          returnLabel={c.returnTrip+' '+fmt(plan.back)} onOpen={openSearch}>
          <p>{lang==='vi'?'Tìm chuyến, chọn ghế và đặt vé ngay trên FoodTrip. Chuyến bay mô phỏng, chưa xuất vé hãng.':'Find flights, choose seats and book on FoodTrip. Simulated flights do not issue airline tickets.'}</p>
          {flight.to.onwardKm>40&&<p className="mt-2">{c.onward(flight.to.onwardKm)}</p>}
        </TransportOption>}
        {ground && <TransportOption kind="bus" title={c.ground}
          route={ground.fromStop.name+' → '+ground.toStop.name} dates={c.roundTrip(plan.depart,plan.back)}
          suggested={plan.suggested==='ground'?c.suggested:null}
          href={'/tickets?'+new URLSearchParams({type:'bus',from:ground.fromStop.slug,to:ground.toStop.slug,date:plan.depart,...(plan.back!==plan.depart?{back:plan.back}:{}),people:String(Math.min(10,people||1)),source:'planner'})}
          action={c.findBus} returnHref={plan.back!==plan.depart?'/tickets?'+new URLSearchParams({type:'bus',from:ground.toStop.slug,to:ground.fromStop.slug,date:plan.back,people:String(Math.min(10,people||1)),source:'planner'}):null}
          returnLabel={c.returnTrip+' '+fmt(plan.back)} onOpen={openSearch}>
          <p>{partnerTrips.length?c.partner(partnerTrips.length,busMoney(Math.min(...partnerTrips.map(t=>t.price))),busTime(partnerTrips[0].departs_at,lang)):(lang==='vi'?'Tìm chuyến, chọn ghế và đặt vé ngay trên FoodTrip theo chính sách nhà xe.':'Find departures, choose seats and book on FoodTrip under operator policies.')}</p>
          {ground.to&&<p className="mt-2">{c.nearbyStop(ground.to.name,ground.to.onwardKm)}</p>}
          {partnerTrips.some(t=>t.operator.is_simulated)&&<div className="mt-2"><SimulationBadge lang={lang}/><p className="mt-1">{lang==='vi'?'Chuyến giả lập không vận chuyển khách hoặc thu tiền thật.':'Simulated departures do not provide transport or collect real payments.'}</p></div>}
        </TransportOption>}
      </div>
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

function TransportOption({kind,title,route,dates,suggested,href,action,returnHref,returnLabel,onOpen,children}){
 return <article data-testid={'transport-option-'+kind} className="flex min-w-0 flex-col rounded-2xl border border-line bg-paper/40 p-3 sm:p-4">
  <div className="flex min-h-8 items-center justify-between gap-2"><h4 className="flex items-center gap-2 font-bold"><ServiceIcon kind={kind} />{title}</h4>{suggested&&<span className="shrink-0 rounded-full bg-chili/10 px-2.5 py-1 text-xs font-bold text-chili">{suggested}</span>}</div>
  <div className="mt-3"><p className="font-semibold">{route}</p><p className="mt-1 flex items-center gap-2 text-sm text-ink-muted"><CalendarBlank size={17} aria-hidden />{dates}</p></div>
  <div className="mb-4 mt-3 flex-1 border-t border-line pt-3 text-sm leading-relaxed text-ink-muted">{children}</div>
  <div className="grid gap-2"><Link to={href} onClick={onOpen} className={linkClass+' min-h-11 w-full justify-center bg-chili text-chili-ink'}>{action}<ArrowRight size={16} className="shrink-0"/></Link>{returnHref&&<Link to={returnHref} onClick={onOpen} className={linkClass+' min-h-11 w-full justify-center border border-line-strong'}>{returnLabel}<ArrowRight size={16} className="shrink-0"/></Link>}</div>
 </article>
}
