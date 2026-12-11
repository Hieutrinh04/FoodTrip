import { Link, useLocation } from 'react-router-dom'
import { AirplaneTilt, Bus } from '@phosphor-icons/react'
import { rememberTransport, transportLink } from '../../lib/transportSession.js'

export default function TransportTabs({ lang = 'vi', draft = {} }) {
  const location = useLocation()
  const current = location.pathname === '/flights' || new URLSearchParams(location.search).get('type') === 'flight' ? 'flight' : 'bus'
  return <nav aria-label={lang === 'vi' ? 'Loại vé' : 'Ticket type'} className="mb-6 flex flex-wrap gap-2">
    {[[ 'bus', Bus, 'Xe khách', 'Buses' ],[ 'flight', AirplaneTilt, 'Máy bay Demo', 'Demo flights' ]].map(([type, Icon, vi, en]) =>
      <Link key={type} to={type === current ? location.pathname + location.search : transportLink(type, current, draft)} onClick={event => { if (type === current) event.preventDefault(); else rememberTransport(current, draft) }} aria-current={current === type ? 'page' : undefined} className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-5 py-2.5 font-utility text-sm font-semibold ${current === type ? 'border-chili bg-chili text-chili-ink' : 'border-line-strong bg-surface'}`}><Icon size={18} />{lang === 'vi' ? vi : en}</Link>)}
  </nav>
}
