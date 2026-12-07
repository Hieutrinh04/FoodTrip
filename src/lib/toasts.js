// On-screen notices ("Đăng nhập thành công", "Đã lưu lịch trình"): the pure part,
// kept apart from React so it can be tested on its own.

export const TOAST_KINDS = ['success', 'error', 'info']
export const MAX_TOASTS = 3

/** How long a notice stays: errors stay longer, long messages a little longer. */
export function toastDuration(kind, text = '') {
  const base = kind === 'error' ? 6000 : 3500
  return base + Math.min(3000, Math.max(0, text.length - 40) * 40)
}

/** A message is a string or { vi, en }; the visitor's language wins, Vietnamese otherwise. */
export function toastText(message, lang = 'vi') {
  if (message == null) return ''
  if (typeof message === 'string') return message
  return message[lang] ?? message.vi ?? message.en ?? ''
}

/**
 * Adds a notice to the list. The same text shown again replaces the older copy
 * (a double click must not stack two "Đã lưu"), and only the newest few stay.
 */
export function pushToast(list, toast, max = MAX_TOASTS) {
  const key = `${toast.kind}:${toastText(toast.message, 'vi')}`
  const rest = list.filter((t) => `${t.kind}:${toastText(t.message, 'vi')}` !== key)
  return [...rest, toast].slice(-max)
}
