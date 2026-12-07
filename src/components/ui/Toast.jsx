/* oxlint-disable react/only-export-components -- provider and its hook share one private context */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle, Info, WarningCircle, X } from '@phosphor-icons/react'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { pushToast, toastDuration, toastText } from '../../lib/toasts.js'

const ToastContext = createContext(null)

const STYLE = {
  success: { icon: CheckCircle, box: 'border-herb/40 bg-surface', icon_: 'text-herb' },
  error: { icon: WarningCircle, box: 'border-chili/50 bg-surface', icon_: 'text-chili' },
  info: { icon: Info, box: 'border-line-strong bg-surface', icon_: 'text-lantern' },
}

/**
 * Short on-screen notices after an action ("Đăng nhập thành công", "Đã lưu
 * lịch trình"). They sit above the page, survive navigation (the provider is
 * above the routes) and close by themselves; errors stay a little longer.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())
  const seq = useRef(0)

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts((list) => list.filter((t) => t.id !== id))
  }, [])

  const show = useCallback((kind, message, { duration } = {}) => {
    const id = ++seq.current
    setToasts((list) => pushToast(list, { id, kind, message }))
    const ms = duration ?? toastDuration(kind, toastText(message))
    timers.current.set(id, setTimeout(() => dismiss(id), ms))
    return id
  }, [dismiss])

  useEffect(() => {
    const all = timers.current
    return () => { for (const t of all.values()) clearTimeout(t) }
  }, [])

  const api = useMemo(() => ({
    success: (message, opts) => show('success', message, opts),
    error: (message, opts) => show('error', message, opts),
    info: (message, opts) => show('info', message, opts),
    dismiss,
  }), [show, dismiss])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport toasts={toasts} onClose={dismiss} />
    </ToastContext.Provider>
  )
}

function ToastViewport({ toasts, onClose }) {
  const { lang } = useLanguage()
  const closeLabel = lang === 'vi' ? 'Đóng thông báo' : 'Close notice'
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 top-[76px] z-[90] flex flex-col items-center gap-2 px-4">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const s = STYLE[t.kind] ?? STYLE.info
          const Icon = s.icon
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
              role={t.kind === 'error' ? 'alert' : 'status'}
              aria-live={t.kind === 'error' ? 'assertive' : 'polite'}
              data-toast={t.kind}
              className={`pointer-events-auto flex w-full max-w-[420px] items-start gap-3 rounded-2xl border px-4 py-3 text-sm text-ink shadow-lifted ${s.box}`}
            >
              <Icon size={20} weight="fill" className={`mt-0.5 shrink-0 ${s.icon_}`} />
              <p className="min-w-0 flex-1 font-semibold leading-snug">{toastText(t.message, lang)}</p>
              <button type="button" onClick={() => onClose(t.id)} aria-label={closeLabel} className="-mr-1 shrink-0 rounded-full p-1 text-ink-faint hover:text-ink"><X size={14} /></button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/** { success, error, info, dismiss }; each takes a string or { vi, en }. Outside the provider, a no-op. */
export function useToast() {
  return useContext(ToastContext) ?? NOOP
}

const NOOP = { success: () => 0, error: () => 0, info: () => 0, dismiss: () => {} }
