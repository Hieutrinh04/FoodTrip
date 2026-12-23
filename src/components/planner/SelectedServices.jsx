import { ServiceIcon } from '../booking/BookingList.jsx'
import { Link } from 'react-router-dom'
import { useTripCart } from '../checkout/tripCartStore.js'
import { displaySummary, serviceDisplayName } from '../../lib/serviceDisplayName.js'
import { tripMoney } from '../../lib/tripOrders.js'

export default function SelectedServices({ lang, hotelOnly = false, onEditHotel, editingHotel = false }) {
  const cart = useTripCart()
  const vi = lang === 'vi'
  const labels = vi ? { hotel: 'Khách sạn', bus: 'Vé xe', flight: 'Vé máy bay' }
    : { hotel: 'Hotel', bus: 'Bus', flight: 'Flight' }
  const groups = new Map()
  for (const item of cart.items) {
    if (!labels[item.kind] || (hotelOnly && item.kind !== 'hotel')) continue
    const key = item.bundle ?? item.id
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  if (!groups.size) return null
  const title = vi ? 'Dịch vụ đã chọn' : 'Selected services'
  return <section aria-label={title} className="my-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
    <h3 className="text-lg font-bold">{title}</h3>
    {[...groups.values()].map(group => {
      const first = group[0]
      return <div key={first.id} className="mt-4 grid items-center gap-3 border-t border-line pt-4 lg:grid-cols-[1fr_auto]">
        <div className="flex min-w-0 items-start gap-3">
          <ServiceIcon kind={first.kind} />
          <div className="min-w-0 flex-1 break-words">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h4 className="font-bold">{labels[first.kind]}</h4>
              <strong className="text-lg tabular-nums text-herb">{tripMoney(group.reduce((sum, row) => sum + Number(row.total), 0))}</strong>
            </div>
            {group.map(item => <p key={item.id} className="mt-1 text-sm leading-relaxed text-ink-muted">{serviceDisplayName(item.title, lang)} · {displaySummary(item, lang)}</p>)}
          </div>
        </div>
        {!cart.pending && <div className="no-print flex flex-wrap items-center gap-2 lg:ml-4 text-sm font-semibold">
          {first.kind === 'hotel' && onEditHotel ? (
            <button type="button" onClick={onEditHotel} aria-expanded={editingHotel} className="min-h-11 rounded-full bg-chili/10 px-4 text-chili">
              {editingHotel ? (vi ? 'Giữ lựa chọn' : 'Keep selection') : (vi ? 'Sửa lựa chọn' : 'Edit selection')}
            </button>
          ) : <Link to={first.editHref} onClick={() => cart.startEdit(first.id)} className="inline-flex min-h-11 items-center rounded-full bg-chili/10 px-4 text-chili">
            {vi ? 'Sửa lựa chọn' : 'Edit selection'}
          </Link>}
          <button type="button" onClick={() => cart.remove(first.id)} className="min-h-11 rounded-full border border-line-strong px-4 hover:border-chili">
            {vi ? 'Bỏ chọn' : 'Remove'} {labels[first.kind].toLowerCase()}
          </button>
        </div>}
      </div>
    })}
  </section>
}
