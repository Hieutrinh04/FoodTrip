import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  House, Compass, ForkKnife, PlusCircle, UsersThree, BookmarkSimple, List, X, SunDim, MoonStars, Translate, UserCircle, SignOut, CaretDown, CaretRight, MapTrifold, Ticket, Bus, Sparkle, ShieldCheck, Buildings, Handshake,
} from '@phosphor-icons/react'
import { useAccess } from '../../auth/AccessContext.jsx'
import NotificationBell from './NotificationBell.jsx'
import MotionToggle from './MotionToggle.jsx'
import LogoMark from '../ui/LogoMark.jsx'
import Wordmark from '../ui/Wordmark.jsx'
import AuthModal from '../auth/AuthModal.jsx'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { useTheme } from '../../hooks/useTheme.js'
import { easeOut } from '../../motion/variants.js'
import { contactEmail, isZaloAccount, profileOf } from '../../lib/profile.js'
import './Nav.css'
import { avatarOf } from '../../lib/avatar.js'

const LABELS = {
  vi: {
    login: 'Đăng nhập', logout: 'Đăng xuất', account: 'Tài khoản', signedInAs: 'Đang đăng nhập',
    openMenu: 'Mở menu', closeMenu: 'Đóng menu', lang: 'Đổi ngôn ngữ', theme: 'Đổi giao diện sáng / tối',
    mainNav: 'Điều hướng chính', mobileNav: 'Điều hướng di động',
  },
  en: {
    login: 'Log in', logout: 'Log out', account: 'Account', signedInAs: 'Signed in as',
    openMenu: 'Open menu', closeMenu: 'Close menu', lang: 'Switch language', theme: 'Toggle light / dark',
    mainNav: 'Main navigation', mobileNav: 'Mobile navigation',
  },
}

// "Lịch trình AI" is not here on purpose: it pointed at /plan, the same page
// as the "Tạo lịch trình" button beside it, so the bar carried the one link
// twice and ran out of room for the rest.
const NAV_LINKS = [
  { to: '/', icon: House, label: { vi: 'Trang chủ', en: 'Home' } },
  { to: '/explore', icon: Compass, label: { vi: 'Khám phá', en: 'Explore' } },
  { to: '/nearby', icon: ForkKnife, label: { vi: 'Ăn gì gần đây?', en: 'Eat nearby' } },
  { to: '/share', icon: PlusCircle, label: { vi: 'Chia sẻ quán', en: 'Share a place' } },
  { to: '/community', icon: UsersThree, label: { vi: 'Cộng đồng', en: 'Community' } },
  { to: '/saved', icon: BookmarkSimple, label: { vi: 'Đã lưu', en: 'Saved' } },
]

// Pages that only mean something once signed in live in the account menu
// rather than the main bar.
const ACCOUNT_LINKS = [
  { to: '/account', icon: UserCircle, label: { vi: 'Tài khoản & công việc', en: 'Account & workspaces' } },
  { to: '/trips', icon: MapTrifold, label: { vi: 'Lịch trình của tôi', en: 'My trips' } },
  { to: '/bookings', icon: Ticket, label: { vi: 'Đặt chỗ của tôi', en: 'My bookings' } },
]

// Shown only to admins. Hiding it is a courtesy, not the protection: the
// database refuses every admin read and write to anyone else.
const ADMIN_LINK = { to: '/admin', icon: ShieldCheck, label: { vi: 'Quản trị', en: 'Admin' } }
// Shown to people who run a hotel on FoodTrip.
const PARTNER_LINK = { to: '/partner', icon: Buildings, label: { vi: 'Quản lý khách sạn', en: 'My hotel' } }
// For everyone not yet a partner: the way in, as Agoda's "List your property".
const JOIN_LINK = { to: '/hop-tac', icon: Handshake, label: { vi: 'Hợp tác với FoodTrip', en: 'Partner with FoodTrip' } }
// Shown to members of a tour operator (owner, manager or guide).
const TOUR_PARTNER_LINK = { to: '/partner/tours', icon: Buildings, label: { vi: 'Quản lý tour', en: 'My tours (operator)' } }
const BUS_PARTNER_LINK = { to: '/partner/bus', icon: Bus, label: { vi: 'Quản lý nhà xe', en: 'My bus company' } }
const ACCESS_LINK = { to: '/permissions', icon: ShieldCheck, label: { vi: 'Vai trò & quyền truy cập', en: 'Roles & permissions' } }

