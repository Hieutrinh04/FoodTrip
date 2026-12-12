import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Table } from '@phosphor-icons/react'
import { labelIndexes, linear, niceTicks, shares } from '../../lib/chartScale.js'

/*
 * The dashboard charts. One method for all of them (see the dataviz rules):
 * one y axis starting at zero, hairline grid, 2px lines, columns at most 24px
 * wide with a 4px rounded end, the area a 10% wash, a crosshair/tooltip on
 * hover and with the arrow keys, and every chart has its numbers as a table.
 * Colours come from CSS variables (--series-N, --chart-*), so light and dark
 * themes each use their own validated steps.
 */

const M = { top: 14, right: 14, bottom: 26, left: 48 }
const HEIGHT = 220

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const measure = () => setWidth(Math.round(el.getBoundingClientRect().width))
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

/** A card holding one chart: title, the headline number, and a table view of the same data. */
export function ChartCard({ title, value, note, columns, rows, children, t, className = '' }) {
  const [table, setTable] = useState(false)
  const id = useId()
  return (
    <section className={`rise min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5 ${className}`} aria-labelledby={`${id}-t`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`${id}-t`} className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{title}</h3>
          {value != null && <p className="mt-1 font-display text-2xl font-bold sm:text-3xl">{value}</p>}
          {note && <p className="mt-0.5 text-2xs text-ink-muted">{note}</p>}
        </div>
        {rows?.length > 0 && (
          <button type="button" aria-expanded={table} onClick={() => setTable((v) => !v)} className="press inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 font-utility text-2xs font-semibold text-ink-muted hover:border-chili hover:text-chili">
            <Table size={13} />{table ? t('Xem biểu đồ', 'Show chart') : t('Bảng số liệu', 'Data table')}
          </button>
        )}
      </header>
      <div className="mt-3">
        {table ? <DataTable columns={columns} rows={rows} /> : children}
      </div>
    </section>
  )
}

