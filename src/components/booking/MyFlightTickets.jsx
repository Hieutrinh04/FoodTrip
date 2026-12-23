import { BookingPrice, BookingSchedule, BookingSection, BookingStatus, BookingTitle, listGrid, ticketCard } from './BookingList.jsx'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { useBusResource } from '../../hooks/useBusResource.js'
import { flightError, flightMoney, myDemoFlightTickets } from '../../lib/flights.js'
import { Link } from 'react-router-dom'
import Spinner from '../ui/Spinner.jsx'

export default function MyFlightTickets() {
  const { user } = useAuth()
  return user ? <Tickets key={user.id} /> : null
}
function Tickets() {
  const { lang } = useLanguage(), t = (vi, en) => lang === 'vi' ? vi : en
  const { data, error, refresh } = useBusResource(myDemoFlightTickets, 10000)
  return <BookingSection id="flights" kind="flight" title={t('Vé máy bay', 'Flight tickets')} count={data?.length}
    hint={t('Chỉ là vé thử nghiệm; không dùng để làm thủ tục bay hoặc lên máy bay.', 'Test bookings only; not valid for airline check-in or boarding.')}>
    {error && <div role="alert" className="mt-3 rounded-xl border border-line p-4">{flightError(error, lang)} <button type="button" onClick={refresh} className="ml-2 text-chili underline">{t('Thử lại', 'Retry')}</button></div>}
    {!data && !error && <Spinner label="…" />}
    {data?.length === 0 && <p className="text-ink-muted">{t("Chưa có vé máy bay.", "No flight tickets yet.")} <Link className="font-semibold text-chili hover:underline" to="/tickets?type=flight">{t("Tìm chuyến bay", "Find flights")} →</Link></p>}
    <ul className={listGrid}>{data?.map(k => <li key={k.id}>
      <Link to={`/flights/ticket/${k.id}`} className={ticketCard}>
        <BookingTitle title={<>{k.legs[0].origin} {k.legs.length > 1 ? '↔' : '→'} {k.legs[0].destination}</>}>
          <BookingStatus state={k.status}>{({ held: t('Đang giữ chỗ', 'Held'), confirmed: t("Đã xác nhận mô phỏng", "Confirmed simulation"), cancelled: t('Đã huỷ', 'Cancelled'), expired: t('Hết hạn', 'Expired') })[k.status]}</BookingStatus>
        </BookingTitle>
        {k.status !== 'confirmed' && <span className="self-start rounded-full bg-lantern/15 px-2.5 py-1 text-xs font-semibold">{t('Mô phỏng','Simulation')}</span>}
        {k.legs.map((leg, i) => (
          <BookingSchedule key={leg.id} start={leg.departs_at} lang={lang} label={i === 0 ? t('Lượt đi','Outbound') : t('Lượt về','Return')}>
            {leg.number && leg.number + ' · '}{leg.origin} → {leg.destination} · {t('Ghế','Seats')} {leg.seats.join(', ')}
          </BookingSchedule>
        ))}
        {k.refund_status==='pending'&&<p className="text-sm">{t('Chờ hoàn tiền thật','Real-money refund pending')}: {flightMoney(k.refund_amount)}</p>}
        {k.transfer_total!=null&&<p className="text-sm">{t('Mức thanh toán thử','Test payment')}: {flightMoney(k.transfer_total)}</p>}
        {k.payment_status === 'refunded' && <p className="text-sm text-herb">{k.payment_mode==='bank_demo'?t('Đã ghi nhận hoàn tiền','Refund recorded'):t("Đã hoàn tiền mô phỏng", "simulated funds refunded")}: {flightMoney(k.refund_amount)}</p>}
        <BookingPrice amount={flightMoney(k.total_price)} lang={lang} ticket />
      </Link>
    </li>)}</ul>
  </BookingSection>
}
