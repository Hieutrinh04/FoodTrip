import { Link } from 'react-router-dom'
import { ArrowRight, Bus } from '@phosphor-icons/react'
import { TICKET_STATUS, busDate, busMoney, busTime, myBusTickets, myBusRoundtrips } from '../../lib/bus.js'
import { SimulationBadge } from '../bus/BusSimulationNotice.jsx'
import { useBusResource } from '../../hooks/useBusResource.js'
import Spinner from '../ui/Spinner.jsx'

const C = {
  vi: { title: 'Vé xe khách', empty: 'Chưa có vé xe nào.', find: 'Tìm vé xe', seats: 'Ghế', open: 'Xem vé', loading: 'Đang tải vé xe…', error: 'Chưa tải được vé xe. Vé đã đặt vẫn được lưu; kiểm tra kết nối rồi thử lại.', retry: 'Thử lại' },
  en: { title: 'Bus tickets', empty: 'No bus tickets yet.', find: 'Find a bus', seats: 'Seats', open: 'Open ticket', loading: 'Loading bus tickets…', error: 'Could not load bus tickets. Your bookings are still saved; check your connection and retry.', retry: 'Retry' },
}
const TONE = { confirmed: 'bg-herb/15 text-herb', boarded: 'bg-herb/15 text-herb', held: 'bg-lantern/20 text-lantern' }

async function loadHistory() {
  const [singles, groups] = await Promise.all([myBusTickets(), myBusRoundtrips()])
  return [...singles.filter(k => !k.roundtrip_id), ...groups.map(g => ({ ...g.tickets[0], ...g, trip: g.tickets[0].trip, seats: g.tickets[0].seats, grouped: true }))].sort((a,b) => Date.parse(b.created_at)-Date.parse(a.created_at))
}

/** Keep ticket history visible through refresh errors and returning from another tab. */
export default function MyBusTickets({ lang = 'vi' }) {
  const c = C[lang]
  const { data: tickets, error, refresh } = useBusResource(loadHistory, 10000)
  return (
    <section id="bus" className="mt-14 scroll-mt-24">
      <h2 className="flex items-center gap-2 text-2xl font-bold"><Bus size={22} className="text-herb" />{c.title}</h2>
      {error && <div role="alert" className="mt-4 rounded-xl border border-lantern/40 bg-lantern/10 p-4 text-sm"><p>{c.error}</p><button type="button" onClick={refresh} className="mt-3 rounded-full border border-line-strong px-4 py-2 font-semibold">{c.retry}</button></div>}
      {!tickets && !error && <div className="mt-4"><Spinner label={c.loading} /></div>}
      {tickets && (tickets.length === 0 ? (
        <p className="mt-3 text-ink-muted">{c.empty} <Link to="/tickets?type=bus" className="font-semibold text-chili">{c.find} →</Link></p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {tickets.map((k) => (
            <li key={k.id}>
              <Link to={k.grouped ? `/bus/roundtrip/ticket/${k.id}` : `/bus/ticket/${k.id}`} className="grid gap-2 rounded-2xl border border-line bg-surface p-4 shadow-soft transition-colors hover:border-chili sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-bold">{k.trip.route.from_name} <ArrowRight size={14} /> {k.trip.route.to_name}
                    <span className={`rounded-full px-2.5 py-0.5 font-utility text-2xs font-bold ${TONE[k.status] ?? 'bg-paper-2 text-ink-muted'}`}>{TICKET_STATUS[k.status]?.[lang]}</span></p>
                  <p className="text-sm text-ink-muted">{busDate(k.trip.departs_at, lang)} · {busTime(k.trip.departs_at, lang)} · {k.trip.operator.name} · {c.seats} {k.seats.join(', ')}</p>
                  {k.grouped && <p className="mt-1 text-sm text-ink-muted">{lang === 'vi' ? 'Khứ hồi · Lượt về' : 'Round trip · Return'}: {busDate(k.tickets[1].trip.departs_at,lang)} · {busTime(k.tickets[1].trip.departs_at,lang)} · {k.tickets[1].trip.operator.name} · {c.seats} {k.tickets[1].seats.join(', ')}</p>}
                  {k.is_simulated && <div className="mt-2"><SimulationBadge lang={lang} /></div>}
                </div>
                <span className="font-utility font-bold text-chili">{busMoney(k.total_price)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </section>
  )
}
