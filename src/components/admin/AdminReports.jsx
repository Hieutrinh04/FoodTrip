import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowsClockwise, Check, Flag, Trash, WarningCircle } from '@phosphor-icons/react'
import EmptyState from '../ui/EmptyState.jsx'
import Spinner from '../ui/Spinner.jsx'
import { REPORT_KIND_LABEL, REPORT_REASONS, listOpenReports, resolveReport } from '../../lib/reports.js'
import { BUTTON } from '../ui/buttonStyles.js'

const DANGER = 'inline-flex items-center gap-1.5 rounded-full border border-chili/40 px-3 py-1.5 font-utility text-2xs font-semibold text-chili transition-colors hover:bg-chili hover:text-chili-ink disabled:opacity-50'

/** Open content reports, one row per reported item, most-reported first. */
export default function AdminReports({ t, lang }) {
  const [state, setState] = useState({ status: 'loading', rows: [] })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setState((s) => ({ ...s, status: 'loading' }))
    listOpenReports()
      .then((rows) => setState({ status: 'ready', rows }))
      .catch((err) => setState({ status: err?.code === 'PGRST202' ? 'not-installed' : 'error', rows: [] }))
  }, [])
  useEffect(() => { load() }, [load])

  async function act(row, action) {
    const key = `${row.target_kind}:${row.target_id}`
    let note = ''
    if (action === 'remove') {
      const message = row.target_kind === 'place_review'
        ? t('Ẩn đánh giá này? Người viết sẽ thấy lý do bạn nhập.', 'Hide this review? Its author will see the reason you enter.')
        : t('Xoá vĩnh viễn nội dung này? Không thể hoàn tác.', 'Permanently delete this content? This cannot be undone.')
      if (!window.confirm(message)) return
      note = window.prompt(t('Lý do (ghi vào nhật ký):', 'Reason (recorded in the log):'), '') ?? ''
    }
    setBusy(key); setError('')
    try {
      await resolveReport(row.target_kind, row.target_id, action, note)
      setState((s) => ({ ...s, rows: s.rows.filter((r) => `${r.target_kind}:${r.target_id}` !== key) }))
    } catch {
      setError(t('Chưa xử lý được báo cáo. Vui lòng thử lại.', 'Could not resolve the report. Please try again.'))
    } finally { setBusy('') }
  }

  const reasonLabel = (id) => REPORT_REASONS.find((r) => r.id === id)?.[lang] ?? id

  if (state.status === 'loading') return <Spinner label={t('Đang tải báo cáo…', 'Loading reports…')} />
  if (state.status === 'not-installed') return <EmptyState icon={WarningCircle} title={t('Chưa cài đặt báo cáo vi phạm', 'Content reports are not set up')}
    body={t('Cơ sở dữ liệu chưa có migration 20261118090000_content_reports.sql.', 'Migration 20261118090000_content_reports.sql has not been applied.')} />
  if (state.status === 'error') return <EmptyState icon={WarningCircle} title={t('Không tải được báo cáo', 'Could not load reports')}
    action={<button type="button" onClick={load} className={BUTTON}><ArrowsClockwise size={14} />{t('Thử lại', 'Retry')}</button>} />
  if (!state.rows.length) return <EmptyState icon={Flag} title={t('Không có báo cáo đang chờ', 'No open reports')}
    body={t('Báo cáo người dùng gửi từ bài viết, bình luận, video và đánh giá sẽ hiện ở đây.', 'Reports users send on posts, comments, videos and reviews appear here.')} />

  return <section className="space-y-3" aria-labelledby="admin-reports-title">
    <div className="flex items-center justify-between gap-3">
      <h2 id="admin-reports-title" className="text-xl font-bold">{t(`Báo cáo vi phạm đang chờ (${state.rows.length})`, `Open reports (${state.rows.length})`)}</h2>
      <button type="button" onClick={load} className={BUTTON}><ArrowsClockwise size={14} />{t('Tải lại', 'Reload')}</button>
    </div>
    {error && <p role="alert" className="text-sm text-chili">{error}</p>}
    <ul className="space-y-3">{state.rows.map((row) => {
      const key = `${row.target_kind}:${row.target_id}`
      return <li key={key} className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="rounded-full bg-chili/15 px-2 py-0.5 font-semibold text-chili">{t(`${row.reports} báo cáo`, `${row.reports} report${row.reports > 1 ? 's' : ''}`)}</span>
          <span className="rounded-full bg-paper-2 px-2 py-0.5 font-semibold">{REPORT_KIND_LABEL[row.target_kind]?.[lang] ?? row.target_kind}</span>
          {row.reasons?.map((r) => <span key={r} className="rounded-full border border-line px-2 py-0.5">{reasonLabel(r)}</span>)}
          <span className="text-ink-faint">{new Date(row.last_at).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB')}</span>
        </div>
        <p className="mt-2 text-sm">{row.preview ?? t('(Nội dung đã bị xoá)', '(Content already removed)')}</p>
        {row.author && <p className="text-2xs text-ink-muted">{t('Người viết', 'Author')}: {row.author}</p>}
        {row.notes?.length > 0 && <ul className="mt-2 list-disc pl-5 text-2xs text-ink-muted">{row.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        <div className="mt-3 flex flex-wrap gap-2">
          {row.link && <Link to={row.link} target="_blank" className={BUTTON}>{t('Xem nội dung', 'View content')}</Link>}
          <button type="button" disabled={busy === key} onClick={() => act(row, 'dismiss')} className={BUTTON}><Check size={14} />{t('Không vi phạm', 'Dismiss')}</button>
          <button type="button" disabled={busy === key || !row.preview} onClick={() => act(row, 'remove')} className={DANGER}>
            <Trash size={14} />{row.target_kind === 'place_review' ? t('Ẩn đánh giá', 'Hide review') : t('Gỡ nội dung', 'Remove content')}
          </button>
        </div>
      </li>
    })}</ul>
  </section>
}
