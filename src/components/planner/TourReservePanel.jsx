import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, Compass, Warning } from '@phosphor-icons/react'
import { tourRpc, tourError, tourMoney, vnTime } from '../../lib/tours.js'
import { childAgeLabel, partyPrice, pricingOf } from '../../lib/tourPricing.js'
import { profileOf } from '../../lib/profile.js'

const C = {
  vi: {
    title: 'Giữ chỗ tour trong lịch trình',
    hint: 'Gửi yêu cầu để đơn vị tổ chức giữ chỗ cho nhóm bạn. Bạn chỉ thanh toán sau khi đơn vị xác nhận chỗ, bằng chuyển khoản QR trong mục Đặt chỗ của tôi. Họ tên và số điện thoại được gửi cho đơn vị tổ chức.',
    login: 'Đăng nhập để giữ chỗ',
    name: 'Họ tên người đặt', phone: 'Số điện thoại', seats: 'Số người',
    adults: 'Người lớn', children: 'Trẻ em', infants: 'Em bé (miễn phí)', singles: 'Phòng đơn', lodging: 'Hạng lưu trú',
    total: (amount) => `Tổng giá báo: ${amount} — chưa thanh toán`,
    submit: 'Gửi yêu cầu giữ chỗ', sending: 'Đang gửi…',
    done: 'Đã gửi yêu cầu — chờ đơn vị xác nhận.',
    view: 'Xem trong "Đặt chỗ của tôi"',
  },
  en: {
    title: 'Reserve the tours in this itinerary',
    hint: "Send a request so the operator holds seats for your group. You pay only after the operator confirms, by QR transfer in My bookings. Your name and phone go to the operator.",
    login: 'Sign in to reserve',
    name: 'Name', phone: 'Phone', seats: 'People',
    adults: 'Adults', children: 'Children', infants: 'Infants (free)', singles: 'Single rooms', lodging: 'Lodging',
    total: (amount) => `Quoted total: ${amount} — not paid`,
    submit: 'Send reservation request', sending: 'Sending…',
    done: 'Request sent — waiting for the operator to confirm.',
    view: 'See it in "My bookings"',
  },
}

/**
 * Seats for the tours the traveller put in their itinerary. One request per
 * departure; each keeps its own retry key so a double click or a network
 * retry never books twice.
 */