function accountLinks(access) {
  const tourLink = access.can('tour.manage') ? TOUR_PARTNER_LINK : { ...TOUR_PARTNER_LINK, to: '/partner/tours?view=guide', label: { vi: 'Đoàn hướng dẫn của tôi', en: 'My guiding groups' } }
  const bus = (access.buses ?? []).find((o) => access.can('bus.portal', { operatorId: o.id }))
  const busLinks = bus ? [{ ...BUS_PARTNER_LINK, to: `/partner/bus?operator=${encodeURIComponent(bus.id)}` }] : []
  return [...ACCOUNT_LINKS, ...(access.can('hotel.portal') ? [PARTNER_LINK] : []), ...(access.can('tour.portal') ? [tourLink] : []), ...busLinks, JOIN_LINK, ...(access.can('admin') ? [ADMIN_LINK] : []), ACCESS_LINK]
}

const CTA = { vi: 'Tạo lịch trình', en: 'Plan a trip' }

const ICON_BUTTON = 'ft-control rounded-full border border-line hover:border-chili'
const preference = 'ft-control ft-hint rounded-full'

function AccountPanel({ user, access, lang, close, mobile = false }) {
  const { name } = profileOf(user)
  const photo = avatarOf(user)
  const links = accountLinks(access)
  const role = mobile ? undefined : 'menuitem'
  return (
    <div className="p-2">
      <div className="flex items-center gap-3 rounded-xl bg-paper px-3 py-3">
        {photo
          ? <img className="size-11 rounded-full object-cover" src={photo} referrerPolicy="no-referrer" alt="" />
          : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-herb text-lg font-bold text-herb-ink">
              {(name[0] || user.email?.[0] || '?').toUpperCase()}
            </span>}
        <div className="min-w-0">
          <p className="truncate text-base font-bold">{name || LABELS[lang].account}</p>
          <p className="truncate text-sm font-normal text-ink-muted" title={contactEmail(user)}>{isZaloAccount(user) ? 'Zalo' : user.email}</p>
        </div>
      </div>
      <div className="my-2 grid grid-cols-2 gap-2">
        {links.filter(link => link.to === '/trips' || link.to === '/bookings').map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} role={role} onClick={close}
            className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-line p-2.5 text-center text-sm font-semibold hover:bg-paper aria-[current=page]:border-chili aria-[current=page]:bg-chili/5">
            <Icon weight="duotone" size={24} className={to === '/trips' ? 'text-herb' : 'text-chili'} />
            {label[lang]}
          </NavLink>
        ))}
      </div>
      <div className={mobile ? 'grid sm:grid-cols-2' : ''}>
        {links.filter(link => link.to !== '/trips' && link.to !== '/bookings').map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end role={role} onClick={close}
            className="flex min-h-11 items-center gap-2.5 rounded-xl px-2 py-2 text-sm font-semibold hover:bg-paper aria-[current=page]:text-chili">
            <Icon size={20} weight="duotone" className="shrink-0 text-ink-muted" />
            {label[lang]}
            <CaretRight size={14} className="ml-auto shrink-0 text-ink-muted" />
          </NavLink>
        ))}
      </div>
    </div>
  )
}

/**
 * The account control. It used to be a pill showing the email that signed the
 * user out the moment it was clicked — the most natural thing to click on to
 * see one's account was the one thing that ended the session. Now it opens a
 * menu, and signing out is a deliberate item inside it.
 */
