import { useState } from 'react'
import { MagnifyingGlass } from '@phosphor-icons/react'

export const serviceRow = 'min-w-0 space-y-3 rounded-xl border border-line bg-paper/50 p-3 sm:p-4'
export const serviceActions = 'flex flex-wrap items-center justify-end gap-2 [&_button]:min-h-11 [&_button]:text-sm [&_button]:font-display'
export const serviceTitle = 'flex flex-wrap items-center gap-2 text-base font-bold'

function normalize(value) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim()
}

// For collections returned in full. Paginated bookings use server search.
export function ServiceList({ items, fields, placeholder, statuses, t, children }) {
  const [term, setTerm] = useState('')
  const [status, setStatus] = useState('')
  const query = normalize(term)
  const visible = items.filter(item =>
    (!status || statuses.find(option => option.id === status)?.matches(item)) &&
    (!query || fields(item).some(value => normalize(value).includes(query))))
  return <>
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <label className="flex min-h-11 min-w-0 flex-[1_1_240px] items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-herb">
        <MagnifyingGlass size={18} className="shrink-0 text-ink-muted" />
        <input type="search" aria-label={placeholder} placeholder={placeholder} value={term}
          onChange={e => setTerm(e.target.value)} className="w-full min-w-0 bg-transparent text-base sm:text-sm" />
      </label>
      <select value={status} onChange={e => setStatus(e.target.value)} aria-label={t('Lọc theo trạng thái', 'Filter by status')}
        className="min-h-11 max-w-full rounded-xl border border-line bg-surface px-3 text-sm font-semibold">
        <option value="">{t('Mọi trạng thái', 'All statuses')}</option>
        {statuses.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
      {(query || status) && <button type="button" className="min-h-11 px-2 text-sm font-semibold text-chili" onClick={() => { setTerm(''); setStatus('') }}>
        {t('Xóa lọc', 'Clear filters')}
      </button>}
    </div>
    {(query || status) && <p role="status" className="mb-3 text-sm text-ink-muted">
      {visible.length ? t(`Hiển thị ${visible.length}/${items.length} kết quả`, `Showing ${visible.length} of ${items.length}`) : t('Không có kết quả phù hợp.', 'No matching results.')}
    </p>}
    <ul className="grid min-w-0 gap-3">{visible.map(children)}</ul>
  </>
}
