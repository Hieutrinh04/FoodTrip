import { Check, Circle } from '@phosphor-icons/react'
import { PASSWORD_MIN, passwordChecks, passwordStrength } from '../../lib/passwordPolicy.js'

const TEXT = {
  vi: {
    rules: { length: `Ít nhất ${PASSWORD_MIN} ký tự`, letter: 'Có chữ cái', digit: 'Có chữ số', common: 'Không phải mật khẩu phổ biến', email: 'Không chứa tên email' },
    levels: ['Chưa đạt', 'Yếu', 'Khá', 'Mạnh', 'Rất mạnh'],
    label: 'Độ mạnh mật khẩu',
  },
  en: {
    rules: { length: `At least ${PASSWORD_MIN} characters`, letter: 'A letter', digit: 'A digit', common: 'Not a common password', email: 'Not your email name' },
    levels: ['Not yet', 'Weak', 'Fair', 'Strong', 'Very strong'],
    label: 'Password strength',
  },
}
const TONE = ['bg-line-strong', 'bg-chili', 'bg-lantern', 'bg-herb', 'bg-herb']

/** A four-step strength bar and the rules a new password must meet, ticked as they are met. */
export default function PasswordStrength({ password, email, lang = 'vi', id }) {
  const c = TEXT[lang] ?? TEXT.vi
  const checks = passwordChecks(password, { email })
  const score = passwordStrength(password, { email })
  if (!password) return <p id={id} className="mt-1.5 text-xs text-ink-muted">{Object.values(c.rules).slice(0, 3).join(' · ')}.</p>
  return (
    <div id={id} className="mt-2" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-4 gap-1" role="meter" aria-label={c.label} aria-valuemin={0} aria-valuemax={4} aria-valuenow={score} aria-valuetext={c.levels[score]}>
          {[1, 2, 3, 4].map((step) => <span key={step} className={`h-1.5 rounded-full transition-colors duration-300 ${score >= step ? TONE[score] : 'bg-paper-2'}`} />)}
        </div>
        <span className="w-16 text-right font-utility text-2xs font-bold text-ink-muted">{c.levels[score]}</span>
      </div>
      <ul className="mt-2 grid grid-cols-1 gap-x-3 gap-y-0.5 text-xs sm:grid-cols-2">
        {checks.map((rule) => (
          <li key={rule.id} className={`flex items-center gap-1.5 ${rule.ok ? 'text-herb' : 'text-ink-muted'}`}>
            {rule.ok ? <Check size={12} weight="bold" /> : <Circle size={10} />}{c.rules[rule.id]}
          </li>
        ))}
      </ul>
    </div>
  )
}
