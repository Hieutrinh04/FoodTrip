import test from 'node:test'
import assert from 'node:assert/strict'
import { PRESETS, deckRows, layoutProblem, renumber, resize, toggleCell } from '../src/lib/busLayout.js'
import { busDuration, busError } from '../src/lib/bus.js'

test('every preset is a layout the server accepts, with the seat count its name says', () => {
  const counts = { seat29: 29, sleeper40: 40, limo9: 9, cabin22: 22 }
  for (const [key, preset] of Object.entries(PRESETS)) {
    const layout = preset.layout()
    assert.equal(layoutProblem(layout), null, key)
    assert.equal(layout.seats.length, counts[key], key)
  }
})

test('seat codes run row by row per deck: A/B prefixes for two decks', () => {
  const two = PRESETS.sleeper40.layout()
  assert.deepEqual(two.seats.slice(0, 3).map((s) => s.code), ['A01', 'A02', 'A03'])
  assert.ok(two.seats.some((s) => s.code === 'B20'))
  assert.equal(PRESETS.limo9.layout().seats[0].code, '01')
})

test('toggling a cell adds or removes a seat and renumbers', () => {
  const base = PRESETS.limo9.layout()
  const less = toggleCell(base, 0, 0, 0)
  assert.equal(less.seats.length, 8)
  assert.equal(less.seats[0].code, '01')
  assert.deepEqual(toggleCell(less, 0, 0, 0).seats.map((s) => s.code), base.seats.map((s) => s.code))
})

test('shrinking the grid drops seats outside it; problems are caught before saving', () => {
  const small = resize(PRESETS.seat29.layout(), { rows: 2 })
  assert.ok(small.seats.every((s) => s.row < 2))
  assert.equal(layoutProblem({ decks: 1, rows: 1, cols: 1, seats: [] }), 'empty')
  const dup = renumber({ decks: 1, rows: 1, cols: 2, seats: [{ code: '', deck: 0, row: 0, col: 0 }, { code: '', deck: 0, row: 0, col: 0 }] })
  assert.equal(layoutProblem(dup), 'duplicate')
  assert.deepEqual(deckRows(PRESETS.limo9.layout(), 0)[0].map((c) => c?.code ?? null), ['01', null, '02'])
})

test('server errors become plain sentences in either language', () => {
  assert.match(busError({ message: 'seat-taken' }, 'vi'), /người khác giữ/)
  assert.match(busError({ message: 'x', code: 'PGRST202' }, 'en'), /not switched on/)
  assert.equal(busDuration(330, 'vi'), '5 giờ 30 phút')
  assert.equal(busDuration(60, 'en'), '1h')
})
