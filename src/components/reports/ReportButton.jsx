import { useId, useState } from 'react'
import { Flag } from '@phosphor-icons/react'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useLoginPrompt } from '../../auth/LoginPromptContext.jsx'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { NOTE_LIMIT, REPORT_REASONS, reportContent, reportPayload, reportResultText } from '../../lib/reports.js'

/**
 * “Báo cáo” on a piece of user content. Hidden on the viewer's own content
 * (the server also refuses it); a signed-out viewer is asked to log in.
 */
export default function ReportButton({ kind, id, ownerId, onLogin, className = '' }) {
  const { user } = useAuth()
  const { lang } = useLanguage()
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const openLogin = useLoginPrompt()
  const askLogin = onLogin ?? (() => openLogin(t('Đăng nhập để báo cáo nội dung', 'Log in to report content')))
  const formId = useId()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [state, setState] = useState({ busy: false, message: '', done: false })

  if (user && ownerId && ownerId === user.id) return null

  function toggle() {
    if (!user) { askLogin(); return }
    setOpen((value) => !value)
    setState((s) => (s.done ? s : { busy: false, message: '', done: false }))
  }

  async function submit(event) {
    event.preventDefault()
    if (state.busy) return
    try { reportPayload(kind, id, reason, note) } catch (err) {
      setState({ busy: false, done: false, message: err.code === 'reason' ? t('Hãy chọn một lý do.', 'Please choose a reason.') : reportResultText(err.code, t) })
      return
    }
    setState({ busy: true, message: '', done: false })
    try {
      const result = await reportContent(kind, id, reason, note)
      setState({ busy: false, done: ['ok', 'duplicate'].includes(result), message: reportResultText(result, t) })
    } catch (err) {
      setState({ busy: false, done: false, message: reportResultText(err.code, t) })
    }
  }

  return <div className={`ft-report ${className}`}>
    <button type="button" onClick={toggle} aria-expanded={open} aria-controls={open ? formId : undefined}
      className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-utility text-2xs font-semibold text-ink-faint transition-colors hover:text-chili focus-visible:text-chili">
      <Flag size={14} />{state.done ? t('Đã báo cáo', 'Reported') : t('Báo cáo', 'Report')}
    </button>
    {open && <form id={formId} onSubmit={submit} className="mt-2 rounded-xl border border-line bg-surface p-3 text-left text-sm">
      {state.done
        ? <p role="status" className="text-ink-muted">{state.message}</p>
        : <>
          <fieldset>
            <legend className="mb-1 font-semibold">{t('Nội dung này có vấn đề gì?', 'What is wrong with this content?')}</legend>
            {REPORT_REASONS.map((r) => <label key={r.id} className="flex items-center gap-2 py-0.5">
              <input type="radio" name={`${formId}-reason`} value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} />{r[lang] ?? r.vi}
            </label>)}
          </fieldset>
          <label className="mt-2 block">
            <span className="text-2xs text-ink-muted">{reason === 'other' ? t('Mô tả vấn đề (bắt buộc)', 'Describe the problem (required)') : t('Ghi chú thêm (không bắt buộc)', 'Extra detail (optional)')}</span>
            <textarea value={note} maxLength={NOTE_LIMIT} rows={2} onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-paper px-2 py-1.5 text-sm" />
          </label>
          {state.message && <p role="alert" className="mt-1 text-2xs text-chili">{state.message}</p>}
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={state.busy} className="rounded-full bg-chili px-3 py-1.5 font-utility text-2xs font-semibold text-chili-ink disabled:opacity-50">{state.busy ? t('Đang gửi…', 'Sending…') : t('Gửi báo cáo', 'Send report')}</button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-line px-3 py-1.5 font-utility text-2xs font-semibold">{t('Huỷ', 'Cancel')}</button>
          </div>
        </>}
    </form>}
  </div>
}
