import { useState } from 'react'
import { Check, Copy } from '@phosphor-icons/react'

/** One transfer detail (bank, account, amount, note) with a copy button. */
export default function CopyRow({ label, value, display = value, note, strong = false, c }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(value))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard blocked — the value is on screen to copy by hand */ }
  }
  return (
    <div className="border-b border-dashed border-line py-3 last:border-0">
      <div className="font-utility text-micro uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <span className={`min-w-0 break-all ${strong ? 'font-utility text-lg font-bold text-chili' : 'text-md font-semibold'}`}>{display}</span>
        <button type="button" onClick={copy} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1.5 font-utility text-2xs font-semibold transition-colors hover:border-chili hover:text-chili">
          {copied ? <Check size={13} /> : <Copy size={13} />}{copied ? c.copied : c.copy}
        </button>
      </div>
      {note && <p className="mt-1 text-2xs text-ink-muted">{note}</p>}
    </div>
  )
}
