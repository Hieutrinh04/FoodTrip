import { Link, Outlet } from 'react-router-dom'
import { ArrowSquareOut, MoonStars, ShieldCheck, SignOut, SunDim, Translate } from '@phosphor-icons/react'
import LogoMark from '../ui/LogoMark.jsx'
import NotificationBell from '../layout/NotificationBell.jsx'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { useTheme } from '../../hooks/useTheme.js'
import { usePageMeta } from '../../hooks/usePageMeta.js'
import { useIdleSignOut } from '../../hooks/useIdleSignOut.js'
import '../portal/Portal.css'
import './AdminRecords.css'

const ICON = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full font-display text-sm font-semibold transition-colors hover:bg-paper-2 sm:px-3'

export default function AdminLayout() {
  const { lang, toggleLang } = useLanguage()
  const { effectiveTheme, toggleTheme } = useTheme()
  const { user, hasAuth, signOut } = useAuth()
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  usePageMeta({ title: t('Quản trị FoodTrip', 'FoodTrip administration') })
  // An admin tab left open on a shared computer does not stay an admin session.
  useIdleSignOut()
  return (
    <div className="min-h-dvh bg-paper font-display">
      <a href="#admin-content" className="sr-only z-[60] rounded-xl bg-surface px-5 py-3 font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-3">{t('Đến nội dung', 'Skip to content')}</a>
      <header className="ft-admin-header sticky top-0 z-40 border-b border-line bg-surface text-ink">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-1 px-2 sm:gap-3 sm:px-5 md:px-8">
          <Link to="/admin" className="flex items-center gap-2.5" aria-label={t('Trang quản trị', 'Admin home')}>
            <LogoMark />
            <span className="hidden font-bold min-[362px]:inline sm:text-xl"><span className="text-chili">Food</span>Trip</span>
            <span className="hidden items-center gap-1 rounded-full bg-herb/10 px-2.5 py-1.5 text-xs font-bold text-herb min-[480px]:inline-flex"><ShieldCheck size={12} weight="fill" />{t('Quản trị', 'Admin')}</span>
          </Link>
          <div className="ml-auto flex items-center gap-0 sm:gap-1">
            {user && <span className="hidden max-w-[220px] truncate text-sm text-ink-muted lg:inline" title={user.email}>{user.email}</span>}
            <button type="button" onClick={toggleLang} aria-label={t('Đổi ngôn ngữ', 'Change language')} className={ICON}><Translate className="hidden sm:block" size={18} />{lang.toUpperCase()}</button>
            <button type="button" onClick={toggleTheme} aria-label={t('Đổi giao diện sáng / tối', 'Toggle light / dark')} className={ICON}>{effectiveTheme === 'dark' ? <MoonStars size={19} /> : <SunDim size={19} />}</button>
            {hasAuth && user && <div className="text-ink"><NotificationBell key={user.id} lang={lang} /></div>}
            <a href="/" target="_blank" rel="noopener" aria-label={t('Trang người dùng','Public site')} className={ICON}><ArrowSquareOut size={19} /><span className="hidden sm:inline">{t('Trang người dùng', 'Public site')}</span></a>
            {hasAuth && user && <button type="button" onClick={signOut} aria-label={t('Đăng xuất','Sign out')} className={ICON + " text-chili"}><SignOut size={19} /><span className="hidden sm:inline">{t('Đăng xuất', 'Sign out')}</span></button>}
          </div>
        </div>
      </header>
      <main id="admin-content" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
    </div>
  )
}