function DataTable({ columns, rows }) {
  return (
    <div className="max-h-[260px] overflow-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-paper-2 text-left font-utility text-2xs uppercase tracking-wide text-ink-faint">
          <tr>{columns.map((c, i) => <th key={c} className={`px-3 py-2 ${i ? 'text-right' : ''}`}>{c}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => <tr key={i}>{r.map((cell, j) => <td key={j} className={`px-3 py-1.5 ${j ? 'text-right tabular' : ''}`}>{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}

function Tooltip({ x, y, width, title, value }) {
  if (x == null) return null
  const left = Math.min(Math.max(x, 70), width - 70)
  return (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-center shadow-lifted" style={{ left, top: Math.max(y - 10, 34) }}>
      <div className="font-utility text-sm font-bold text-ink tabular">{value}</div>
      <div className="whitespace-nowrap text-2xs text-ink-muted">{title}</div>
    </div>
  )
}

/**
 * Change over time for one measure: kind "area" (a line over a wash, with a
 * crosshair) or "bar" (columns). data: [{ label, full?, value }].
 */
export function TimeChart({ data, kind = 'area', color = 'var(--series-1)', format = (v) => v.toLocaleString('vi-VN'), ariaLabel }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState(null)
  const n = data.length
  const max = Math.max(0, ...data.map((d) => d.value))
  const ticks = niceTicks(max)
  const innerW = Math.max(0, width - M.left - M.right)
  const innerH = HEIGHT - M.top - M.bottom
  const y = linear([0, ticks.at(-1)], [M.top + innerH, M.top])
  const band = n ? innerW / n : 0
  const cx = (i) => M.left + band * i + band / 2
  const labels = new Set(labelIndexes(n, width < 420 ? 4 : 7))
  const barW = Math.max(3, Math.min(24, band * 0.62))

  const line = data.map((d, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)},${y(d.value).toFixed(1)}`).join('')
  const area = n ? `${line}L${cx(n - 1).toFixed(1)},${y(0)}L${cx(0).toFixed(1)},${y(0)}Z` : ''
  const bar = (i, v) => {
    const x0 = cx(i) - barW / 2, top = y(v), base = y(0), r = Math.min(4, (base - top) / 2, barW / 2)
    if (base - top < 0.5) return ''
    return `M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + barW - r}Q${x0 + barW},${top} ${x0 + barW},${top + r}V${base}Z`
  }

  function onKey(e) {
    if (!n) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      setActive((a) => Math.min(n - 1, Math.max(0, (a ?? (e.key === 'ArrowRight' ? -1 : n)) + (e.key === 'ArrowRight' ? 1 : -1))))
    } else if (e.key === 'Escape') setActive(null)
  }

  const a = active != null ? data[active] : null
  return (
    <div ref={ref} className="relative w-full select-none outline-none focus-visible:ring-2 focus-visible:ring-chili/40 rounded-lg"
      role="img" aria-label={ariaLabel} tabIndex={0} onKeyDown={onKey} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} className="block overflow-visible">
          {ticks.map((tv) => (
            <g key={tv}>
              <line x1={M.left} x2={width - M.right} y1={y(tv)} y2={y(tv)} stroke="var(--chart-grid)" strokeWidth="1" />
              <text x={M.left - 8} y={y(tv)} dy="0.32em" textAnchor="end" className="fill-[var(--ink-faint)] font-utility text-[10px]">{format(tv)}</text>
            </g>
          ))}
          {data.map((d, i) => labels.has(i) && (
            <text key={i} x={cx(i)} y={HEIGHT - 6} textAnchor={i === 0 && kind === 'area' ? 'start' : i === n - 1 && kind === 'area' ? 'end' : 'middle'} className="fill-[var(--ink-faint)] font-utility text-[10px]">{d.label}</text>
          ))}
          {kind === 'area' ? (
            <>
              <path d={area} fill={color} opacity="0.1" />
              <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {a && <line x1={cx(active)} x2={cx(active)} y1={M.top} y2={y(0)} stroke="var(--ink-faint)" strokeWidth="1" />}
              {n > 0 && <circle cx={cx(active ?? n - 1)} cy={y(data[active ?? n - 1].value)} r="4.5" fill={color} stroke="var(--surface)" strokeWidth="2" />}
            </>
          ) : (
            data.map((d, i) => <path key={i} d={bar(i, d.value)} fill={color} opacity={active == null || active === i ? 1 : 0.35} />)
          )}
          {/* Hit targets: the whole column of each point, bigger than the mark. */}
          {data.map((d, i) => (
            <rect key={i} x={M.left + band * i} y={M.top} width={band} height={innerH} fill="transparent" onPointerEnter={() => setActive(i)} onPointerMove={() => setActive(i)} />
          ))}
        </svg>
      )}
      {a && <Tooltip x={cx(active)} y={y(a.value)} width={width} title={a.full ?? a.label} value={format(a.value)} />}
    </div>
  )
}

// Text that sits inside a coloured block: white on the dark slots, near-black on the light ones.
const INK_ON = ['#fff', '#1d1d1d', '#1d1d1d', '#1d1d1d', '#1d1d1d', '#fff']

/** One whole split into parts (28px tall), its share printed inside, with a legend that carries the amounts. */
export function SegmentedBar({ parts, format = (v) => v.toLocaleString('vi-VN'), ariaLabel, t }) {
  const [active, setActive] = useState(null)
  const total = parts.reduce((s, p) => s + p.value, 0)
  const pct = shares(parts.map((p) => p.value))
  if (!total) return <p className="text-sm text-ink-muted">{t('Chưa có dữ liệu.', 'No data yet.')}</p>
  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={ariaLabel}>
        {parts.map((p, i) => p.value > 0 && (
          <div key={p.key} className="relative flex min-w-[3px] items-center overflow-hidden rounded-[4px] px-1.5 transition-opacity"
            style={{ flexGrow: p.value, flexBasis: 0, background: `var(--series-${p.slot})`, opacity: active == null || active === i ? 1 : 0.4 }}
            onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} title={`${p.label}: ${format(p.value)} (${pct[i]}%)`}>
            {pct[i] >= 9 && <span className="font-utility text-[11px] font-bold tabular" style={{ color: INK_ON[(p.slot - 1) % INK_ON.length] }}>{pct[i]}%</span>}
          </div>
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-5 gap-y-1.5">
        {parts.map((p, i) => (
          <li key={p.key} className={`flex items-center gap-2 text-sm transition-opacity ${active == null || active === i ? '' : 'opacity-50'}`} onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: `var(--series-${p.slot})` }} />
            <span className="min-w-0 text-ink-muted">{p.label}</span>
            <span className="ml-auto font-utility text-xs font-semibold tabular">{format(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A ranking: one measure across a few named things, longest first, the amount at the end of each bar. */
export function HBarList({ items, color = 'var(--series-1)', format = (v) => v.toLocaleString('vi-VN') }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  const [grown, setGrown] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setGrown(true)); return () => cancelAnimationFrame(id) }, [])
  return (
    <ul className="space-y-2.5">
      {items.map((it) => (
        <li key={it.label} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-3 text-sm" title={`${it.label}: ${format(it.value)}`}>
          <span className="truncate text-ink-muted">{it.label}</span>
          <span className="h-3.5 rounded-r-[4px] transition-[width] duration-700 ease-out" style={{ width: grown ? `${Math.max(1.5, (it.value / max) * 100)}%` : '0%', background: color }} />
          <span className="font-utility text-xs font-semibold tabular">{format(it.value)}</span>
        </li>
      ))}
    </ul>
  )
}