export default function TourReservePanel({ tours, people, user, onLogin, lang, title }) {
  const c = C[lang]
  const [form, setForm] = useState(() => ({ ...profileOf(user), adults: people, children: 0, infants: 0, singles: 0 }))
  // Lodging standard per tour (index into its options), the first by default.
  const [lodging, setLodging] = useState(() => Object.fromEntries(tours.map((tour) => [tour.id, pricingOf(tour).lodgingOptions.length ? 0 : null])))
  const [keys, setKeys] = useState(() => Object.fromEntries(tours.map((tour) => [tour.id, crypto.randomUUID()])))
  const [results, setResults] = useState({}) // id → 'done' | error text
  const [busy, setBusy] = useState(false)

  const party = (tour) => ({ adults: form.adults, children: form.children, infants: form.infants, lodging: lodging[tour.id], singleRooms: pricingOf(tour).lodgingOptions.length ? form.singles : 0 })
  const quote = (tour) => partyPrice(tour.price, pricingOf(tour), party(tour))
  const pending = tours.filter((tour) => results[tour.id] !== 'done')
  const anyChildRate = tours.some((tour) => pricingOf(tour).childPct != null)
  const anyLodging = tours.some((tour) => pricingOf(tour).lodgingOptions.length)
  const quotes = pending.map(quote)
  const problem = quotes.find((q) => q.error)?.error

  function update(field, value) {
    setForm((old) => ({ ...old, [field]: value }))
    // A changed request is a new request, not a retry of the old one.
    setKeys(Object.fromEntries(tours.map((tour) => [tour.id, crypto.randomUUID()])))
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    for (const tour of pending) {
      try {
        const q = quote(tour)
        if (q.error) throw Object.assign(new Error(q.error), { code: q.error })
        const p = party(tour)
        await tourRpc('tour_reserve_party', {
          p_departure: tour.id, p_adults: q.adults, p_children: q.children, p_infants: q.infants, p_lodging: p.lodging,
          p_single_rooms: q.singleRooms, p_name: form.name.trim(), p_phone: form.phone.trim(),
          p_key: keys[tour.id] ?? crypto.randomUUID(), p_expected_price: q.total,
        })
        setResults((old) => ({ ...old, [tour.id]: 'done' }))
      } catch (e) {
        setResults((old) => ({ ...old, [tour.id]: tourError(e, lang) }))
      }
    }
    setBusy(false)
  }

  return (
    <section className="no-print mx-auto mt-8 max-w-[880px] rounded-[16px] border border-line-strong bg-surface p-5 shadow-soft">
      <h3 className="flex items-center gap-2 text-lg font-bold"><Compass size={20} className="text-herb" />{title ?? c.title}</h3>
      <p className="mt-1 text-sm text-ink-muted">{c.hint}</p>

      <ul className="mt-4 flex flex-col gap-2">
        {tours.map((tour) => (
          <li key={tour.id} className="rounded-lg border border-line px-3.5 py-2.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{tour.title}</span>
              <span className="tabular text-ink-muted">
                {new Date(tour.starts_at).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })} · {vnTime(tour.starts_at)}–{vnTime(tour.ends_at)}
              </span>
            </div>
            <div className="text-ink-faint">{tour.operator_name} · {tourMoney(tour.price)}{lang === 'vi' ? '/người lớn' : '/adult'}</div>
            {pricingOf(tour).lodgingOptions.length > 0 && results[tour.id] !== 'done' && (
              <label className="mt-2 block text-sm">{c.lodging}
                <select value={lodging[tour.id] ?? 0} onChange={(e) => { setLodging((old) => ({ ...old, [tour.id]: Number(e.target.value) })); setKeys((old) => ({ ...old, [tour.id]: crypto.randomUUID() })) }} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2">
                  {pricingOf(tour).lodgingOptions.map((o, i) => <option key={o.name} value={i}>{o.name}{Number(o.extra) ? ` (+${tourMoney(o.extra)}/${lang === 'vi' ? 'người' : 'person'})` : ''}</option>)}
                </select>
              </label>
            )}
            {results[tour.id] !== 'done' && !quote(tour).error && (
              <div className="mt-1 text-xs text-ink-muted tabular">
                {[`${quote(tour).adults} × ${tourMoney(quote(tour).adultUnit)}`,
                  quote(tour).children > 0 && `${quote(tour).children} × ${tourMoney(quote(tour).childUnit)}`,
                  quote(tour).singleRooms > 0 && `${quote(tour).singleRooms} × ${tourMoney(quote(tour).singleUnit)} ${lang === 'vi' ? 'phòng đơn' : 'single'}`,
                ].filter(Boolean).join(' + ')} = <span className="font-semibold text-ink">{tourMoney(quote(tour).total)}</span>
              </div>
            )}
            {results[tour.id] === 'done' && <p role="status" className="mt-1 flex items-center gap-1 text-herb"><CheckCircle size={14} weight="fill" />{c.done}</p>}
            {results[tour.id] && results[tour.id] !== 'done' && <p role="alert" className="mt-1 flex items-start gap-1 text-chili"><Warning size={14} className="mt-0.5 shrink-0" />{results[tour.id]}</p>}
          </li>
        ))}
      </ul>

      {!user ? (
        <button type="button" onClick={onLogin} className="mt-4 rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink">{c.login}</button>
      ) : pending.length === 0 ? (
        <Link to="/bookings#tours" className="mt-4 inline-block font-utility text-sm font-semibold text-chili hover:underline">{c.view} →</Link>
      ) : (
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">{c.name}
            <input required minLength={2} maxLength={150} value={form.name} onChange={(e) => update('name', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
          </label>
          <label className="text-sm">{c.phone}
            <input required type="tel" minLength={8} maxLength={30} value={form.phone} onChange={(e) => update('phone', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
          </label>
          <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
            <label className="text-sm">{anyChildRate ? c.adults : c.seats}
              <input required type="number" min={1} max={20} value={form.adults} onChange={(e) => update('adults', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
            </label>
            {anyChildRate && (
              <label className="text-sm">{c.children}{childAgeLabel(pricingOf(tours.find((tour) => pricingOf(tour).childPct != null)), lang) ? ` (${childAgeLabel(pricingOf(tours.find((tour) => pricingOf(tour).childPct != null)), lang)})` : ''}
                <input type="number" min={0} max={19} value={form.children} onChange={(e) => update('children', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
              </label>
            )}
            {anyChildRate && (
              <label className="text-sm">{c.infants}
                <input type="number" min={0} max={10} value={form.infants} onChange={(e) => update('infants', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
              </label>
            )}
            {anyLodging && (
              <label className="text-sm">{c.singles}
                <input type="number" min={0} max={20} value={form.singles} onChange={(e) => update('singles', e.target.value)} className="mt-1 block w-full rounded-lg border border-line-strong bg-paper px-3 py-2" />
              </label>
            )}
          </div>
          {problem && <p role="alert" className="text-sm text-chili sm:col-span-2">{tourError({ code: problem }, lang)}</p>}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button disabled={busy || Boolean(problem)} className="rounded-full bg-chili px-5 py-2.5 font-utility text-sm font-semibold text-chili-ink disabled:opacity-60">{busy ? c.sending : c.submit}</button>
            {!problem && <span className="text-sm font-semibold tabular">{c.total(tourMoney(quotes.reduce((sum, q) => sum + q.total, 0)))}</span>}
          </div>
        </form>
      )}
    </section>
  )
}
