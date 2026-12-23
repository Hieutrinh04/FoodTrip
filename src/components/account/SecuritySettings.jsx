import { useCallback, useEffect, useState } from 'react'
import { DeviceMobile, ShieldCheck, ShieldWarning, SignOut } from '@phosphor-icons/react'
import { isTotpCode, removeFactor, signOutEverywhere, startTotpEnrolment, totpFactors, verifyTotp } from '../../lib/mfa.js'
import { useToast } from '../ui/Toast.jsx'
import { BUTTON } from '../ui/buttonStyles.js'

// The green "turn on / confirm" button: its own classes, since BUTTON's surface fill would win over a second fill.
const PRIMARY = 'press inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-herb px-4 py-2 font-display text-sm font-semibold text-herb-ink shadow-soft hover:opacity-90 disabled:opacity-50'

const C = {
  vi: {
    title: 'Bảo mật tài khoản', mfa: 'Xác thực 2 bước', on: 'Đang bật', off: 'Chưa bật',
    why: 'Khi bật, mỗi lần đăng nhập cần thêm mã 6 số từ ứng dụng xác thực (Google Authenticator, Microsoft Authenticator…). Kẻ gian biết mật khẩu cũng không vào được.',
    adminNote: 'Tài khoản quản trị nên bật: khi đã bật, trang quản trị chỉ mở sau khi nhập mã.',
    enable: 'Bật xác thực 2 bước', scan: 'Quét mã QR bằng ứng dụng xác thực, rồi nhập mã 6 số đang hiện.',
    secret: 'Không quét được? Nhập khoá này:', code: 'Mã 6 số', confirm: 'Xác nhận', cancel: 'Huỷ',
    remove: 'Tắt xác thực 2 bước', removeAsk: 'Tắt xác thực 2 bước? Tài khoản sẽ chỉ còn bảo vệ bằng mật khẩu.',
    enabled: 'Đã bật xác thực 2 bước.', removed: 'Đã tắt xác thực 2 bước.', badCode: 'Mã không đúng hoặc đã hết hạn. Hãy nhập mã mới nhất trong ứng dụng.',
    needAal2: 'Để tắt, hãy đăng xuất rồi đăng nhập lại bằng mã 6 số trước.',
    everywhere: 'Đăng xuất khỏi mọi thiết bị', everywhereHint: 'Dùng khi nghi lộ mật khẩu hoặc quên đăng xuất ở máy khác.',
    everywhereAsk: 'Đăng xuất tài khoản này trên mọi thiết bị, kể cả máy này?', error: 'Chưa thực hiện được. Kiểm tra kết nối rồi thử lại.',
  },
  en: {
    title: 'Account security', mfa: 'Two-step sign-in', on: 'On', off: 'Off',
    why: 'When on, every sign-in also needs a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator…). A stolen password is not enough.',
    adminNote: 'Administrators should turn it on: once on, the admin pages open only after the code.',
    enable: 'Turn on two-step sign-in', scan: 'Scan the QR code with your authenticator app, then enter the 6-digit code it shows.',
    secret: "Can't scan? Enter this key:", code: '6-digit code', confirm: 'Confirm', cancel: 'Cancel',
    remove: 'Turn off two-step sign-in', removeAsk: 'Turn off two-step sign-in? The account will be protected by the password only.',
    enabled: 'Two-step sign-in is on.', removed: 'Two-step sign-in is off.', badCode: 'That code is wrong or expired. Enter the newest code from the app.',
    needAal2: 'To turn it off, sign out and sign back in with your 6-digit code first.',
    everywhere: 'Sign out on every device', everywhereHint: 'Use it if your password may have leaked or you forgot to sign out elsewhere.',
    everywhereAsk: 'Sign this account out on every device, including this one?', error: 'That did not work. Check your connection and try again.',
  },
}

