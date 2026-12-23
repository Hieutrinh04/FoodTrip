import {
  AirplaneTilt, ArrowRight, Bed, Bus, CalendarBlank, CheckCircle, Clock, Compass, MinusCircle, WarningCircle,
} from '@phosphor-icons/react'
import { JOURNEY_TIME_ZONE } from '../../lib/journeyTimeline.js'

const services = {
  hotel: [Bed, 'bg-herb/10 text-herb'],
  tour: [Compass, 'bg-chili/10 text-chili'],
  bus: [Bus, 'bg-lantern/15 text-ink-muted'],
  flight: [AirplaneTilt, 'bg-sky-500/10 text-[color:color-mix(in_srgb,var(--ink)_55%,#0284c7)]'],
}

export function ServiceIcon({ kind }) {
  const [Icon, tint] = services[kind] ?? services.tour
  return <span className={'grid size-10 shrink-0 place-items-center rounded-xl ' + tint}>
    <Icon weight="duotone" size={24} aria-hidden />
  </span>
}

export function BookingSection({ id, kind, title, count, hint, children }) {
  return <section id={id} className="mt-4 scroll-mt-28 rounded-2xl border border-line bg-surface p-3 font-display sm:p-5">
    <div className="mb-4">
      <div className="flex items-center gap-3">
        <ServiceIcon kind={kind} />
        <h2 className="text-xl font-bold sm:text-2xl">{title}</h2>
        {count != null && <span className="rounded-full bg-paper px-3 py-1 text-sm font-semibold tabular-nums">{count}</span>}
      </div>
      {hint && <p className="mt-2 text-sm text-ink-muted">{hint}</p>}
    </div>
    {children}
  </section>
}

export const listGrid = 'grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*:only-child]:col-span-full'
export const bookingCard = 'flex min-w-0 scroll-mt-28 flex-col gap-3 rounded-xl border border-line bg-surface p-3 text-sm [overflow-wrap:anywhere] sm:p-5'
export const ticketCard = bookingCard + ' h-full transition-colors hover:border-chili focus-visible:outline-chili'

export function BookingStatus({ state, children }) {
  const [Icon, tone] = ['confirmed','paid','boarded','completed'].includes(state)
    ? [CheckCircle, 'bg-herb/10 text-herb']
    : ['held','requested','pending','unpaid','partial'].includes(state)
      ? [Clock, 'bg-lantern/15 text-ink']
      : ['failed','rejected'].includes(state)
        ? [WarningCircle, 'bg-chili/10 text-chili']
        : [MinusCircle, 'bg-paper text-ink-muted']
  return <span className={'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold ' + tone}>
    <Icon size={16} weight="fill" className="shrink-0" aria-hidden />{children}
  </span>
}

export function BookingTitle({ title, children }) {
  return <div className="flex flex-wrap items-start justify-between gap-2">
    <h3 className="min-w-0 flex-[1_1_9rem] text-lg leading-snug">{title}</h3>
    {children}
  </div>
}

export function BookingSchedule({ start, end, lang, label, children }) {
  const locale = lang === 'vi' ? 'vi-VN' : 'en-GB'
  const options = { timeZone: JOURNEY_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }
  const date = value => new Date(value).toLocaleDateString(locale, options)
  const hour = new Date(start).toLocaleTimeString(locale, { timeZone: JOURNEY_TIME_ZONE, hour: '2-digit', minute: '2-digit' })
  return <div className="rounded-xl bg-paper/65 px-3 py-2.5">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 font-semibold tabular-nums">
      {label && <span className="rounded-md bg-herb/10 px-2 py-0.5 text-xs text-herb">{label}</span>}
      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm">
        <CalendarBlank size={16} className="shrink-0 text-chili" aria-hidden />
        {end ? date(start) + ' → ' + date(end) : hour + ' · ' + date(start)}
      </span>
    </div>
    {children && <div className="mt-1 text-ink-muted">{children}</div>}
  </div>
}

export function BookingPrice({ amount, lang, ticket = false, children }) {
  return <div className={'flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 ' + (ticket ? 'mt-auto' : '')}>
    <div>
      <span className="block text-sm text-ink-muted">{lang === 'vi' ? 'Giá dịch vụ' : 'Service price'}</span>
      <strong className="text-lg tabular-nums">{amount}</strong>
    </div>
    {children}
    {ticket && <span className="inline-flex items-center gap-2 font-semibold text-chili">
      {lang === 'vi' ? 'Xem vé' : 'Open ticket'} <ArrowRight size={16} />
    </span>}
  </div>
}
