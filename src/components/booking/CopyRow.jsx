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
      <div className="text-xs font-medium text-ink-muted">{label}</div>
      <div className="flex items-center justify-between gap-2">
        <span className={`min-w-0 select-all tabular-nums [overflow-wrap:anywhere] ${strong ? 'font-utility text-lg font-bold text-chili' : 'text-md font-semibold'}`}>{display}</span>
        <button type="button" onClick={copy} aria-label={(copied ? c.copied : c.copy) + ' · ' + label} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-herb/10 px-3 py-2 text-xs text-herb font-semibold transition-colors hover:bg-herb/20">
          {copied ? <Check size={17} /> : <Copy size={17} />}<span className="max-sm:sr-only" aria-live="polite">{copied ? c.copied : c.copy}</span>
        </button>
      </div>
      {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
    </div>
  )
}
