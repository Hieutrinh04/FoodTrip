import { useRef, useState } from 'react'
import { BUTTON } from './buttonStyles.js'

// Its own classes: BUTTON's surface fill would win over a second fill and hide the text.
const CONFIRM = 'press inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-chili bg-chili px-4 py-2 font-utility text-sm font-semibold text-chili-ink hover:opacity-90 disabled:opacity-50'
const DANGER = 'inline-flex items-center gap-1.5 rounded-full border border-chili/40 px-3 py-1.5 font-utility text-2xs font-semibold text-chili transition-colors hover:bg-chili hover:text-chili-ink disabled:opacity-50'

/**
 * A small modal that asks for one piece of text — a note on a manual payment,
 * a payment code to match — and resolves with it, or null if cancelled.
 * With `choices` ([{ value, label }]) it also asks to pick one, and resolves
 * with { text, choice } instead.
 */
export function useInputDialog(t) {
  const [dialog, setDialog] = useState(null)
  const [value, setValue] = useState('')
  const [choice, setChoice] = useState(null)
  const resolveRef = useRef(null)
  const ask = (options) => new Promise((resolve) => {
    resolveRef.current = resolve
    setValue(options.initial ?? '')
    setChoice(options.choices?.[0]?.value ?? null)
    setDialog(options)
  })
  const close = (result) => {
    resolveRef.current?.(result)
    resolveRef.current = null
    setDialog(null)
  }
  const tooShort = dialog && value.trim().length < (dialog.minLength ?? 1)
  const element = dialog && (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="admin-dialog-title"
      onKeyDown={(e) => { if (e.key === 'Escape') close(null) }}>
      <form className="w-full max-w-[440px] rounded-2xl border border-line bg-surface p-5 shadow-lifted"
        onSubmit={(e) => { e.preventDefault(); if (!tooShort) close(dialog.choices ? { text: value.trim(), choice } : value.trim()) }}>
        <h2 id="admin-dialog-title" className="text-lg font-bold">{dialog.title}</h2>
        {dialog.body && <p className="mt-1.5 text-sm text-ink-muted">{dialog.body}</p>}
        <label className="mt-4 block font-utility text-micro uppercase tracking-wide text-ink-faint">{dialog.label}
          <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={dialog.placeholder}
            className="mt-1.5 w-full rounded-xl border border-line-strong bg-paper px-3.5 py-2.5 font-body text-md normal-case tracking-normal text-ink focus:border-chili" />
        </label>
        {dialog.choices && (
          <fieldset className="mt-4">
            <legend className="font-utility text-micro uppercase tracking-wide text-ink-faint">{dialog.choiceLabel}</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {dialog.choices.map((c) => (
                <label key={c.value} className={`cursor-pointer rounded-full border px-3 py-1.5 font-utility text-2xs font-semibold ${choice === c.value ? 'border-chili bg-chili/10 text-chili' : 'border-line-strong text-ink-muted'}`}>
                  <input type="radio" name="admin-dialog-choice" value={c.value} checked={choice === c.value} onChange={() => setChoice(c.value)} className="sr-only" />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => close(null)} className={BUTTON}>{t('Huỷ', 'Cancel')}</button>
          <button type="submit" disabled={tooShort} className={dialog.danger ? DANGER : CONFIRM}>{dialog.confirmLabel}</button>
        </div>
      </form>
    </div>
  )
  return [element, ask]
}
