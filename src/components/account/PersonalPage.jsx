import { MagnifyingGlass, X } from '@phosphor-icons/react'
import { useLanguage } from '../../i18n/LanguageContext.jsx'

export const personalPage = 'mx-auto max-w-[1180px] px-4 py-5 font-display md:px-8 md:py-8'
export const personalAction = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-chili px-5 text-sm font-bold text-chili-ink hover:shadow-soft'
export const personalField = 'min-h-11 min-w-0 w-full rounded-xl border border-line-strong bg-surface px-3 text-base focus:border-herb focus:ring-2 focus:ring-herb/15'

export function PageTitle({ icon: Icon, title, tone = 'herb' }) {
  const color = tone === 'chili' ? 'bg-chili/10 text-chili' : tone === 'lantern' ? 'bg-lantern/15 text-ink-muted' : 'bg-herb/10 text-herb'
  return <div className="flex min-w-0 items-center gap-3">
    <span aria-hidden className={'grid size-11 shrink-0 place-items-center rounded-xl ' + color}>
      <Icon size={25} weight="duotone" />
    </span>
    <h1 className="break-words text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
  </div>
}

export function PersonalHeader({ icon, title, children, tone }) {
  return <header className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
    <PageTitle icon={icon} title={title} tone={tone} />
    {children}
  </header>
}

export function CollectionFilters({ query, onQuery, label, placeholder, count, total, unit, active, reset, children }) {
  const { lang } = useLanguage()
  return <>
    <div className="grid min-w-0 gap-3 rounded-2xl border border-line bg-surface shadow-soft p-3 md:grid-cols-2 sm:p-4">
      <label className="relative min-w-0">
        <MagnifyingGlass aria-hidden className="pointer-events-none absolute left-3 top-3 text-ink-muted" size={20} />
        <input type="search" className={personalField + ' pl-10 placeholder:text-ink-muted'} value={query}
          onChange={e => onQuery(e.target.value)} aria-label={label} placeholder={placeholder ?? label} />
      </label>
      {children}
    </div>
    <div className="my-1 flex min-h-11 flex-wrap items-center justify-between gap-x-2 text-sm font-semibold">
      <span role="status" className="text-ink-muted">{count} / {total} {unit}</span>
      {active && <button type="button" onClick={reset} className="inline-flex min-h-11 items-center gap-1 text-chili hover:underline">
        <X size={16} />{lang === 'vi' ? 'Xoá bộ lọc' : 'Clear filters'}
      </button>}
    </div>
  </>
}
