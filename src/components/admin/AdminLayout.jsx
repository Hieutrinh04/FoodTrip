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

const ICON = 'flex h-9 items-center justify-center gap-1.5 rounded-full border border-white/25 px-2 sm:px-3 font-utility text-xs font-semibold text-white/90 transition-colors hover:border-white hover:text-white'

/**
 * The administration area's own frame, apart from the traveller site: a dark
 * admin bar (who is signed in, language, theme, notifications, sign out and a
 * link back to the public site) and nothing of the public chrome — no site
 * menu, footer, assistant or sign-in prompts. Access is checked by the admin
 * page itself against the database.
 */
export default function AdminLayout() {
  const { lang, toggleLang } = useLanguage()
  const { effectiveTheme, toggleTheme } = useTheme()
  const { user, hasAuth, signOut } = useAuth()
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  usePageMeta({ title: t('Quản trị FoodTrip', 'FoodTrip administration') })
  // An admin tab left open on a shared computer does not stay an admin session.
  useIdleSignOut()
  return (
    <div className="min-h-dvh bg-paper">
      <a href="#admin-content" className="sr-only z-[60] rounded-xl bg-surface px-5 py-3 font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-3">{t('Đến nội dung', 'Skip to content')}</a>
      <header className="sticky top-0 z-40 bg-[#17130f] text-white shadow-soft">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-2 px-3 sm:gap-3 sm:px-5 md:px-8">
          <Link to="/admin" className="flex items-center gap-2.5" aria-label={t('Trang quản trị', 'Admin home')}>
            <LogoMark />
            <span className="hidden font-display text-lg font-bold sm:inline">FoodTrip</span>
            <span className="hidden items-center gap-1 rounded-full bg-chili px-2.5 py-0.5 font-utility text-2xs font-bold uppercase tracking-wide text-chili-ink sm:inline-flex"><ShieldCheck size={12} weight="fill" />{t('Quản trị', 'Admin')}</span>
          </Link>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {user && <span className="hidden max-w-[220px] truncate font-utility text-xs text-white/70 md:inline" title={user.email}>{user.email}</span>}
            <button type="button" onClick={toggleLang} aria-label={t('Đổi ngôn ngữ', 'Change language')} className={ICON}><Translate size={14} />{lang.toUpperCase()}</button>
            <button type="button" onClick={toggleTheme} aria-label={t('Đổi giao diện sáng / tối', 'Toggle light / dark')} className={`${ICON} w-9 px-0`}>{effectiveTheme === 'dark' ? <MoonStars size={16} /> : <SunDim size={16} />}</button>
            {hasAuth && user && <div className="text-white"><NotificationBell key={user.id} lang={lang} /></div>}
            <a href="/" target="_blank" rel="noopener" aria-label={t('Trang người dùng','Public site')} className={ICON}><ArrowSquareOut size={14} /><span className="hidden sm:inline">{t('Trang người dùng', 'Public site')}</span></a>
            {hasAuth && user && <button type="button" onClick={signOut} aria-label={t('Đăng xuất','Sign out')} className={ICON}><SignOut size={14} /><span className="hidden sm:inline">{t('Đăng xuất', 'Sign out')}</span></button>}
          </div>
        </div>
      </header>
      <main id="admin-content" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
    </div>
  )
}
