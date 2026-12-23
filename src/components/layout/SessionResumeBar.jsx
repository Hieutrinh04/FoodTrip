import { useEffect, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ClockCounterClockwise } from '@phosphor-icons/react'
import ActivityBar from './ActivityBar.jsx'
import { useTripCart } from '../checkout/tripCartStore.js'
import { TripCartBar } from '../checkout/TripCartActions.jsx'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { clearPageDraft, draftPrefix, sessionDrafts } from '../../lib/sessionDrafts.js'

function kindOf(path) {
  if (typeof path !== 'string' || path.length > 2000 || path.startsWith('//')) return null
  const pathname = path.split(/[?#]/)[0]
  if (pathname === '/plan') return 'planner'
  if (pathname === '/bus' || pathname === '/tickets' || /^\/bus\/(trip|ticket|roundtrip)(\/|$)/.test(pathname)) return 'bus'
  if (/^\/flights(\/ticket\/[^/]+)?$/.test(pathname)) return 'flight'
  if (/^\/booking\/[^/]+$/.test(pathname) || /^\/pay\//.test(pathname)) return 'payment'
  if (/^\/tour\/[^/]+$/.test(pathname)) return 'tour'
  return null
}
const labels = {
  planner: ['Tạo lịch trình', 'Trip planner'], bus: ['Đặt vé', 'Tickets'],
  flight: ['Vé máy bay', 'Flight tickets'], payment: ['Đặt chỗ & thanh toán', 'Booking & payment'], tour: ['Đặt tour', 'Tour reservation'],
}

export default function SessionResumeBar() {
  const { user, loading } = useAuth(), { lang } = useLanguage(), location = useLocation()
  const cart = useTripCart()
  const key = draftPrefix(user?.id, '__resume')
  const saved = useSyncExternalStore(sessionDrafts.subscribe, () => sessionDrafts.read(key), () => undefined)
  const owner = user?.id
  const finished = useSyncExternalStore(sessionDrafts.subscribe, () =>
    sessionDrafts.read(draftPrefix(owner, 'planner:step')) === 5 &&
    Boolean(sessionDrafts.read(draftPrefix(owner, 'planner:days'))?.length), () => false)
  const path = location.pathname + location.search + location.hash
  useEffect(() => {
    if (loading) return
    const current = kindOf(path)
    if (finished && (current === 'planner' || (!current && kindOf(sessionDrafts.read(key)?.path) === 'planner'))) {
      sessionDrafts.removeKeys([key])
    } else if (current) sessionDrafts.write(key, { path })
  }, [key, loading, path, finished])

  // Keep the result usable on screen. Checkout still needs the snapshot until
  // the server has accepted the order, including retries after network errors.
  useEffect(() => {
    if (loading || !finished || cart.items.length || cart.pending) return
    if (sessionDrafts.read(draftPrefix(owner, 'planner:paymentReturn'))) return
    const clearPlan = () => clearPageDraft(owner, 'planner')
    if (location.pathname === '/plan') {
      window.addEventListener('pagehide', clearPlan)
      return () => window.removeEventListener('pagehide', clearPlan)
    }
    if (!kindOf(path) && !path.startsWith('/checkout')) clearPlan()
  }, [loading, finished, cart.items.length, cart.pending, owner, location.pathname, path])
  const kind = finished && kindOf(saved?.path) === 'planner' ? null : kindOf(saved?.path)
  const active = saved?.path === path
  if (loading || (!kind && !cart.items.length)) return null
  const plannerTour = active && kind === 'tour' && new URLSearchParams(location.search).get('source') === 'planner'
  const tourId = location.pathname.split('/')[2]
  const returnLabel = lang === 'vi' ? 'Quay lại lịch trình' : 'Back to itinerary'
  const vi = lang === 'vi'
  const action = plannerTour ? returnLabel : active ? (vi ? 'Tạm rời phiên' : 'Pause activity') : (vi ? 'Tiếp tục' : 'Continue')
  const href = plannerTour ? `/plan#tour-card-${tourId}` : active ? '/' : saved?.path
  return <ActivityBar key={location.key}>
    {kind && <aside aria-label={vi ? 'Tiếp tục thao tác gần đây' : 'Resume recent activity'}
      className="flex min-w-0 items-center gap-2">
      <ClockCounterClockwise aria-hidden="true" size={18} className="shrink-0 text-ink-muted" />
      <span className={`truncate text-sm font-semibold ${cart.items.length ? 'hidden sm:inline' : ''}`}>
        {labels[kind][vi ? 0 : 1]}
      </span>
      <Link to={href} className="inline-flex min-h-11 shrink-0 items-center text-xs font-semibold text-chili hover:underline sm:ml-2 sm:text-sm">
        {action}
      </Link>
    </aside>}
    <TripCartBar />
  </ActivityBar>
}
