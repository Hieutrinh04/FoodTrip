import { useCallback, useEffect, useRef, useState } from 'react'

/** Keep one resource current while visible, without losing its last good data.
 * Scope the owning component by account/resource ID. A mutation invalidates all
 * older reads, so a slow poll cannot restore a ticket that has just been cancelled.
 */
export function useBusResource(loader, intervalMs = 0) {
  const [state, setState] = useState({ data: null, error: null })
  const live = useRef(false)
  const sequence = useRef(0)
  const pending = useRef(null)
  const invalidate = useCallback(() => {
    ++sequence.current
    pending.current = null
  }, [])
  const refresh = useCallback(async () => {
    const request = ++sequence.current
    pending.current = request
    try {
      const data = await loader()
      if (live.current && request === sequence.current) setState({ data, error: null })
    } catch (error) {
      if (live.current && request === sequence.current) setState((s) => ({ ...s, error }))
    } finally {
      if (pending.current === request) pending.current = null
    }
  }, [loader])
  const commit = useCallback((data) => {
    invalidate()
    if (live.current) setState({ data, error: null })
  }, [invalidate])
  useEffect(() => {
    live.current = true
    refresh()
    const resume = () => { if (document.visibilityState !== 'hidden') refresh() }
    window.addEventListener('focus', resume)
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      live.current = false
      invalidate()
      window.removeEventListener('focus', resume)
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [refresh, invalidate])
  useEffect(() => {
    if (!intervalMs) return undefined
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden' && pending.current === null) refresh()
    }, intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs, refresh])
  return { ...state, refresh, commit }
}
