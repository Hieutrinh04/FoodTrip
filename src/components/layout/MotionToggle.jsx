import { Pause, Sparkle } from '@phosphor-icons/react'
import { useMotionPreference } from '../../motion/MotionPreference.jsx'
import { useToast } from '../ui/Toast.jsx'

const TEXT = {
  vi: {
    auto: (reduces) => `Hiệu ứng: Tự động (theo thiết bị — đang ${reduces ? 'tắt' : 'bật'})`,
    on: 'Hiệu ứng: Bật',
    off: 'Hiệu ứng: Tắt',
    hint: 'Bấm để đổi: Tự động → Bật → Tắt',
    toast: { auto: 'Hiệu ứng chuyển động: Tự động theo thiết bị.', on: 'Đã bật hiệu ứng chuyển động.', off: 'Đã tắt hiệu ứng chuyển động.' },
  },
  en: {
    auto: (reduces) => `Motion: Auto (follows the device — ${reduces ? 'off' : 'on'})`,
    on: 'Motion: On',
    off: 'Motion: Off',
    hint: 'Press to change: Auto → On → Off',
    toast: { auto: 'Motion follows your device.', on: 'Motion effects on.', off: 'Motion effects off.' },
  },
}

/**
 * The site's motion switch, beside the light/dark one: Auto (the device's
 * "reduce motion" / Windows "Animation effects") → On → Off.
 */
export default function MotionToggle({ lang, className, expanded = false }) {
  const { choice, effective, reduces, cycle } = useMotionPreference()
  const toast = useToast()
  const c = TEXT[lang] ?? TEXT.vi
  const label = choice === 'auto' ? c.auto(reduces) : c[choice]
  return (
    <button
      type="button"
      onClick={() => { const next = cycle(); toast.info({ vi: TEXT.vi.toast[next], en: TEXT.en.toast[next] }) }}
      aria-label={`${label}. ${c.hint}`}
      data-hint={label}
      data-motion-choice={choice}
      className={`${className} relative`}
    >
      {effective === 'on' ? <Sparkle size={17} weight={choice === 'on' ? 'fill' : 'regular'} className={choice === 'on' ? 'text-chili' : ''} /> : <Pause size={16} weight={choice === 'off' ? 'fill' : 'regular'} />}
      {expanded && <span>{label}</span>}
      {!expanded && choice === 'auto' && <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-ink font-utility text-[8px] font-bold leading-none text-paper">A</span>}
    </button>
  )
}
