import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribeBookingChanges } from '../lib/bookingChanges.js'

/** Keep one resource current while visible, without losing its last good data.
 * Scope the owning component by account/resource ID. A mutation invalidates all
 * older reads, so a slow poll cannot restore a ticket that has just been cancelled.
 */
export function useBusResource(loader, intervalMs = 0) {
  const [state, setState] = useState({ data: null, error: null })
  const live = useRef(false)
  const sequence = useRef(0)
  const pending = useRef(null)
  const waiting = useRef(new Map())
  const invalidate = useCallback(() => {
    ++sequence.current
    pending.current = null
    for (const cancel of waiting.current.values()) cancel()
    waiting.current.clear()
  }, [])
  const refresh = useCallback(async () => {
    const request = ++sequence.current
    pending.current = request
    let deadline
    try {
      const data = await Promise.race([
        Promise.resolve().then(loader),
        new Promise((_, reject) => {
          waiting.current.set(request, () => reject(new Error('read-superseded')))
          deadline = setTimeout(() => reject(new Error('read-timeout')), 15000)
        }),
      ])
      if (live.current && request === sequence.current) setState({ data, error: null })
    } catch (error) {
      if (live.current && request === sequence.current) setState((s) => ({ ...s, error }))
    } finally {
      clearTimeout(deadline)
      waiting.current.delete(request)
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
    const unsubscribe=subscribeBookingChanges(refresh)
    return () => {
      live.current = false
      invalidate()
      unsubscribe()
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
