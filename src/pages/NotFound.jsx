import { NavLink } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import SplitHeadline from '../components/ui/SplitHeadline.jsx'

const C = {
  vi: { code: 'Lỗi 404', title: 'Lạc đường rồi!', body: 'Trang bạn tìm không tồn tại — quay lại và để FoodTrip dẫn đường.', cta: 'Về trang chủ', explore: 'Khám phá địa điểm' },
  en: { code: 'Error 404', title: 'You’ve wandered off the map!', body: 'That page doesn’t exist — head back and let FoodTrip guide the way.', cta: 'Back to home', explore: 'Explore places' },
}

/** A bowl that still steams while you find your way back. */
function SteamingBowl() {
  return (
    <div className="relative h-28 w-36" aria-hidden="true">
      <div className="steam absolute inset-x-0 top-0 flex justify-center gap-4">
        {[0, 1, 2].map((i) => <span key={i} className="block h-10 w-2.5 rounded-full bg-gradient-to-t from-ink-faint/50 to-transparent opacity-0" />)}
      </div>
      <svg viewBox="0 0 144 80" className="float-soft absolute inset-x-0 bottom-0 h-20 w-full">
        <ellipse cx="72" cy="30" rx="58" ry="10" fill="var(--paper-2)" stroke="var(--line-strong)" strokeWidth="2" />
        <path d="M14 30 Q18 72 72 74 Q126 72 130 30 Z" fill="var(--chili)" />
        <path d="M30 46 Q72 58 114 46" fill="none" stroke="var(--chili-ink)" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 9" />
        <rect x="96" y="2" width="5" height="40" rx="2.5" transform="rotate(22 98 22)" fill="var(--lantern)" />
        <rect x="106" y="4" width="5" height="40" rx="2.5" transform="rotate(30 108 24)" fill="var(--lantern)" />
      </svg>
    </div>
  )
}

export default function NotFound() {
  const { lang } = useLanguage()
  const c = C[lang]
  return (
    <div className="stagger-in mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-10 text-center md:py-16">
      <SteamingBowl />
      <span className="eyebrow text-ink-faint">{c.code}</span>
      <SplitHeadline text={c.title} className="text-3xl font-bold -mt-2 md:text-4xl" />
      <p className="text-ink-muted max-w-[46ch]">{c.body}</p>
      <div className="grid w-full gap-2 sm:flex sm:justify-center">
        <NavLink to="/" className="magnetic press shine inline-flex justify-center items-center gap-2 font-utility font-semibold text-md px-6 py-[13px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow">
          {c.cta}
        </NavLink>
        <NavLink to="/explore" className="magnetic press inline-flex justify-center items-center gap-2 font-utility font-semibold text-md px-6 py-[13px] rounded-full border-[1.5px] border-line-strong hover:border-chili hover:text-chili transition-colors">
          {c.explore}
        </NavLink>
      </div>
    </div>
  )
}
