import { NavLink } from 'react-router-dom'
import { AirplaneTilt, Bus } from '@phosphor-icons/react'

export default function TransportTabs({ lang = 'vi' }) {
  return <nav aria-label={lang === 'vi' ? 'Loại vé' : 'Ticket type'} className="mb-6 flex flex-wrap gap-2">
    {[[ '/bus', Bus, 'Xe khách', 'Buses' ],[ '/flights', AirplaneTilt, 'Máy bay Demo', 'Demo flights' ]].map(([to, Icon, vi, en]) =>
      <NavLink key={to} to={to} className={({ isActive }) => `inline-flex min-h-11 items-center gap-2 rounded-full border px-5 py-2.5 font-utility text-sm font-semibold ${isActive ? 'border-chili bg-chili text-chili-ink' : 'border-line-strong bg-surface'}`}><Icon size={18} />{lang === 'vi' ? vi : en}</NavLink>)}
  </nav>
}
