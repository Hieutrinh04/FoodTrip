import { lightEffects } from '../../lib/motionPreference.js'
import { useLayoutEffect, useRef } from 'react'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { Outlet, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import Nav from './Nav.jsx'
import Footer from './Footer.jsx'
import { useMotionPreference } from '../../motion/MotionPreference.jsx'
import { pageVariants } from '../../motion/variants.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import GuestLoginBar, { useGuestBarVisible } from '../auth/GuestLoginBar.jsx'
import AssistantLauncher from '../assistant/AssistantLauncher.jsx'
import WorkspaceBar from '../portal/WorkspaceBar.jsx'
import SessionResumeBar from './SessionResumeBar.jsx'
import '../portal/Portal.css'

export default function Layout() {
  const location = useLocation()
  const { lang } = useLanguage()
  const { authError } = useAuth()
  const guestBar = useGuestBarVisible()
  const isExplore = location.pathname === '/explore'
  // Walking a landmark is full-screen play: its own chat and buttons fill the corners.
  const isWalk = location.pathname.startsWith('/explore/3d/')
  const is3D = isWalk || (isExplore && new URLSearchParams(location.search).get('view') === '3d')
  const mainRef = useRef(null)

  const { effective } = useMotionPreference()
  const previousPath = useRef(null)

  useLayoutEffect(() => {
    const changed = previousPath.current !== location.pathname
    previousPath.current = location.pathname
    if (changed) mainRef.current?.focus({ preventScroll: true })
    const top = () => window.scrollTo({ top: 0, behavior: 'instant' })
    if (!location.hash) {
      top()
      return
    }
    let id = location.hash.slice(1)
    try { id = decodeURIComponent(id) } catch { /* A literal % can be part of an id. */ }
    const seek = () => {
      const target = document.getElementById(id)
      if (!target) return false
      target.scrollIntoView({ behavior: changed ? 'instant' : 'auto' })
      return true
    }
    if (seek()) return
    if (changed) top()
    // Lazy route content may arrive later. Do not poll on every frame.
    const observer = new MutationObserver(() => { if (seek()) cleanup() })
    const timeout = window.setTimeout(cleanup, 2000)
    function cleanup() {
      observer.disconnect()
      window.clearTimeout(timeout)
    }
    observer.observe(document.body, { childList: true, subtree: true })
    return cleanup
  }, [location.pathname, location.hash])

  return (
    <div className={`min-h-dvh flex flex-col relative z-10 ${guestBar ? 'pb-36 md:pb-24' : ''}`}>
      <a href="#main-content" className="sr-only z-[60] rounded-xl bg-surface px-5 py-3 font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-3">Đến nội dung / Skip to content</a>
      <Nav />
      <WorkspaceBar />
      {!isWalk && <SessionResumeBar />}
      {/* A demo deployment's partners, tours and posts are sample data: say so on every page. */}
      {import.meta.env.VITE_DEMO_MODE === 'true' && (
        <div role="note" className="border-b border-lantern/40 bg-lantern/15 px-5 py-2 text-center font-display text-sm text-ink">
          {lang === 'vi'
            ? 'Dịch vụ mô phỏng có ghi chú trên đơn. QR có thể thu tiền thật. Kiểm tra số tiền và cách thanh toán trước khi chuyển.'
            : 'Simulated services are marked on your order. QR transfers can move real money. Check the amount and payment mode first.'}
        </div>
      )}
      {authError && <div role="alert" className="border-b border-line bg-paper-2 px-5 py-3 text-center text-sm">{lang === 'vi' ? 'Chưa kiểm tra được phiên đăng nhập.' : 'Could not check your session.'} <button className="underline" onClick={() => window.location.reload()}>{lang === 'vi' ? 'Tải lại' : 'Retry'}</button></div>}
      <motion.main
        id="main-content"
        data-site-motion={!is3D || undefined}
        key={isWalk ? 'walk-session' : location.pathname}
        ref={mainRef}
        tabIndex={-1}
        initial={effective === 'on' && !is3D && !lightEffects() ? 'initial' : false}
        animate="animate"
        variants={pageVariants}
        className="flex-1 outline-none"
      >
        <Outlet />
      </motion.main>
      {!isExplore && !isWalk && <Footer />}
      <GuestLoginBar />
      {!is3D && <AssistantLauncher />}
    </div>
  )
}
