import { useCallback, useEffect, useMemo } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { recallTransport, rememberTransport } from '../lib/transportSession.js'

export function useTicketSearchParams(type) {
  const [params, setParams] = useSearchParams()
  const { pathname } = useLocation()
  const effective = useMemo(() => {
    if (['from', 'to', 'date', 'back', 'people', 'operator'].some(key => params.has(key))) return params
    return new URLSearchParams({ ...recallTransport(type), ...Object.fromEntries(params) })
  }, [params, type])
  const update = useCallback((next, options) => {
    const result = new URLSearchParams(pathname === '/tickets' ? { type } : {})
    for (const [key, value] of new URLSearchParams(typeof next === 'function' ? next(params) : next)) result.set(key, value)
    setParams(result, options)
  }, [pathname, type, params, setParams])
  useEffect(() => {
    if (effective.toString() !== params.toString()) update(effective, { replace: true })
    if (params.get('from') && params.get('to') && params.get('date')) rememberTransport(type, Object.fromEntries(params))
  }, [params, effective, type, update])
  return [effective, update]
}
