import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, EnvelopeSimple } from '@phosphor-icons/react'
import { useAuth } from '../auth/AuthContext.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import { CONFIRM_PATH, consumeAuthReturn } from '../lib/authEmail.js'

const C = {
  vi: {
    title: 'Xác nhận tài khoản', checking: 'Đang kiểm tra xác nhận email…',
    done: 'Email của bạn đã được xác nhận', ready: 'Bạn đã đăng nhập. Tiếp tục để quay lại FoodTrip.', next: 'Tiếp tục',
    invalid: 'Chưa xác nhận được email', hint: 'Liên kết có thể đã hết hạn, đã được dùng hoặc chưa hoàn tất. Bạn có thể đăng nhập nếu đã xác nhận email, hoặc yêu cầu một email mới.',
    retry: 'Đăng nhập / Gửi lại email', resendHint: 'Để nhận lại email xác nhận, nhập địa chỉ email rồi bấm “Gửi lại email xác nhận”. Không cần nhập mật khẩu cho thao tác này.',
    unavailable: 'Tính năng tài khoản hiện chưa sẵn sàng. Vui lòng thử lại sau.', network: 'Chưa kiểm tra được phiên đăng nhập. Kiểm tra kết nối rồi thử lại.', reload: 'Thử lại', home: 'Về trang chủ',
  },
  en: {
    title: 'Confirm your account', checking: 'Checking your email confirmation…',
    done: 'Your email is confirmed', ready: 'You are signed in. Continue to return to FoodTrip.', next: 'Continue',
    invalid: 'Could not confirm your email', hint: 'The link may have expired, been used or not completed. Sign in if you already confirmed your email, or request a new email.',
    retry: 'Sign in / Resend email', resendHint: 'To request a new confirmation email, enter your email and click “Resend confirmation email”. You do not need a password for this action.',
    unavailable: 'Accounts are currently unavailable. Please try again later.', network: 'Could not check your session. Check your connection and retry.', reload: 'Retry', home: 'Back to home',
  },
}

function linkHasError() {
  if (typeof window === 'undefined') return false
  const query = new URLSearchParams(window.location.search)
  const hash = new URLSearchParams(window.location.hash.slice(1))
  return ['error', 'error_code', 'error_description'].some((key) => query.has(key) || hash.has(key))
}

export default function AuthConfirmation() {
  const { user, loading, authError, hasAuth } = useAuth()
  const toast = useToast()
  const { lang } = useLanguage()
  const c = C[lang]
  const [linkError] = useState(linkHasError)
  const [destination, setDestination] = useState('/account')
  const [authOpen, setAuthOpen] = useState(false)
  const handled = useRef(false)
  const confirmed = Boolean(user?.email_confirmed_at)
  // Supabase's client consumes the implicit session URL. Do not re-verify an OTP
  // or exchange tokens a second time during React Strict Mode.
  useEffect(() => {
    if (loading || handled.current) return
    window.history.replaceState(window.history.state, '', CONFIRM_PATH)
    if (confirmed && !linkError) {
      handled.current = true
      toast.success({ vi: 'Xác nhận email thành công. Bạn đã đăng nhập.', en: 'Email confirmed. You are signed in.' })
      try { setDestination(consumeAuthReturn(window.localStorage)) } catch { /* Continue to account if storage is unavailable. */ }
    }
  }, [loading, confirmed, linkError, toast])
  return <section className="mx-auto max-w-lg px-5 py-16"><div className="rise rounded-2xl border border-line bg-surface p-6 shadow-soft">
    {confirmed && !linkError ? <CheckCircle size={36} className="text-herb" /> : <EnvelopeSimple size={36} className="text-chili" />}
    <h1 className="my-4 text-3xl font-bold">{loading ? c.title : confirmed && !linkError ? c.done : c.invalid}</h1>
    {loading ? <p role="status" className="text-ink-muted">{c.checking}</p>
      : confirmed && !linkError ? <><p role="status" className="text-ink-muted">{c.ready}</p><Link to={destination} className="mt-6 inline-flex rounded-full bg-chili px-5 py-3 font-semibold text-chili-ink">{c.next}</Link></>
        : <><p role="alert" className="text-ink-muted">{!hasAuth ? c.unavailable : authError && !linkError ? c.network : c.hint}</p>{hasAuth && <button type="button" onClick={() => authError && !linkError ? window.location.reload() : setAuthOpen(true)} className="mt-6 rounded-full bg-chili px-5 py-3 font-semibold text-chili-ink">{authError && !linkError ? c.reload : c.retry}</button>}</>}
    <Link to="/" className="mt-5 block text-sm text-chili underline">{c.home}</Link>
  </div>{authOpen && <AuthModal onClose={() => setAuthOpen(false)} reason={c.resendHint} initialVerification />}</section>
}