function AccountMenu({ user, onSignOut, lang, closeMobile }) {
  const l = LABELS[lang]
  const [open, setOpen] = useState(false)
  const access = useAccess()
  const ref = useRef(null)
  const location = useLocation()

  // Close on navigation, on a click anywhere else, and on Escape.
  useEffect(() => setOpen(false), [location.pathname, location.search])
  useEffect(() => {
    if (!open) return undefined
    ref.current?.querySelector('[role="menuitem"]')?.focus()
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => {
      if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); return }
      if (!ref.current?.contains(document.activeElement)) return
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      const items = [...ref.current.querySelectorAll('[role="menuitem"]')]
      const at = items.indexOf(document.activeElement)
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      items[next]?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const initial = (profileOf(user).name[0] ?? user.email?.[0] ?? '?').toUpperCase()
  const photo = avatarOf(user)

  return (
    <div ref={ref} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }} className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => { closeMobile(); setOpen(v => !v) }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={l.account}
        data-hint={l.account}
        className={`${ICON_BUTTON} ft-hint pl-1 pr-2.5`}
      >
        {photo
          ? <img src={photo} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full object-cover" />
          : <span className="grid h-7 w-7 place-items-center rounded-full bg-chili text-2xs text-chili-ink">{initial}</span>}
        <CaretDown size={12} weight="bold" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <motion.div
          role="menu"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15, ease: easeOut }}
          aria-label={l.account}
          className="ft-popover absolute right-0 top-[calc(100%+12px)] w-[336px] max-w-[calc(100vw-40px)] overflow-y-auto"
        >
          <AccountPanel user={user} access={access} lang={lang} close={() => setOpen(false)} />
          <button
            type="button"
            role="menuitem"
            onClick={() => { setOpen(false); onSignOut() }}
            className="flex w-full items-center gap-2.5 border-t border-line px-4 py-3.5 text-sm font-semibold text-chili transition-colors hover:bg-chili/5"
          >
            <SignOut size={20} />
            {l.logout}
          </button>
        </motion.div>
      )}
    </div>
  )
}

