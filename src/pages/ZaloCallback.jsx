import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CircleNotch, WarningCircle } from '@phosphor-icons/react'
import { supabase, supabaseConfig } from '../lib/supabaseClient.js'
import { consumeAuthReturn } from '../lib/authEmail.js'
import { ZALO_CALLBACK_PATH, takeZaloVerifier, zaloRedirect } from '../lib/zaloLogin.js'
import { useToast } from '../components/ui/Toast.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const C = {
  vi: { signing: 'Đang đăng nhập bằng Zalo…', failed: 'Chưa đăng nhập được bằng Zalo', cancelled: 'Bạn đã huỷ hoặc chưa cho phép FoodTrip dùng tài khoản Zalo.', expired: 'Phiên đăng nhập đã hết hạn. Hãy bấm đăng nhập bằng Zalo lần nữa.', generic: 'Zalo hoặc máy chủ chưa xác nhận được. Hãy thử lại sau.', home: 'Về trang chủ' },
  en: { signing: 'Signing in with Zalo…', failed: 'Could not sign in with Zalo', cancelled: 'You cancelled or did not allow FoodTrip to use your Zalo account.', expired: 'The sign-in expired. Choose Zalo sign-in again.', generic: 'Zalo or the server could not confirm it. Please try again later.', home: 'Back to home' },
}

/** Zalo sends the browser back here with ?code&state; trade them for a Supabase session. */
export default function ZaloCallback() {
  const { lang } = useLanguage()
  const c = C[lang]
  const toast = useToast()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const query = new URLSearchParams(window.location.search)
    window.history.replaceState(window.history.state, '', ZALO_CALLBACK_PATH)
    const code = query.get('code')
    if (!code) { setError(query.get('error') ? 'cancelled' : 'generic'); return }
    let verifier = null
    try { verifier = takeZaloVerifier(window.sessionStorage, query.get('state')) } catch { /* storage blocked */ }
    if (!verifier) { setError('expired'); return }
    if (!supabase) { setError('generic'); return }
    ;(async () => {
      try {
        const res = await fetch(`${supabaseConfig.url}/functions/v1/zalo-auth`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', apikey: supabaseConfig.anonKey },
          body: JSON.stringify({ code, verifier, redirectUri: zaloRedirect(window.location.origin) }),
        })
        const body = await res.json().catch(() => ({}))
        if (!res.ok || !body.tokenHash) { setError('generic'); return }
        const { error: otpError } = await supabase.auth.verifyOtp({ token_hash: body.tokenHash, type: 'magiclink' })
        if (otpError) { setError('generic'); return }
        let to = '/account'
        try { to = consumeAuthReturn(window.localStorage) } catch { /* account page */ }
        toast.success({ vi: 'Đăng nhập bằng Zalo thành công.', en: 'Signed in with Zalo.' })
        navigate(to, { replace: true })
      } catch { setError('generic') }
    })()
  }, [navigate, toast])

  return <section className="account-step"><div className="shadow-soft">
    {error ? <WarningCircle size={36} className="text-chili" /> : <CircleNotch size={36} className="animate-spin text-chili" />}
    <h1 className="mb-4 mt-2 text-2xl font-bold">{error ? c.failed : c.signing}</h1>
    {error && <p role="alert" className="text-ink-muted">{c[error]}</p>}
    <Link to="/" className="mt-3 w-full text-sm font-semibold text-herb hover:underline">{c.home}</Link>
  </div></section>
}
