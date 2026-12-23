import './TransportTabs.css'
import { PageTitle } from '../account/PersonalPage.jsx'
import { Link, useLocation } from 'react-router-dom'
import { AirplaneTilt, Bus } from '@phosphor-icons/react'
import { rememberTransport, transportLink } from '../../lib/transportSession.js'
import { resetPlannerTicketDraft } from '../../lib/plannerTicketDraft.js'
import { useAuth } from '../../auth/AuthContext.jsx'

export default function TransportTabs({ lang = 'vi', draft = {}, title }) {
  const location = useLocation()
  const { user } = useAuth()
  const current = location.pathname === '/flights' || new URLSearchParams(location.search).get('type') === 'flight' ? 'flight' : 'bus'
  return <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <PageTitle icon={current === 'bus' ? Bus : AirplaneTilt} title={title} />
    <nav aria-label={lang === 'vi' ? 'Loại vé' : 'Ticket type'} className="grid w-full sm:w-80 grid-cols-2 gap-1 rounded-full border border-line bg-surface p-1">
    {[[ 'bus', Bus, 'Xe khách', 'Buses' ],[ 'flight', AirplaneTilt, "Máy bay", "Flights" ]].map(([type, Icon, vi, en]) =>
      <Link key={type} to={type === current ? location.pathname + location.search : transportLink(type, current, draft)} onClick={event => { if (type === current) event.preventDefault(); else { resetPlannerTicketDraft(user?.id, event.currentTarget.getAttribute('href')); rememberTransport(current, draft) } }} aria-current={current === type ? 'page' : undefined} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-2 py-2.5 text-sm font-semibold ${current === type ? 'bg-chili text-chili-ink' : 'text-ink-muted hover:bg-paper'}`}><Icon size={18} />{lang === 'vi' ? vi : en}</Link>)}
    </nav>
  </header>
}

export function JourneyType({ lang, name, roundTrip, onChange }) {
  const vi = lang === 'vi'
  return <fieldset className="mb-4 flex min-w-0 flex-wrap gap-2">
    <legend className="sr-only">{vi ? 'Loại hành trình' : 'Trip type'}</legend>
    {[false, true].map(value => (
      <label key={String(value)} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm font-semibold focus-within:ring-2 focus-within:ring-herb/40 ${roundTrip === value ? 'border-herb bg-herb/10 text-herb' : 'border-line hover:border-herb'}`}>
        <input type="radio" name={name} checked={roundTrip === value} onChange={() => onChange(value)} className="size-4 accent-herb" />
        {value ? (vi ? 'Khứ hồi' : 'Round trip') : (vi ? 'Một chiều' : 'One way')}
      </label>
    ))}
  </fieldset>
}
