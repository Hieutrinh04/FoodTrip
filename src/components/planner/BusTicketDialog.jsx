import { useEffect, useRef, useState } from 'react'
import { ArrowsLeftRight, ArrowSquareOut, Bus, Minus, Plus, X } from '@phosphor-icons/react'
import { groundSearchUrl, openBesideUs } from '../../lib/gettingThere.js'

const C = {
  vi: {
    title: 'Đặt vé xe khách, tàu, phà',
    outbound: 'Lượt đi', inbound: 'Lượt về',
    from: 'Điểm đi', to: 'Điểm đến', swap: 'Đổi chiều',
    date: 'Ngày đi', people: 'Số khách', fewer: 'Bớt một khách', more: 'Thêm một khách',
    nearby: (name, km) => `${name} cách điểm đến khoảng ${km} km, đi tiếp bằng xe hoặc taxi.`,
    summary: (from, to, date, n) => `${from} → ${to} · ${date} · ${n} khách`,
    search: 'Xem chuyến và đặt vé',
    newTab: 'Mở trong tab mới',
    note: 'Danh sách chuyến, chọn ghế và thanh toán mở ở cửa sổ 12Go bên cạnh. Vé do nhà xe và 12Go xuất, đổi trả theo điều kiện của họ; FoodTrip không giữ tiền vé.',
    close: 'Đóng',
  },
  en: {
    title: 'Book a bus, train or ferry',
    outbound: 'Outbound', inbound: 'Return',
    from: 'From', to: 'To', swap: 'Swap direction',
    date: 'Date', people: 'Passengers', fewer: 'One passenger fewer', more: 'One more passenger',
    nearby: (name, km) => `${name} is about ${km} km from the destination; continue by bus or taxi.`,
    summary: (from, to, date, n) => `${from} → ${to} · ${date} · ${n} passenger${n > 1 ? 's' : ''}`,
    search: 'See departures and book',
    newTab: 'Open in a new tab',
    note: 'Departures, seats and payment open in a 12Go window beside this one. Tickets are issued by the operator and 12Go, under their change and refund rules; FoodTrip does not hold the fare.',
    close: 'Close',
  },
}

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function showDate(iso, lang) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'numeric' })
}

/**
 * Picks the bus/train trip inside FoodTrip — direction, date, passengers —
 * and opens 12Go's departures for exactly that in a side window.
 */
export default function BusTicketDialog({ ground, depart, back, people: initialPeople = 1, initialDirection = 'out', lang, onClose }) {
  const c = C[lang] ?? C.vi
  const [direction, setDirection] = useState(initialDirection)
  const [dates, setDates] = useState({ out: depart, back: back ?? depart })
  const [people, setPeople] = useState(Math.min(9, Math.max(1, initialPeople || 1)))
  const firstField = useRef(null)
  useEffect(() => { firstField.current?.focus() }, [])

  const outbound = direction === 'out'
  const from = outbound ? ground.fromStop : ground.toStop
  const to = outbound ? ground.toStop : ground.fromStop
  const date = dates[direction]
  const url = groundSearchUrl({ from: from.slug, to: to.slug, date, people, lang })

  function search(event) {
    if (openBesideUs(url)) event.preventDefault()
    // Popup blocked: the link's own target="_blank" opens a tab instead.
  }

  const tab = (key, label) => (
    <button type="button" role="tab" aria-selected={direction === key} onClick={() => setDirection(key)}
      className={`flex-1 rounded-full px-3 py-1.5 font-utility text-sm font-semibold transition-colors ${direction === key ? 'bg-chili text-chili-ink' : 'text-ink-muted hover:text-ink'}`}>
      {label}
    </button>
  )

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="bus-ticket-title"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-[460px] rounded-t-2xl border border-line bg-surface p-5 shadow-lifted sm:rounded-2xl" data-testid="bus-ticket-dialog">
        <div className="flex items-center gap-2">
          <Bus size={20} className="text-chili" />
          <h2 id="bus-ticket-title" className="text-lg font-bold">{c.title}</h2>
          <button type="button" onClick={onClose} aria-label={c.close} className="ml-auto grid h-9 w-9 place-items-center rounded-full hover:bg-paper-2"><X size={18} /></button>
        </div>

        <div role="tablist" className="mt-4 flex gap-1 rounded-full border border-line-strong p-1">
          {tab('out', c.outbound)}
          {tab('back', c.inbound)}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <div className="min-w-0 flex-1 rounded-xl border border-line bg-paper-2 px-3.5 py-2.5">
            <p className="font-utility text-micro uppercase tracking-wide text-ink-faint">{c.from}</p>
            <p className="truncate font-semibold">{from.name}</p>
          </div>
          <button type="button" onClick={() => setDirection(outbound ? 'back' : 'out')} aria-label={c.swap}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-[1.5px] border-line-strong hover:border-chili"><ArrowsLeftRight size={16} /></button>
          <div className="min-w-0 flex-1 rounded-xl border border-line bg-paper-2 px-3.5 py-2.5">
            <p className="font-utility text-micro uppercase tracking-wide text-ink-faint">{c.to}</p>
            <p className="truncate font-semibold">{to.name}</p>
          </div>
        </div>
        {ground.toStop.onwardKm > 0 && <p className="mt-2 text-sm text-ink-muted">{c.nearby(ground.toStop.name, ground.toStop.onwardKm)}</p>}

        <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-3">
          <label className="block font-utility text-micro uppercase tracking-wide text-ink-faint">{c.date}
            <input ref={firstField} type="date" min={today()} value={date} required
              onChange={(e) => e.target.value && setDates((d) => ({ ...d, [direction]: e.target.value }))}
              className="mt-1.5 w-full rounded-xl border-[1.5px] border-line-strong bg-paper px-3.5 py-2.5 font-body text-md normal-case tracking-normal text-ink focus:border-chili" />
          </label>
          <div>
            <p className="font-utility text-micro uppercase tracking-wide text-ink-faint">{c.people}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <button type="button" aria-label={c.fewer} disabled={people <= 1} onClick={() => setPeople((n) => n - 1)}
                className="grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-line-strong hover:border-chili disabled:opacity-40"><Minus size={14} /></button>
              <span className="w-6 text-center font-display text-lg font-bold tabular" aria-live="polite">{people}</span>
              <button type="button" aria-label={c.more} disabled={people >= 9} onClick={() => setPeople((n) => n + 1)}
                className="grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-line-strong hover:border-chili disabled:opacity-40"><Plus size={14} /></button>
            </div>
          </div>
        </div>

        <p className="mt-4 rounded-xl bg-paper-2 px-3.5 py-2.5 text-sm font-semibold">{c.summary(from.name, to.name, showDate(date, lang), people)}</p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a href={url} target="_blank" rel="noopener noreferrer sponsored" onClick={search}
            className="press inline-flex items-center gap-2 rounded-full bg-chili px-5 py-2.5 font-utility text-md font-semibold text-chili-ink shadow-soft">
            {c.search} <ArrowSquareOut size={15} />
          </a>
          <a href={url} target="_blank" rel="noopener noreferrer sponsored" className="font-utility text-sm text-ink-muted underline underline-offset-2 hover:text-chili">{c.newTab}</a>
        </div>
        <p className="mt-3 text-xs text-ink-muted">{c.note}</p>
      </div>
    </div>
  )
}
