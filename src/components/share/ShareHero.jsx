import { CheckCircle, LinkSimple, MapPin, Play } from '@phosphor-icons/react'
import { PLATFORMS } from '../../lib/videoPlatforms.js'

/** The platforms a link can come from, as small chips; the detected one lights up. */
export function PlatformChips({ active }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" aria-label="TikTok, YouTube, Facebook, Instagram">
      {Object.entries(PLATFORMS).map(([id, { label, icon: Icon }]) => (
        <li key={id} className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 font-display text-xs font-semibold transition-colors ${active === id ? 'border-chili bg-chili text-chili-ink' : 'border-line-strong bg-surface text-ink-muted'}`}>
          <Icon size={14} weight={active === id ? 'fill' : 'regular'} />{label}
        </li>
      ))}
    </ul>
  )
}

/** A phone playing a food video, with the place it names popping out as a map pin. */
export function ShareHeroArt({ t }) {
  return (
    <div className="relative mx-auto hidden h-[300px] w-[260px] md:block" aria-hidden="true">
      <div className="absolute -inset-6 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--lantern)_28%,transparent),transparent_65%)] blur-2xl" />
      <div className="absolute left-6 top-2 h-[290px] w-[160px] rotate-[-6deg] rounded-[28px] border-[6px] border-ink bg-ink shadow-lifted">
        <div className="relative h-full w-full overflow-hidden rounded-[22px] bg-gradient-to-br from-[#e8a45c] via-chili to-[#5b1d0b]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.35),transparent_45%)]" />
          <span className="absolute left-1/2 top-[42%] grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/25 text-white backdrop-blur"><Play size={22} weight="fill" /></span>
          <div className="absolute inset-x-3 bottom-4 space-y-1.5">
            <span className="block h-2 w-3/4 rounded-full bg-white/80" />
            <span className="block h-2 w-1/2 rounded-full bg-white/55" />
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white"><MapPin size={10} weight="fill" />#quanngon</span>
          </div>
        </div>
      </div>
      <div className="float-soft absolute right-0 top-24 w-[150px] rounded-2xl border border-line bg-surface p-3 shadow-lifted">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-chili text-chili-ink"><MapPin size={16} weight="fill" /></span>
        <span className="mt-2 block font-display text-sm font-bold leading-tight">{t('Đã tìm thấy quán', 'Place found')}</span>
        <span className="mt-1 block h-1.5 w-full rounded-full bg-paper-2" />
        <span className="mt-1 block h-1.5 w-2/3 rounded-full bg-paper-2" />
        <span className="mt-2 inline-flex items-center gap-1 font-display text-[10px] font-bold text-herb"><CheckCircle size={11} weight="fill" />{t('Có trên bản đồ', 'On the map')}</span>
      </div>
      <span className="absolute bottom-6 right-6 grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-chili shadow-soft"><LinkSimple size={18} /></span>
    </div>
  )
}

/** Where the visitor is: paste the link → pick the right place → publish. */
export function ShareSteps({ current, t }) {
  const steps = [t('Dán link video', 'Paste the link'), t('Chọn đúng quán', 'Pick the place'), t('Đăng chia sẻ', 'Publish')]
  return (
    <ol className="flex items-start gap-2 sm:items-center sm:gap-3" aria-label={t('Các bước chia sẻ', 'Sharing steps')}>
      {steps.map((label, i) => {
        const n = i + 1
        const state = n < current ? 'done' : n === current ? 'now' : 'todo'
        return (
          <li key={label} className="flex min-w-0 flex-1 flex-col items-center gap-2 sm:flex-row sm:gap-3" aria-current={state === 'now' ? 'step' : undefined}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold transition-colors duration-300 ${state === 'todo' ? 'border border-line-strong text-ink-muted' : 'bg-chili text-chili-ink'} ${state === 'now' ? 'ring-4 ring-chili/20' : ''}`}>
              {state === 'done' ? <CheckCircle size={16} weight="bold" /> : n}
            </span>
            <span className={`text-center font-display text-xs font-semibold sm:text-sm ${state === 'todo' ? 'text-ink-muted' : 'text-ink'}`}>{label}</span>
            {n < steps.length && <span className={`hidden h-px flex-1 sm:block ${state === 'done' ? 'bg-chili' : 'bg-line-strong'}`} />}
          </li>
        )
      })}
    </ol>
  )
}
