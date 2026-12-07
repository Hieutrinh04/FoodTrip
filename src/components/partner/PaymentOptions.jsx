import { useState } from 'react'
import { QrCode, Storefront } from '@phosphor-icons/react'
import { PortalCard } from '../portal/PortalShell.jsx'

/**
 * How a partner lets its customers pay, as on Agoda: "pay now" through
 * FoodTrip, "pay at the place" straight to the partner, or the customer's
 * choice of both. At least one stays on; the database checks it too.
 *
 *   value      { online, direct }   what is on now
 *   onlineNote why paying online is unavailable, if it is (shown, switch disabled)
 *   copy       { title, intro, online:[title, body], direct:[title, body] }
 */
export default function PaymentOptions({ t, value, copy, onlineNote = '', onSave, explain }) {
  const [form, setForm] = useState(value)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const dirty = form.online !== value.online || form.direct !== value.direct
  const none = !form.online && !form.direct

  async function save(e) {
    e.preventDefault()
    if (none) return
    setBusy(true); setMessage(null)
    try { await onSave(form); setMessage({ ok: true, text: t('Đã lưu cách thanh toán.', 'Payment options saved.') }) }
    catch (err) { setMessage({ ok: false, text: explain ? explain(err) : String(err?.message ?? err) }) }
    setBusy(false)
  }

  const row = (key, Icon, [title, body], disabled = false) => (
    <label className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${form[key] ? 'border-chili/50 bg-chili/5' : 'border-line'}`}>
      <input type="checkbox" checked={form[key]} disabled={disabled || busy} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.checked }))} className="mt-1 accent-chili" />
      <span className="min-w-0 text-sm">
        <span className="flex items-center gap-1.5 font-semibold"><Icon size={15} />{title}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">{body}</span>
      </span>
    </label>
  )

  return (
    <PortalCard title={copy.title}>
      <form onSubmit={save} className="space-y-3">
        <p className="text-sm text-ink-muted">{copy.intro}</p>
        <div className="grid gap-2 md:grid-cols-2">
          {row('online', QrCode, copy.online, Boolean(onlineNote) && !form.online)}
          {row('direct', Storefront, copy.direct)}
        </div>
        {onlineNote && <p className="text-xs text-lantern">{onlineNote}</p>}
        {none && <p role="alert" className="text-xs text-chili">{t('Cần bật ít nhất một cách thanh toán.', 'Keep at least one way to pay.')}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={!dirty || none || busy} className="rounded-full bg-chili px-5 py-2 font-utility text-sm font-semibold text-chili-ink disabled:opacity-50">{busy ? t('Đang lưu…', 'Saving…') : t('Lưu', 'Save')}</button>
          {message && <span role="status" className={`text-xs ${message.ok ? 'text-herb' : 'text-chili'}`}>{message.text}</span>}
        </div>
      </form>
    </PortalCard>
  )
}
