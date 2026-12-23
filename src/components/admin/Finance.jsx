import { ArrowDownLeft, ArrowUpRight, Bank, WarningCircle } from '@phosphor-icons/react'

export const financeRow = 'min-w-0 rounded-xl border border-line bg-paper/50 p-3 text-sm sm:p-4'
export const financeFooter = 'mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 [&_button]:min-h-11 [&_button]:font-display [&_button]:text-sm'
export const financeButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-herb px-4 py-2 text-sm font-semibold text-herb-ink hover:opacity-90 disabled:opacity-50'

export function Balance({ net, t, money }) {
  const incoming = Number(net) < 0
  const Icon = incoming ? ArrowDownLeft : ArrowUpRight
  return <div className="flex min-w-0 items-center gap-2">
    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${incoming ? 'bg-herb/10 text-herb' : 'bg-chili/10 text-chili'}`}><Icon size={21} weight="bold" /></span>
    <div>
      <p className="text-xs font-semibold text-ink-muted">{incoming ? t('Đối tác trả FoodTrip', 'Partner pays FoodTrip') : t('FoodTrip trả đối tác', 'FoodTrip pays partner')}</p>
      <strong className="text-lg tabular-nums">{money(Math.abs(Number(net)))}</strong>
    </div>
  </div>
}

export function MoneyFields({ items }) {
  return <dl className="mt-3 grid gap-2 sm:grid-cols-3">
    {items.map(([label, value]) => <div key={label} className="flex flex-wrap items-baseline justify-between gap-1 sm:block">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>)}
  </dl>
}

export function BankLine({ account, missing }) {
  const Icon = account ? Bank : WarningCircle
  return <div className={`mt-3 flex items-start gap-2 rounded-lg bg-surface p-3 text-sm ${account ? 'text-ink' : 'text-chili'}`}>
    <Icon size={19} className="shrink-0" /><span className="min-w-0 tabular-nums">{account || missing}</span>
  </div>
}
