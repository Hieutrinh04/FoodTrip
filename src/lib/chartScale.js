// The arithmetic behind the dashboard charts, kept apart from React so it can
// be tested: round axis ticks, a linear scale, and which x labels to print.

/** 1, 2 or 5 × 10ⁿ: the "nice" step at or above a raw step. */
export function niceStep(raw) {
  if (!(raw > 0)) return 1
  const p = 10 ** Math.floor(Math.log10(raw))
  const f = raw / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p
}

/**
 * Ticks from 0 to a round top that covers `max`, about `count` of them.
 * Always starts at zero: the charts show amounts, and a cut baseline lies.
 */
export function niceTicks(max, count = 4) {
  const top = Math.max(0, Number(max) || 0)
  if (top === 0) return [0, 1]
  const step = niceStep(top / count)
  const ticks = []
  for (let v = 0; v < top + step * 0.5 && ticks.length < 12; v += step) ticks.push(Math.round(v * 1e6) / 1e6)
  if (ticks.at(-1) < top) ticks.push(ticks.at(-1) + step)
  return ticks
}

/** A linear map from [d0, d1] to [r0, r1]; a zero-width domain maps to r0. */
export function linear([d0, d1], [r0, r1]) {
  const span = d1 - d0
  return (v) => (span === 0 ? r0 : r0 + ((v - d0) / span) * (r1 - r0))
}

/** Indexes of the x labels to print so they never crowd: first, last and evenly between. */
export function labelIndexes(n, maxLabels = 6) {
  if (n <= 0) return []
  if (n <= maxLabels) return [...Array(n).keys()]
  const step = Math.ceil((n - 1) / (maxLabels - 1))
  const out = []
  for (let i = 0; i < n - 1; i += step) out.push(i)
  if (n - 1 - out.at(-1) < step / 2) out.pop()
  out.push(n - 1)
  return out
}

/** Shares of a whole, in order, rounded so they add up to exactly 100. */
export function shares(values) {
  const total = values.reduce((a, b) => a + Math.max(0, b), 0)
  if (!total) return values.map(() => 0)
  const raw = values.map((v) => (Math.max(0, v) / total) * 100)
  const floor = raw.map(Math.floor)
  let left = 100 - floor.reduce((a, b) => a + b, 0)
  const order = raw.map((v, i) => [v - floor[i], i]).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) { if (left <= 0) break; if (raw[i] > 0) { floor[i] += 1; left -= 1 } }
  return floor
}

/** Short Vietnamese money: 1.250.000 → "1,3tr", 850.000 → "850k". */
export function shortVnd(n) {
  const v = Number(n) || 0
  if (Math.abs(v) >= 1e9) return `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tỷ`
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr`
  if (Math.abs(v) >= 1e3) return `${Math.round(v / 1e3).toLocaleString('vi-VN')}k`
  return v.toLocaleString('vi-VN')
}

/**
 * The last `count` calendar months ending with the month of `now`, each with
 * the sum of `valueOf(item)` for items whose `monthOf(item)` ("YYYY-MM") falls
 * in it; months with nothing show 0, so gaps are visible.
 */
export function lastMonths(items, monthOf, valueOf, count = 6, now = new Date()) {
  const keys = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  const sums = Object.fromEntries(keys.map((k) => [k, 0]))
  for (const item of items) {
    const k = monthOf(item)
    if (k in sums) sums[k] += Number(valueOf(item)) || 0
  }
  return keys.map((month) => ({ month, value: sums[month] }))
}
