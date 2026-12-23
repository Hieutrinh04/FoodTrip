import { MagnifyingGlass } from '@phosphor-icons/react'

export default function BookingFilters({ t, options, filter, setFilter, query, setQuery, placeholder, count }) {
  const label = t('Lọc đơn', 'Filter bookings')
  return <div className="mb-4 grid gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="relative w-full sm:max-w-sm">
        <MagnifyingGlass aria-hidden size={19} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input type="search" value={query} onChange={e => setQuery(e.target.value)}
          placeholder={placeholder} aria-label={t('Tìm đơn', 'Search bookings')}
          className="!mt-0 block min-h-11 min-w-0 w-full rounded-xl border border-line-strong bg-paper py-2 !pl-10 pr-3 text-base text-ink" />
      </div>
      <span role="status" className="text-sm font-semibold text-ink-muted">{t(`${count} đơn`, `${count} bookings`)}</span>
    </div>
    <select aria-label={label} value={filter} onChange={e => setFilter(e.target.value)}
      className="!mt-0 w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-base font-medium sm:!hidden">
      {options.map(([id, name, n]) => <option key={id} value={id}>{name} ({n})</option>)}
    </select>
    <div role="group" aria-label={label} className="hidden flex-wrap gap-2 sm:flex">
      {options.map(([id, name, n]) => <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id}
        className={`inline-flex items-center gap-2 rounded-full border px-3 text-sm font-semibold ${filter === id ? 'border-herb bg-herb text-herb-ink' : 'border-line text-ink-muted hover:border-herb'}`}>
        {name}<span className="text-xs tabular-nums">{n}</span>
      </button>)}
    </div>
  </div>
}
