import { Link } from 'react-router-dom'
import { ForkKnife, CubeFocus, Bus, Airplane, BookmarkSimple, UsersThree } from '@phosphor-icons/react'
import { useLanguage } from '../../i18n/LanguageContext.jsx'

const shortcuts = [
  ['/nearby', ForkKnife, 'Quán gần đây', 'Nearby food', 'bg-chili/10 text-chili'],
  ['/explore?view=3d', CubeFocus, 'Khám phá 3D', 'Explore in 3D', 'bg-herb/10 text-herb'],
  ['/tickets?type=bus', Bus, 'Vé xe khách', 'Bus tickets', 'bg-lantern/10 text-lantern'],
  ['/tickets?type=flight', Airplane, 'Vé máy bay', 'Flights', 'bg-sky-500/10 text-sky-700 dark:text-sky-300'],
  ['/community', UsersThree, 'Cộng đồng', 'Community', 'bg-violet-500/10 text-violet-700 dark:text-violet-300'],
  ['/saved', BookmarkSimple, 'Đã lưu', 'Saved', 'bg-rose-500/10 text-rose-700 dark:text-rose-300'],
]

export default function HeroPlanner() {
  const { lang } = useLanguage()
  return <nav aria-label={lang === 'vi' ? 'Tiện ích du lịch' : 'Travel shortcuts'}
    className="ft-shortcuts mt-4 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
    {shortcuts.map(([to, Icon, vi, en, color]) => (
      <Link key={to} to={to}
        className="group flex flex-col items-center justify-center gap-2 lg:flex-row rounded-2xl border border-line bg-surface px-1 py-3 text-center text-xs font-bold transition-colors hover:border-chili hover:text-chili min-[360px]:text-sm sm:py-3 sm:text-base lg:text-sm xl:text-base">
        <span className={'grid size-9 shrink-0 place-items-center rounded-xl sm:size-10 ' + color}><Icon size={23} weight="duotone" /></span>
        {lang === 'vi' ? vi : en}
      </Link>
    ))}
  </nav>
}
