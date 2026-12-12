import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CircleNotch, WarningCircle } from '@phosphor-icons/react'
import { useAuth } from '../auth/AuthContext.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import { OAUTH_CALLBACK_PATH, consumeAuthReturn } from '../lib/authEmail.js'

const C = {
  vi: {
    signing: 'Đang đăng nhập…', failed: 'Chưa đăng nhập được',
    cancelled: 'Bạn đã huỷ đăng nhập hoặc chưa cho phép FoodTrip truy cập tài khoản.',
    noEmail: 'Tài khoản mạng xã hội không cung cấp email. Hãy cho phép chia sẻ email hoặc đăng ký bằng email.',
    generic: 'Liên kết đăng nhập không hợp lệ hoặc đã hết hạn. Hãy thử lại.',
    retry: 'Thử lại', home: 'Về trang chủ',
  },
  en: {
    signing: 'Signing you in…', failed: 'Could not sign you in',
    cancelled: 'You cancelled the sign-in or did not allow FoodTrip to access your account.',
    noEmail: 'The social account did not share an email. Allow email sharing or sign up with email.',
    generic: 'The sign-in link is invalid or expired. Please try again.',
    retry: 'Try again', home: 'Back to home',
  },
}

/** The provider's error, if it sent one back (in the query or the hash). */
function providerError() {
  const query = new URLSearchParams(window.location.search)
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const get = (key) => query.get(key) ?? hash.get(key)
  const code = get('error')
  if (!code) return null
  const detail = (get('error_description') ?? '').slice(0, 300)
  const description = detail.toLowerCase()
  const kind = code === 'access_denied' && !/exchange|code/.test(description) ? 'cancelled' : /email/.test(description) ? 'noEmail' : 'generic'
  return { kind, detail: [code, get('error_code'), detail].filter(Boolean).join(' · ') }
}

/**
 * Where Google / Facebook send the browser back. The Supabase client reads the
 * session from the address on its own; this page waits for it, then returns
 * to the page the sign-in started from.
 */
export default function AuthCallback() {
  const { user, loading } = useAuth()
  const toast = useToast()
  const { lang } = useLanguage()
  const c = C[lang]
  const navigate = useNavigate()
  const [error] = useState(providerError)
  const [authOpen, setAuthOpen] = useState(false)
  const done = useRef(false)

  useEffect(() => {
    if (loading || done.current) return
    if (user && !error) {
      done.current = true
      let to = '/account'
      try { to = consumeAuthReturn(window.localStorage) } catch { /* fall back to the account page */ }
      toast.success({ vi: 'Đăng nhập thành công.', en: 'Signed in.' })
      navigate(to, { replace: true })
      return
    }
    // Tokens or codes in the address must not linger in the history.
    window.history.replaceState(window.history.state, '', OAUTH_CALLBACK_PATH)
  }, [loading, user, error, navigate, toast])

  const failed = error || (!loading && !user)
  return <section className="mx-auto max-w-lg px-5 py-16"><div className="rounded-2xl border border-line bg-surface p-6 shadow-soft">
    {failed ? <WarningCircle size={36} className="text-chili" /> : <CircleNotch size={36} className="animate-spin text-chili" />}
    <h1 className="my-4 text-3xl font-bold">{failed ? c.failed : c.signing}</h1>
    {failed && <>
      <p role="alert" className="text-ink-muted">{c[error?.kind ?? 'generic']}</p>
      {/* What the provider or Supabase actually said: what to look up when it keeps failing. */}
      {error?.detail && <p className="mt-2 break-words rounded-lg bg-paper-2 px-3 py-2 font-utility text-2xs text-ink-faint">{error.detail}</p>}
      <button type="button" onClick={() => setAuthOpen(true)} className="mt-6 rounded-full bg-chili px-5 py-3 font-semibold text-chili-ink">{c.retry}</button>
    </>}
    <Link to="/" className="mt-5 block text-sm text-chili underline">{c.home}</Link>
  </div>{authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}</section>
}