/** Two-step sign-in (TOTP) and signing out everywhere, in the account page. */
export default function SecuritySettings({ lang, isAdmin }) {
  const c = C[lang] ?? C.vi
  const toast = useToast()
  const [factors, setFactors] = useState(null)
  const [enrol, setEnrol] = useState(null) // { id, qr, secret }
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => totpFactors().then(setFactors).catch(() => setFactors([])), [])
  useEffect(() => { load() }, [load])

  async function begin() {
    setBusy(true); setError('')
    try { setEnrol(await startTotpEnrolment()); setCode('') } catch { setError(c.error) } finally { setBusy(false) }
  }
  async function confirm(e) {
    e.preventDefault()
    if (!isTotpCode(code)) { setError(c.badCode); return }
    setBusy(true); setError('')
    try { await verifyTotp(enrol.id, code); setEnrol(null); toast.success(c.enabled); await load() } catch { setError(c.badCode) } finally { setBusy(false) }
  }
  async function turnOff(factor) {
    if (!window.confirm(c.removeAsk)) return
    setBusy(true); setError('')
    try { await removeFactor(factor.id); toast.success(c.removed); await load() } catch (err) { setError(/aal2|assurance/i.test(String(err?.message)) ? c.needAal2 : c.error) } finally { setBusy(false) }
  }
  async function everywhere() {
    if (!window.confirm(c.everywhereAsk)) return
    setBusy(true)
    try { await signOutEverywhere() } catch { setError(c.error); setBusy(false) }
  }

  const on = (factors?.length ?? 0) > 0
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 md:p-6" aria-labelledby="security-title">
      <h2 id="security-title" className="scroll-mt-36 flex items-center gap-2 text-xl font-bold"><ShieldCheck size={22} weight="duotone" className="text-herb" />{c.title}</h2>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <DeviceMobile size={18} />{c.mfa}
            <span className={`rounded-full px-2.5 py-0.5 font-utility text-2xs font-bold ${on ? 'bg-herb/15 text-herb' : 'bg-lantern/20 text-lantern'}`}>{factors == null ? '…' : on ? c.on : c.off}</span>
          </div>
          <p className="mt-2 text-sm text-ink-muted">{c.why}</p>
          {isAdmin && !on && <p className="mt-2 flex items-start gap-1.5 text-sm text-chili"><ShieldWarning size={16} className="mt-0.5 shrink-0" />{c.adminNote}</p>}
          {!enrol && factors != null && (on
            ? factors.map((f) => <button key={f.id} type="button" disabled={busy} onClick={() => turnOff(f)} className={`${BUTTON} mt-3`}>{c.remove}</button>)
            : <button type="button" disabled={busy} onClick={begin} className={`${PRIMARY} mt-3`}>{c.enable}</button>)}
          {enrol && (
            <form onSubmit={confirm} className="rise mt-3 rounded-xl border border-line bg-paper-2/60 p-4">
              <p className="text-sm">{c.scan}</p>
              <div className="mt-3 flex flex-wrap items-start gap-4">
                <img src={enrol.qr} alt="QR" className="h-40 w-40 rounded-lg bg-white p-2" />
                <div className="min-w-0 flex-1 text-xs text-ink-muted">{c.secret}<code className="mt-1 block break-all rounded bg-surface px-2 py-1 font-display text-sm text-ink">{enrol.secret}</code></div>
              </div>
              <label className="mt-3 block text-sm font-semibold">{c.code}
                <input inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => { setCode(e.target.value); setError('') }} className="mt-1 block w-40 rounded-xl border border-line-strong bg-surface px-3 py-2 font-utility text-lg tracking-[0.3em]" />
              </label>
              <div className="mt-3 flex flex-wrap gap-2"><button type="submit" disabled={busy} className={PRIMARY}>{c.confirm}</button><button type="button" onClick={() => { setEnrol(null); setError('') }} className={BUTTON}>{c.cancel}</button></div>
            </form>
          )}
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2 font-semibold"><SignOut size={18} />{c.everywhere}</div>
          <p className="mt-2 text-sm text-ink-muted">{c.everywhereHint}</p>
          <button type="button" disabled={busy} onClick={everywhere} className={`${BUTTON} mt-3`}>{c.everywhere}</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-chili/10 px-4 py-2.5 text-sm text-chili">{error}</p>}
    </section>
  )
}
