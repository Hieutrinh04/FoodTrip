import { useEffect, useRef } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { ADMIN_IDLE_MINUTES, ADMIN_WARN_MINUTES, idleState } from '../lib/idle.js'

const EVENTS = ['pointerdown', 'keydown', 'scroll', 'wheel', 'touchstart']

/**
 * Signs the account out after `minutes` without a click, key or scroll, with
 * a warning just before. For the admin pages: an admin tab left open on a
 * shared computer should not stay an admin session.
 */
export function useIdleSignOut(minutes = ADMIN_IDLE_MINUTES) {
  const { user, signOut } = useAuth()
  const toast = useToast()
  const last = useRef(0)
  const warned = useRef(false)

  useEffect(() => {
    if (!user) return undefined
    last.current = Date.now()
    warned.current = false
    const touch = () => { last.current = Date.now(); warned.current = false }
    for (const e of EVENTS) window.addEventListener(e, touch, { passive: true })
    const timer = setInterval(() => {
      const state = idleState(Date.now(), last.current, minutes * 60e3, ADMIN_WARN_MINUTES * 60e3)
      if (state === 'warn' && !warned.current) {
        warned.current = true
        toast.info({ vi: `Phiên quản trị sẽ tự đăng xuất sau ${ADMIN_WARN_MINUTES} phút nếu không có thao tác.`, en: `The admin session signs out in ${ADMIN_WARN_MINUTES} minutes without activity.` }, { duration: 15000 })
      } else if (state === 'expired') {
        clearInterval(timer)
        toast.info({ vi: 'Đã tự đăng xuất vì phiên quản trị không hoạt động quá lâu.', en: 'Signed out after the admin session sat idle too long.' }, { duration: 10000 })
        signOut()
      }
    }, 15e3)
    return () => { clearInterval(timer); for (const e of EVENTS) window.removeEventListener(e, touch) }
  }, [user?.id, minutes]) // eslint-disable-line react-hooks/exhaustive-deps
}