export default function Nav() {
  const [open, setOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const { lang, toggleLang } = useLanguage()
  const { effectiveTheme, toggleTheme } = useTheme()
  const { user, hasAuth, signOut } = useAuth()
  const access = useAccess()
  const location = useLocation()
  const l = LABELS[lang]
  const onPlanner = location.pathname === '/plan'

  // Navigation resumes the current plan. Starting over is an explicit action
  // inside the planner, so returning here cannot discard an unfinished trip.
  function planTrip(event) {
    if (!onPlanner) return
    event.preventDefault()
    // The path does not change, so the mobile sheet would otherwise stay open.
    setOpen(false)
    // Resume the existing planner; its own New itinerary button starts over.
  }

  const menuButton = useRef(null)
  useEffect(() => setOpen(false), [location.pathname, location.search])
  useEffect(() => {
    if (!open) return
    const wide = window.matchMedia('(min-width: 80rem)')
    const close = () => setOpen(false)
    const escape = event => {
      if (event.key === 'Escape') {
        close()
        menuButton.current?.focus()
      }
    }
    wide.addEventListener('change', close)
    document.addEventListener('keydown', escape)
    return () => {
      wide.removeEventListener('change', close)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const dark = effectiveTheme === 'dark'
  const languageAction = lang === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'
  const themeAction = lang === 'vi' ? (dark ? 'Bật giao diện sáng' : 'Bật giao diện tối') : (dark ? 'Use light mode' : 'Use dark mode')
  const preferences = mobile => (
    <div className={mobile ? 'grid gap-1 sm:hidden' : 'hidden items-center rounded-full border border-line bg-paper/65 sm:flex'}>
      <button onClick={toggleLang} aria-label={l.lang} data-hint={languageAction} className={mobile ? 'ft-setting' : preference + ' px-2.5'}>
        <Translate size={18} />{mobile ? languageAction : lang.toUpperCase()}
      </button>
      <button onClick={toggleTheme} aria-label={l.theme} data-hint={themeAction} className={mobile ? 'ft-setting' : preference}>
        {dark ? <SunDim size={20} /> : <MoonStars size={19} />}{mobile && themeAction}
      </button>
      <MotionToggle lang={lang} expanded={mobile} className={mobile ? 'ft-setting' : preference} />
    </div>
  )

  return (
    <header className="ft-header no-print sticky top-0 z-50 border-b border-line bg-surface/95 font-display backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1640px] items-center gap-2 px-3 sm:h-[72px] sm:gap-4 sm:px-5 min-[100rem]:gap-6 min-[100rem]:px-8">
        <NavLink to="/" className="flex shrink-0 items-center gap-1 text-lg font-bold sm:gap-2 sm:text-xl">
          <LogoMark />
          <Wordmark />
        </NavLink>
        <nav className="hidden flex-1 items-center justify-center whitespace-nowrap xl:flex min-[100rem]:gap-1" aria-label={l.mainNav}>
          {NAV_LINKS.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} className="ft-nav-link">
              <Icon size={19} weight="duotone" />{label[lang]}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <NavLink to="/hop-tac" title={JOIN_LINK.label[lang]} aria-label={JOIN_LINK.label[lang]}
            className="hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-sm font-semibold text-herb hover:bg-herb/10 aria-[current=page]:bg-herb/10 xl:flex">
            <Handshake size={20} weight="duotone" />
            <span className="min-[100rem]:hidden">{lang === 'vi' ? 'Hợp tác' : 'Partner'}</span>
            <span className="hidden min-[100rem]:inline">{JOIN_LINK.label[lang]}</span>
          </NavLink>
          {preferences(false)}
          {hasAuth && user && <NotificationBell closeMobile={() => setOpen(false)} key={user.id} lang={lang} />}
          {hasAuth && (
            user ? (
              <AccountMenu closeMobile={() => setOpen(false)} user={user} onSignOut={signOut} lang={lang} />
            ) : (
              <button onClick={() => setAuthOpen(true)} className={`${ICON_BUTTON} hidden px-3.5 sm:flex`}>
                <UserCircle size={16} />
                {l.login}
              </button>
            )
          )}
          <NavLink
            to="/plan"
            onClick={planTrip}
            className="press hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-chili px-3 text-sm font-bold text-chili-ink transition-shadow hover:shadow-lifted min-[23rem]:inline-flex sm:hidden md:inline-flex md:px-4"
          >
            <Sparkle className="hidden sm:block" size={16} weight="fill" />
            {CTA[lang]}
          </NavLink>
          <button
            onClick={() => setOpen((v) => !v)}
            ref={menuButton}
            aria-label={open ? l.closeMenu : l.openMenu}
            aria-expanded={open}
            className="inline-flex size-10 items-center justify-center rounded-full bg-paper hover:text-chili xl:hidden"
          >
            {open ? <X size={24} /> : <List size={24} />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          className="ft-mobile-menu max-h-[calc(100dvh-64px)] overflow-y-auto overscroll-contain border-t border-line bg-surface shadow-lifted sm:max-h-[calc(100dvh-72px)] xl:hidden"
          aria-label={l.mobileNav}
        >
          <div className="mx-auto max-w-3xl px-4 py-4 text-sm font-semibold">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {NAV_LINKS.map(({to, icon: Icon, label}) => (
                <NavLink key={to} to={to} onClick={() => setOpen(false)} className="ft-nav-link ft-tile">
                  <Icon size={20} weight="duotone" />{label[lang]}
                </NavLink>
              ))}
            </div>
            <NavLink to="/plan" onClick={planTrip}
              className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full bg-chili text-chili-ink min-[23rem]:hidden sm:flex md:hidden">
              <Sparkle size={16} weight="fill" />{CTA[lang]}
            </NavLink>
            <div className="mt-4 border-y border-line py-3">
              {user ? (
                <AccountPanel mobile user={user} access={access} lang={lang} close={() => setOpen(false)} />
              ) : (
                <div className="grid sm:grid-cols-2">
                  {[JOIN_LINK, ACCESS_LINK].map(({to, icon: Icon, label}) => (
                    <NavLink key={to} to={to} end onClick={() => setOpen(false)} className="ft-nav-link">
                      <Icon size={19} weight="duotone" />{label[lang]}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-3 grid gap-2">
              {preferences(true)}
              {hasAuth && (
                user ? (
                  <button onClick={() => { signOut(); setOpen(false) }} className={`${ICON_BUTTON} min-h-11 px-3.5 text-chili`}>
                    <SignOut size={19} /> {l.logout}
                  </button>
                ) : (
                  <button onClick={() => { setOpen(false); setAuthOpen(true) }} className={`${ICON_BUTTON} ml-auto px-3.5`}>
                    <UserCircle size={16} /> {l.login}
                  </button>
                )
              )}
            </div>
          </div>
        </nav>
      )}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </header>
  )
}
