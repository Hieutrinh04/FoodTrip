import { useAuth } from '../../auth/AuthContext.jsx'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { useBusResource } from '../../hooks/useBusResource.js'
import { flightDate, flightError, flightMoney, myDemoFlightTickets } from '../../lib/flights.js'
import { Link } from 'react-router-dom'
import Spinner from '../ui/Spinner.jsx'

export default function MyFlightTickets() {
  const { user } = useAuth()
  return user ? <Tickets key={user.id} /> : null
}
function Tickets() {
  const { lang } = useLanguage(), t = (vi, en) => lang === 'vi' ? vi : en
  const { data, error, refresh } = useBusResource(myDemoFlightTickets, 10000)
  return <section id="flights" className="mt-10 scroll-mt-24">
    <h2 className="text-2xl font-bold">{t('Vé máy bay Demo', 'Demo flight tickets')}</h2>
    <p className="mt-2 text-sm text-ink-muted">{t('Chỉ là vé thử nghiệm; không dùng để làm thủ tục bay hoặc lên máy bay.', 'Test bookings only; not valid for airline check-in or boarding.')}</p>
    {error && <div role="alert" className="mt-3 rounded-xl border border-line p-4">{flightError(error, lang)} <button type="button" onClick={refresh} className="ml-2 text-chili underline">{t('Thử lại', 'Retry')}</button></div>}
    {!data && !error && <Spinner label="…" />}
    {data?.length === 0 && <p className="mt-3">{t('Chưa có vé máy bay Demo.', 'No Demo flight tickets yet.')} <Link className="text-chili underline" to="/tickets?type=flight">{t('Tìm chuyến bay Demo', 'Find Demo flights')}</Link></p>}
    <ul className="mt-4 grid gap-3">{data?.map(k => <li key={k.id}><Link to={`/flights/ticket/${k.id}`} className="block rounded-2xl border border-line bg-surface p-4 shadow-soft hover:border-chili">
      <p className="font-bold">{k.legs[0].origin} → {k.legs[0].destination}{k.legs.length > 1 ? ' ↔' : ''} · Demo</p>
      <p className="mt-1 text-sm">{flightDate(k.legs[0].departs_at, lang)} · {t('Trạng thái', 'Status')}: {({ held: t('Đang giữ chỗ', 'Held'), confirmed: t('Đã xác nhận Demo', 'Demo confirmed'), cancelled: t('Đã huỷ', 'Cancelled'), expired: t('Hết hạn', 'Expired') })[k.status]} · {flightMoney(k.total_price)}</p>
      {k.legs.map((leg,i)=><p key={leg.id} className="mt-1 break-words text-sm text-ink-muted">{i===0?t('Lượt đi','Outbound'):t('Lượt về','Return')}: {leg.origin} → {leg.destination} · {flightDate(leg.departs_at,lang)} · {t('Ghế','Seats')} {leg.seats.join(', ')}</p>)}
      {k.refund_status==='pending'&&<p className="text-sm">{t('Chờ hoàn tiền thật','Real-money refund pending')}: {flightMoney(k.refund_amount)}</p>}
      {k.transfer_total!=null&&<p className="text-sm">{t('Mức thanh toán thử','Test payment')}: {flightMoney(k.transfer_total)}</p>}
      {k.payment_status === 'refunded' && <p className="text-sm text-herb">{k.payment_mode==='bank_demo'?t('Đã ghi nhận hoàn tiền','Refund recorded'):t('Đã hoàn tiền Demo', 'Demo funds refunded')}: {flightMoney(k.refund_amount)}</p>}
    </Link></li>)}</ul>
  </section>
}
