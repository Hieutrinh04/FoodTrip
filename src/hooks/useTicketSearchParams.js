import { useCallback } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'

export function useTicketSearchParams(type) {
  const [params, setParams] = useSearchParams()
  const { pathname } = useLocation()
  const update = useCallback((next, options) => {
    const result = new URLSearchParams(pathname === '/tickets' ? { type } : {})
    for (const [key, value] of new URLSearchParams(typeof next === 'function' ? next(params) : next)) result.set(key, value)
    setParams(result, options)
  }, [pathname, type, params, setParams])
  return [params, update]
}
