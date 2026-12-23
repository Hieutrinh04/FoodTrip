import { ArrowRight, Receipt } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { displaySummary, serviceDisplayName } from '../../lib/serviceDisplayName.js'
import { tripOrderLabel, tripServiceLabel } from '../../lib/tripOrderView.js'
import { tripMoney } from '../../lib/tripOrders.js'
import { BookingStatus, ServiceIcon } from './BookingList.jsx'

const names = {
  tour: ['Tour', 'Tour'], hotel: ['Khách sạn', 'Hotel'],
  bus: ['Vé xe', 'Bus'], flight: ['Vé máy bay', 'Flight'],
}

function OrderService({ item, lang }) {
  const vi = lang === 'vi'
  const name = names[item.kind]?.[vi ? 0 : 1] ?? (vi ? 'Dịch vụ' : 'Service')
  const summary = displaySummary(item, lang)
  const leg = item.kind === 'bus' && /^(Lượt đi|Lượt về|Outbound|Return) · /.exec(summary)
  const outbound = leg && ['Lượt đi', 'Outbound'].includes(leg[1])
  const details = (leg ? summary.slice(leg[0].length) : summary)
    .replace(/(^| · )(?:Ghế|Seats?) (?=\S)/g, vi ? '$1Ghế ' : '$1Seats ')
    .replace(/(\d+) (khách|guests?)$/, '$1 $2')
  const refunded = item.refund_status === 'completed' || item.payment_status === 'refunded'
  return <li className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 py-4 md:grid-cols-[auto_minmax(0,1fr)_auto_8rem] md:items-center">
    <ServiceIcon kind={item.kind} />
    <div>
      <p className="text-xs font-bold text-ink-muted">
        {name}
        {leg && <span className="ml-2 rounded-md bg-paper px-2 py-0.5 text-herb">
          {outbound ? (vi ? 'Lượt đi' : 'Outbound') : (vi ? 'Lượt về' : 'Return')}
        </span>}
      </p>
      <h3 className="mt-1 font-bold leading-snug">{serviceDisplayName(item.title,lang)}</h3>
      {details && details !== item.title && <p className="mt-1 text-sm leading-relaxed text-ink-muted">{details}</p>}
    </div>
    <div className="col-span-full flex flex-wrap items-center justify-between gap-2 md:contents">
      <BookingStatus state={item.status}>{tripServiceLabel(item.status, lang)}</BookingStatus>
      <strong className="tabular-nums md:text-right">{tripMoney(item.transfer_total)}</strong>
    </div>
    {item.refund_amount > 0 && <p className={'col-span-full rounded-lg px-3 py-2 text-sm font-semibold md:col-start-2 ' +
      (refunded ? 'bg-herb/10 text-herb' : 'bg-lantern/15 text-ink')}>
      {tripServiceLabel(refunded ? 'refunded' : 'refund_pending', lang)} · {tripMoney(item.refund_amount)}
    </p>}
  </li>
}

export default function SavedOrderCard({ order, lang }) {
  const vi = lang === 'vi'
  const items = order.items ?? []
  const summary = order.summary ?? {}
  return <section aria-labelledby={'order-' + order.id}
    className="mt-6 scroll-mt-24 overflow-hidden rounded-2xl border border-line bg-surface [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-herb/5 p-4 sm:px-6 sm:py-5">
      <h2 id={'order-' + order.id} className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
        <span className="flex min-w-0 items-center gap-2 text-lg font-bold">
          <Receipt className="shrink-0 text-herb" size={24} weight="duotone" aria-hidden />
          <span className="sr-only">{vi ? 'Mã đơn' : 'Order'}</span>{order.payment_code}
        </span>
        <BookingStatus state={summary.refund_pending > 0 ? 'pending' : order.state}>
          {tripOrderLabel(order,lang)}
        </BookingStatus>
      </h2>
      <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:gap-0">
        <span className="text-sm text-ink-muted">{vi ? 'Tổng đã thanh toán' : 'Total paid'}</span>
        <strong className="text-xl tabular-nums text-herb">{tripMoney(order.transfer_total)}</strong>
      </div>
    </div>
    <ul className="divide-y divide-line px-4 sm:px-6">
      {items.map((item, index) => <OrderService key={index} item={item} lang={lang} />)}
    </ul>
    <div className="flex flex-wrap items-center gap-3 border-t border-line p-4 sm:px-6">
      <span className="text-sm font-semibold text-ink-muted">{items.length} {vi ? 'dịch vụ' : items.length === 1 ? 'service' : 'services'}</span>
      <Link className="no-print inline-flex min-h-11 scroll-mb-24 w-full items-center justify-center gap-2 rounded-full bg-chili px-4 py-2 text-center text-sm font-bold text-chili-ink hover:shadow-soft sm:order-first sm:w-auto"
        to={'/checkout/order/' + order.id}>
        {vi ? 'Xem đơn và theo dõi huỷ hoàn' : 'View order and refunds'}<ArrowRight size={17} className="shrink-0" />
      </Link>
    </div>
  </section>
}
