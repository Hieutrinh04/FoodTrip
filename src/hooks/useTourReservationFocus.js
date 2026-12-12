import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

/** Follow notification links once; background refreshes must not move the page. */
export function useTourReservationFocus(rows, partner = false) {
  const { search } = useLocation()
  const selected = new URLSearchParams(search).get(partner ? 'reservation' : 'tourReservation')
  const visited = useRef(null)
  const prefix = partner ? 'partner-tour-' : 'customer-tour-'
  useEffect(() => {
    if (!selected) { visited.current=null; return }
    if (visited.current===selected || !rows?.some(r=>r.id===selected)) return
    const element=document.getElementById(prefix+selected)
    if(element){element.scrollIntoView({block:'center',behavior:'instant'});visited.current=selected}
  }, [selected, rows, prefix])
  return { selected, prefix }
}
