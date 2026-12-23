import { SteeringWheel } from '@phosphor-icons/react'
import { deckRows } from '../../lib/busLayout.js'

const C = {
  vi: { lower: 'Tầng dưới', upper: 'Tầng trên', front: 'Đầu xe', free: 'Còn trống', taken: 'Đã có người', mine: 'Bạn chọn', empty: 'Lối đi / trống', seat: (c) => `Ghế ${c}`, takenSeat: (c) => `Ghế ${c}, đã có người` },
  en: { lower: 'Lower deck', upper: 'Upper deck', front: 'Front', free: 'Free', taken: 'Taken', mine: 'Your pick', empty: 'Aisle / empty', seat: (c) => `Seat ${c}`, takenSeat: (c) => `Seat ${c}, taken` },
}

/**
 * The coach seen from above, front at the top, one panel per deck.
 * Booking: pass `taken` and `selected` with `onSeat(code)`.
 * Editing: pass `onCell(deck, row, col)`; every cell is clickable, empty ones show as aisle.
 */
export default function SeatMap({ layout, taken = [], selected = [], onSeat, onCell, lang = 'vi' }) {
  const c = C[lang] ?? C.vi
  const takenSet = new Set(taken), selectedSet = new Set(selected)
  const editing = Boolean(onCell)
  const decks = Array.from({ length: layout.decks }, (_, d) => d)

  return (
    <div>
      <div className="flex flex-wrap justify-center gap-4">
        {decks.map((deck) => (
          <div key={deck} className={`min-w-0 max-w-full rounded-[22px] border-[1.5px] border-line-strong bg-paper-2 ${editing ? 'p-1.5 sm:p-3' : 'p-3'}`} data-testid={`deck-${deck}`}>
            <div className="mb-2 flex items-center justify-between gap-6 font-utility text-xs font-semibold text-ink-muted">
              <span>{layout.decks > 1 ? (deck === 0 ? c.lower : c.upper) : c.front}</span>
              {deck === 0 && <SteeringWheel size={18} aria-label={c.front} />}
            </div>
            <div className="grid gap-1 sm:gap-1.5" style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 2.5rem))` }}>
              {deckRows(layout, deck).flatMap((cells, row) => cells.map((seat, col) => {
                const key = `${deck}-${row}-${col}`
                if (!seat) {
                  return editing
                    ? <button key={key} type="button" onClick={() => onCell(deck, row, col)} aria-label={`+ ${row + 1}/${col + 1}`} className="h-10 w-full min-w-0 rounded-lg border border-dashed border-line text-ink-faint hover:border-chili" />
                    : <span key={key} className="h-10 w-full min-w-0" aria-hidden="true" />
                }
                const isTaken = takenSet.has(seat.code), isMine = selectedSet.has(seat.code)
                const tone = isMine ? 'border-chili bg-chili text-chili-ink' : isTaken ? 'border-line bg-line/60 text-ink-faint line-through' : 'border-herb/60 bg-surface text-ink hover:border-chili'
                return (
                  <button key={key} type="button"
                    disabled={!editing && isTaken}
                    aria-pressed={editing ? undefined : isMine}
                    aria-label={isTaken ? c.takenSeat(seat.code) : c.seat(seat.code)}
                    onClick={() => (editing ? onCell(deck, row, col) : onSeat?.(seat.code))}
                    className={`ft-seat grid h-10 w-full min-w-0 place-items-center rounded-lg border-[1.5px] font-utility text-2xs font-bold transition-colors ${tone} disabled:cursor-not-allowed`}>
                    {seat.code}
                  </button>
                )
              }))}
            </div>
          </div>
        ))}
      </div>
      {!editing && (
        <div className="mt-3 flex flex-wrap justify-center gap-4 font-utility text-2xs text-ink-muted">
          <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded border-[1.5px] border-herb/60 bg-surface" /> {c.free}</span>
          <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded bg-chili" /> {c.mine}</span>
          <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded bg-line/60" /> {c.taken}</span>
        </div>
      )}
      {editing && <p className="mt-3 text-center font-utility text-2xs text-ink-muted">{c.empty}</p>}
    </div>
  )
}
