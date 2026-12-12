import { useEffect, useState } from 'react'
import { ShieldCheck } from '@phosphor-icons/react'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { assuranceLevel, isTotpCode, totpFactors, verifyTotp } from '../../lib/mfa.js'
import { useToast } from '../ui/Toast.jsx'

const C = {
  vi: { title: 'Nhập mã xác thực 2 bước', body: 'Tài khoản này đã bật xác thực 2 bước. Mở ứng dụng xác thực và nhập mã 6 số cho FoodTrip.', code: 'Mã 6 số', go: 'Xác nhận', out: 'Đăng xuất', bad: 'Mã không đúng hoặc đã hết hạn. Hãy nhập mã mới nhất.', ok: 'Xác thực 2 bước thành công.' },
  en: { title: 'Enter your two-step code', body: 'This account uses two-step sign-in. Open your authenticator app and enter the 6-digit code for FoodTrip.', code: '6-digit code', go: 'Confirm', out: 'Sign out', bad: 'That code is wrong or expired. Enter the newest one.', ok: 'Two-step sign-in complete.' },
}

/**
 * After any sign-in (password, Google, email link) an account with a verified
 * authenticator still needs its code: until then the session stays aal1 and
 * this panel covers the site. Signing out is the only other way on.
 */
export default function MfaGate() {
  const { user, signOut } = useAuth()
  const { lang } = useLanguage()
  const c = C[lang] ?? C.vi
  const toast = useToast()
  const [factor, setFactor] = useState(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    if (!user) { setFactor(null); return undefined }
    assuranceLevel()
      .then(async (level) => {
        if (!live || !(level.current === 'aal1' && level.next === 'aal2')) return
        const [first] = await totpFactors()
        if (live && first) setFactor(first)
      })
      .catch(() => {})
    return () => { live = false }
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!factor) return null
  async function submit(e) {
    e.preventDefault()
    if (!isTotpCode(code)) { setError(c.bad); return }
    setBusy(true); setError('')
    try { await verifyTotp(factor.id, code); setFactor(null); setCode(''); toast.success(c.ok) } catch { setError(c.bad) } finally { setBusy(false) }
  }
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="mfa-title">
      <form onSubmit={submit} className="rise w-full max-w-[400px] rounded-2xl border border-line bg-surface p-6 shadow-lifted">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-herb/15 text-herb"><ShieldCheck size={26} weight="duotone" /></span>
        <h2 id="mfa-title" className="mt-4 text-xl font-bold">{c.title}</h2>
        <p className="mt-1.5 text-sm text-ink-muted">{c.body}</p>
        <label className="mt-4 block text-sm font-semibold">{c.code}
          <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => { setCode(e.target.value); setError('') }}
            className="mt-1.5 block w-full rounded-xl border border-line-strong bg-paper px-4 py-3 text-center font-utility text-2xl tracking-[0.4em]" />
        </label>
        {error && <p role="alert" className="mt-2 text-sm text-chili">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button type="submit" disabled={busy} className="press flex-1 rounded-full bg-herb px-5 py-3 font-utility text-sm font-semibold text-herb-ink disabled:opacity-50">{c.go}</button>
          <button type="button" onClick={() => { setFactor(null); signOut() }} className="press rounded-full border border-line-strong px-5 py-3 font-utility text-sm font-semibold">{c.out}</button>
        </div>
      </form>
    </div>
  )
}
