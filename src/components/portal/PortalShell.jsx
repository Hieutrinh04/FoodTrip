import { CaretDown } from '@phosphor-icons/react'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { useSearchParams } from 'react-router-dom'
import { selectedSection } from '../../lib/portalView.js'

/**
 * The frame of a partner portal (hotel or tour operator), the way Agoda's
 * and Traveloka's extranets are laid out: the business and a switcher on
 * top, sections on the left (a section picker on phones), the section on
 * the right. The open section lives in the address (?tab=…) so a reload or a
 * shared link lands on the same place.
 *
 * sections: [{ id, label, icon, badge? }]; children: (sectionId) => node.
 */
export default function PortalShell({ eyebrow, title, subtitle, switcher, actions, sections, defaultSection, children }) {
  const [params, setParams] = useSearchParams()
  const { lang } = useLanguage()
  const wanted = params.get('tab')
  const current = selectedSection(sections, wanted, defaultSection)
  const activeSection = sections.find(section => section.id === current)
  const ActiveIcon = activeSection?.icon
  const open = id => {
    if (!sections.some(section => section.id === id) || current === id) return
    const next = new URLSearchParams(params)
    next.set('tab', id)
    setParams(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  return (
    <div className="portal-workspace mx-auto max-w-[1280px] px-4 py-5 md:px-8 md:py-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 md:mb-5">
        <div className="min-w-0">
          {eyebrow && <span className="eyebrow eyebrow-tick">{eyebrow}</span>}
          <h1 className="mt-2 break-words text-2xl font-bold leading-tight md:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 [&_select]:max-w-full max-sm:w-full max-sm:[&_select]:w-full max-sm:[&>a]:flex-auto max-sm:[&>a]:justify-center">{switcher}{actions}</div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[244px_minmax(0,1fr)] lg:gap-6">
        <nav aria-label={title} className="min-w-0 self-start rounded-2xl border border-line bg-surface p-2 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-112px)] lg:overflow-y-auto">
          <div className="relative flex items-center rounded-xl bg-herb/10 text-herb lg:hidden">
            {ActiveIcon && <ActiveIcon aria-hidden size={21} weight="duotone" className="pointer-events-none absolute left-3" />}
            <select value={current} aria-controls="portal-content" disabled={sections.length === 1}
              aria-label={lang === 'vi' ? 'Chọn mục quản lý' : 'Choose workspace section'}
              onChange={event => open(event.target.value)}
              className="min-h-12 w-full min-w-0 appearance-none rounded-xl bg-transparent pl-11 pr-9 text-base font-semibold disabled:opacity-100">
              {sections.map(({id, label, badge}) => <option key={id} value={id} className="bg-surface text-ink">
                {label}{badge ? ' (' + badge + ')' : ''}
              </option>)}
            </select>
            {sections.length > 1 && <CaretDown aria-hidden size={18} className="pointer-events-none absolute right-3" />}
          </div>
          {sections.map(({ id, label, icon: Icon, badge }) => {
            const active = id === current
            return (
              <button key={id} type="button" onClick={() => open(id)} aria-current={active ? 'page' : undefined} aria-controls="portal-content"
                className={`hidden min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left lg:flex text-sm font-semibold transition-colors ${active ? 'bg-herb text-herb-ink' : 'text-ink-muted hover:bg-paper-2 hover:text-ink'}`}>
                {Icon && <Icon className="shrink-0" size={19} weight={active ? 'fill' : 'regular'} />}
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{label}</span>
                {badge ? <span className={`rounded-full px-1.5 py-0.5 text-2xs font-bold ${active ? 'bg-paper text-ink' : 'bg-chili text-chili-ink'}`}>{badge}</span> : null}
              </button>
            )
          })}
        </nav>
        <section key={current} id="portal-content" aria-label={activeSection?.label} className="min-w-0 [overflow-wrap:anywhere]">{children(current, open)}</section>
      </div>
    </div>
  )
}

/** A figure on a dashboard: label, value, optional hint; clickable when it leads somewhere. */
export function StatCard({ label, value, hint, alert = false, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick}
      className={`ft-stat flex min-w-0 flex-col rounded-2xl border bg-surface p-3 text-left sm:p-4 ${onClick ? 'transition-colors hover:border-chili' : ''} ${alert ? 'border-chili/50' : 'border-line'}`}>
      <div className="text-sm font-semibold text-ink-muted">{label}</div>
      <div className={`mt-1.5 max-w-full text-lg font-bold tabular-nums [overflow-wrap:anywhere] sm:text-xl xl:text-2xl ${alert ? 'text-chili' : ''}`}>{value}</div>
      {hint && <div className="mt-1 max-w-full text-xs text-ink-muted">{hint}</div>}
    </Tag>
  )
}

/** A titled block inside a portal section. */
export function PortalCard({ title, actions, children, className = '' }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-line bg-surface p-3 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          {title && <h2 className="text-lg font-bold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}
