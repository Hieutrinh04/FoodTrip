import { BookingPrice, BookingSchedule, BookingSection, BookingStatus, BookingTitle, listGrid, ticketCard } from './BookingList.jsx'
import {serviceDisplayName} from '../../lib/serviceDisplayName.js'
import { Link } from 'react-router-dom'
import { TICKET_STATUS, busMoney, myBusTickets, myBusRoundtrips } from '../../lib/bus.js'
import { SimulationBadge } from '../bus/BusSimulationNotice.jsx'
import { useBusResource } from '../../hooks/useBusResource.js'
import Spinner from '../ui/Spinner.jsx'

const C = {
  vi: { title: 'Vé xe khách', empty: 'Chưa có vé xe nào.', find: 'Tìm vé xe', seats: 'Ghế', open: 'Xem vé', loading: 'Đang tải vé xe…', error: 'Chưa tải được vé xe. Vé đã đặt vẫn được lưu; kiểm tra kết nối rồi thử lại.', retry: 'Thử lại' },
  en: { title: 'Bus tickets', empty: 'No bus tickets yet.', find: 'Find a bus', seats: 'Seats', open: 'Open ticket', loading: 'Loading bus tickets…', error: 'Could not load bus tickets. Your bookings are still saved; check your connection and retry.', retry: 'Retry' },
}
async function loadHistory() {
  const [singles, groups] = await Promise.all([myBusTickets(), myBusRoundtrips()])
  return [...singles.filter(k => !k.roundtrip_id), ...groups.map(g => ({ ...g.tickets[0], ...g, trip: g.tickets[0].trip, seats: g.tickets[0].seats, grouped: true }))].sort((a,b) => Date.parse(b.created_at)-Date.parse(a.created_at))
}

/** Keep ticket history visible through refresh errors and returning from another tab. */
export default function MyBusTickets({ lang = 'vi' }) {
  const c = C[lang]
  const { data: tickets, error, refresh } = useBusResource(loadHistory, 10000)
  return (
    <BookingSection id="bus" kind="bus" title={c.title} count={tickets?.length}>
      {error && <div role="alert" className="mt-4 rounded-xl border border-lantern/40 bg-lantern/10 p-4 text-sm"><p>{c.error}</p><button type="button" onClick={refresh} className="mt-3 rounded-full border border-line-strong px-4 py-2 font-semibold">{c.retry}</button></div>}
      {!tickets && !error && <div className="mt-4"><Spinner label={c.loading} /></div>}
      {tickets && (tickets.length === 0 ? (
        <p className="mt-3 text-ink-muted">{c.empty} <Link to="/tickets?type=bus" className="font-semibold text-chili">{c.find} →</Link></p>
      ) : (
        <ul className={listGrid}>
          {tickets.map((k) => (
            <li key={k.id}>
              <Link to={k.grouped ? `/bus/roundtrip/ticket/${k.id}` : `/bus/ticket/${k.id}`} className={ticketCard}>
                <BookingTitle title={<>{k.trip.route.from_name} {k.grouped ? '↔' : '→'} {k.trip.route.to_name}</>}>
                  <BookingStatus state={k.status}>{TICKET_STATUS[k.status]?.[lang] ?? k.status}</BookingStatus>
                </BookingTitle>
                {k.is_simulated && <div><SimulationBadge lang={lang} /></div>}
                {(k.grouped ? k.tickets : [k]).map((leg, i) => (
                  <BookingSchedule key={leg.id} start={leg.trip.departs_at} lang={lang}
                    label={k.grouped && (i === 0 ? (lang === 'vi' ? 'Lượt đi' : 'Outbound') : (lang === 'vi' ? 'Lượt về' : 'Return'))}>
                    {serviceDisplayName(leg.trip.operator.name, lang)} · {c.seats} {leg.seats.join(', ')}
                  </BookingSchedule>
                ))}
                <BookingPrice amount={busMoney(k.total_price)} lang={lang} ticket />
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </BookingSection>
  )
}
