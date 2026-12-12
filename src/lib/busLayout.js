// Coach seat maps: { decks, rows, cols, seats: [{ code, deck, row, col }] }.
// The same shape is checked by private.bus_layout_seats on the server.

export const VEHICLE_KINDS = {
  seat: { vi: 'Ghế ngồi', en: 'Seats' },
  sleeper: { vi: 'Giường nằm', en: 'Sleeper' },
  limousine: { vi: 'Limousine', en: 'Limousine' },
  cabin: { vi: 'Cabin / phòng', en: 'Cabin' },
}

const pad = (n) => String(n).padStart(2, '0')

/**
 * Seat codes read the way coach staff call them: "A01…" on the lower deck and
 * "B01…" upstairs for two decks, plain "01…" for one, numbered row by row.
 */
export function renumber(layout) {
  const seats = [...layout.seats].sort((a, b) => a.deck - b.deck || a.row - b.row || a.col - b.col)
  const counters = [0, 0]
  return {
    ...layout,
    seats: seats.map((s) => {
      counters[s.deck] += 1
      return { ...s, code: layout.decks > 1 ? `${s.deck === 0 ? 'A' : 'B'}${pad(counters[s.deck])}` : pad(counters[s.deck]) }
    }),
  }
}

function grid(decks, rows, cols, keep) {
  const seats = []
  for (let deck = 0; deck < decks; deck += 1) for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) {
    if (keep(deck, row, col)) seats.push({ code: '', deck, row, col })
  }
  return renumber({ decks, rows, cols, seats })
}

/** Common Vietnamese coaches, as starting points the operator then edits. */
export const PRESETS = {
  seat29: { kind: 'seat', name: { vi: 'Ghế ngồi 29 chỗ', en: '29-seat coach' }, layout: () => grid(1, 7, 5, (d, r, c) => c !== 2 || r === 6) },
  sleeper40: { kind: 'sleeper', name: { vi: 'Giường nằm 40 chỗ (2 tầng)', en: '40-berth sleeper (2 decks)' }, layout: () => grid(2, 7, 3, (d, r, c) => !(r === 6 && c === 1)) },
  limo9: { kind: 'limousine', name: { vi: 'Limousine 9 chỗ', en: '9-seat limousine' }, layout: () => grid(1, 4, 3, (d, r, c) => r === 3 || c !== 1) },
  cabin22: { kind: 'cabin', name: { vi: 'Cabin 22 phòng (2 tầng)', en: '22-cabin sleeper (2 decks)' }, layout: () => grid(2, 6, 3, (d, r, c) => c !== 1 && !(r === 5 && c === 2)) },
}

/** Add or remove the seat in one cell, then renumber. */
export function toggleCell(layout, deck, row, col) {
  const at = layout.seats.findIndex((s) => s.deck === deck && s.row === row && s.col === col)
  const seats = at >= 0 ? layout.seats.filter((_, i) => i !== at) : [...layout.seats, { code: '', deck, row, col }]
  return renumber({ ...layout, seats })
}

/** Change the grid size; seats that fall outside it go. */
export function resize(layout, { decks = layout.decks, rows = layout.rows, cols = layout.cols }) {
  const next = { decks: clamp(decks, 1, 2), rows: clamp(rows, 1, 20), cols: clamp(cols, 1, 6) }
  return renumber({ ...next, seats: layout.seats.filter((s) => s.deck < next.decks && s.row < next.rows && s.col < next.cols) })
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(n)) || lo))

/** The problem with a layout, or null when the server will accept it. */
export function layoutProblem(layout) {
  if (!layout?.seats?.length) return 'empty'
  if (layout.seats.length > 80) return 'too-many'
  const codes = new Set(layout.seats.map((s) => s.code))
  const cells = new Set(layout.seats.map((s) => `${s.deck}:${s.row}:${s.col}`))
  if (codes.size !== layout.seats.length || cells.size !== layout.seats.length) return 'duplicate'
  if (layout.seats.some((s) => !/^[A-Z0-9]{1,4}$/.test(s.code) || s.deck >= layout.decks || s.row >= layout.rows || s.col >= layout.cols)) return 'invalid'
  return null
}

/** Rows of cells per deck, for drawing: each cell is a seat or null (aisle). */
export function deckRows(layout, deck) {
  const byCell = new Map(layout.seats.filter((s) => s.deck === deck).map((s) => [`${s.row}:${s.col}`, s]))
  return Array.from({ length: layout.rows }, (_, row) => Array.from({ length: layout.cols }, (_, col) => byCell.get(`${row}:${col}`) ?? null))
}
