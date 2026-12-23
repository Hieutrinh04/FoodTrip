import { useRef, useState } from 'react'
import PasswordStrength from '../components/auth/PasswordStrength.jsx'
import { PASSWORD_MIN, passwordProblem } from '../lib/passwordPolicy.js'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const COPY = {
  vi: { forgot:'Quên mật khẩu?', reset:'Đặt mật khẩu mới', hint:'Nhập email tài khoản FoodTrip để nhận liên kết đặt lại mật khẩu.', email:'Email tài khoản', password:'Mật khẩu mới', policy:'Mật khẩu chưa đạt yêu cầu: ít nhất 8 ký tự, có chữ cái và chữ số, không phải mật khẩu phổ biến.', confirm:'Nhập lại mật khẩu', send:'Gửi liên kết đặt lại', save:'Lưu mật khẩu mới', busy:'Đang xử lý…', sent:'Nếu email này có tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu. Hãy kiểm tra cả thư rác.', saved:'Đã đổi mật khẩu thành công.', mismatch:'Hai mật khẩu không trùng nhau.', error:'Chưa thực hiện được. Kiểm tra kết nối hoặc đợi một lát rồi thử lại.', invalid:'Liên kết không hợp lệ, đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu email mới.', home:'Về trang chủ', request:'Yêu cầu liên kết mới', loading:'Đang kiểm tra liên kết…', retry:'Mật khẩu chưa được chấp nhận. Hãy dùng mật khẩu mới khác mật khẩu cũ và đáp ứng yêu cầu bảo mật.' },
  en: { forgot:'Forgot your password?', reset:'Set a new password', hint:'Enter your FoodTrip account email to receive a reset link.', email:'Account email', password:'New password', policy:'This password does not meet the rules: at least 8 characters, letters and digits, not a common password.', confirm:'Confirm password', send:'Send reset link', save:'Save new password', busy:'Working…', sent:'If this email has an account, you will receive a password reset link. Please check your spam folder too.', saved:'Your password has been updated.', mismatch:'The passwords do not match.', error:'Could not complete the request. Check your connection or wait and try again.', invalid:'This link is invalid, expired or already used. Please request a new email.', home:'Back to home', request:'Request a new link', loading:'Checking your link…', retry:'This password was not accepted. Choose a new password different from the old one that meets the security requirements.' },
}
const FIELD = 'mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/60 px-3 py-2.5 text-base font-normal focus:border-herb'

export default function PasswordRecovery({ reset = false }) {
  const { lang } = useLanguage()
  const c = COPY[lang] ?? COPY.vi
  const { recovery, loading, requestPasswordReset, resetPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const toast = useToast()
  async function submit(event) {
    event.preventDefault()
    if (submitting.current) return
    setError('')
    if (reset && passwordProblem(password)) { setError(c.policy); return }
    if (reset && password !== confirmation) { setError(c.mismatch); return }
    submitting.current = true; setBusy(true)
    try {
      const result = reset ? await resetPassword(password) : await requestPasswordReset(email.trim())
      if (result.error) { setError(reset ? c.retry : c.error); return }
      setDone(true); setPassword(''); setConfirmation('')
      if (reset) toast.success({ vi: 'Đã đặt lại mật khẩu. Bạn đã đăng nhập.', en: 'Password reset. You are signed in.' })
      else toast.info({ vi: 'Đã gửi email đặt lại mật khẩu, nếu email này có tài khoản.', en: 'Reset email sent if this address has an account.' })
    } catch { setError(c.error) }
    finally { submitting.current = false; setBusy(false) }
  }
  return <section className="account-step"><div className="rise shadow-soft">
    <span className="eyebrow">FoodTrip · {lang === 'en' ? 'Account' : 'Tài khoản'}</span>
    <h1 className="mb-4 mt-2 text-2xl font-bold">{reset ? c.reset : c.forgot}</h1>
    {done ? <><p role="status" className="text-herb">{reset ? c.saved : c.sent}</p>{reset && <Link to="/account" className="mt-5 inline-flex w-full rounded-full bg-chili px-5 py-3 font-semibold text-chili-ink">{lang === 'en' ? 'Continue to my account' : 'Tiếp tục vào tài khoản'}</Link>}</>
      : reset && loading ? <p role="status">{c.loading}</p>
      : reset && !recovery ? <p role="alert">{c.invalid}</p>
      : <form onSubmit={submit} className="space-y-4"><fieldset disabled={busy} className="min-w-0 space-y-4">
        {!reset ? <><p className="text-ink-muted">{c.hint}</p><label className="block text-sm font-semibold">{c.email}<input className={FIELD} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label></>
          : <><div><label className="block text-sm font-semibold">{c.password}<input className={FIELD} type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="reset-password-rules" /></label><PasswordStrength id="reset-password-rules" password={password} lang={lang} /></div><label className="block text-sm font-semibold">{c.confirm}<input className={FIELD} type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></label></>}
        {error && <p role="alert" className="text-chili">{error}</p>}
        <button className="w-full rounded-full bg-chili px-5 py-3 font-semibold text-chili-ink disabled:opacity-50">{busy ? c.busy : reset ? c.save : c.send}</button>
      </fieldset></form>}
    <div className="mt-6 flex flex-wrap gap-4 text-sm underline"><Link to="/">{c.home}</Link>{reset && !done && <Link to="/forgot-password">{c.request}</Link>}</div>
  </div></section>
}
