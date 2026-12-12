import { useMemo, useRef, useState } from 'react'
import TourDetail from './TourDetail.jsx'
import { TEMPLATE_KINDS, templateDetails, templatesFor } from '../../data/tourTemplates.js'
import { createToursFromTemplates, tourError } from '../../lib/tours.js'
import { useLanguage } from '../../i18n/LanguageContext.jsx'

/**
 * Ready-made tour page drafts the operator picks from. Only the chosen ones
 * are saved, each as an unpublished draft of this operator; a draft cannot be
 * published until the checklist (photos, departures, policies) is complete.
 */
export default function TourTemplatePicker({ operator, existingTitles = [], onDone }) {
  const { lang } = useLanguage()
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const own = new Set(operator.cities ?? [])
  const taken = useMemo(() => new Set(existingTitles.map((title) => title.trim().toLowerCase())), [existingTitles])
  const [scope, setScope] = useState(own.size ? 'mine' : 'all')
  const [kind, setKind] = useState('')
  const [chosen, setChosen] = useState(() => new Set())
  const [previewId, setPreviewId] = useState(null)
  const [meeting, setMeeting] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const locked = useRef(false)

  const list = templatesFor(operator.cities ?? [])
    .filter((x) => scope === 'all' || own.has(x.destination))
    .filter((x) => !kind || x.kind === kind)
  const isTaken = (x) => taken.has(x.title.trim().toLowerCase())
  const toggle = (id) => { setChosen((old) => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next }); setResult(null) }
  const selected = templatesFor().filter((x) => chosen.has(x.id) && !isTaken(x))

  async function create(e) {
    e.preventDefault()
    if (locked.current || !selected.length) return
    locked.current = true; setBusy(true); setResult(null)
    try {
      const outcome = await createToursFromTemplates(operator.id, selected, meeting.trim())
      setResult(outcome)
      setChosen(new Set(outcome.failed.filter((f) => !f.tourId).map((f) => f.template.id)))
      if (outcome.created.length || outcome.failed.some((f) => f.tourId)) await onDone?.()
    } finally {
      locked.current = false; setBusy(false)
    }
  }

  return (
    <form onSubmit={create} className="tour-form">
      <p className="text-sm text-ink-muted">{t(
        'Chọn bài giới thiệu tour có sẵn để lưu thành tour nháp của đơn vị bạn. Bài mẫu không có giá, ngày khởi hành, ảnh hay chính sách huỷ: bạn sửa lại cho đúng dịch vụ thật, thêm những phần đó rồi mới công bố được.',
        'Pick ready-made tour pages to save as your operator\'s draft tours. Templates have no prices, departure dates, photos or cancellation policy: edit them to match your real service and add those before you can publish.')}</p>

      <div className="flex flex-wrap gap-2">
        {own.size > 0 && <button type="button" aria-pressed={scope === 'mine'} onClick={() => setScope('mine')} className={scope === 'mine' ? 'tour-primary' : 'tour-secondary'}>{t('Thành phố của đơn vị', 'Your cities')}</button>}
        <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')} className={scope === 'all' ? 'tour-primary' : 'tour-secondary'}>{t('Tất cả điểm đến', 'All destinations')}</button>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t('Loại tour', 'Tour type')} className="!mt-0 rounded-full border border-line px-3 py-1.5 text-sm">
          <option value="">{t('Mọi loại tour', 'All tour types')}</option>
          {Object.entries(TEMPLATE_KINDS).map(([id, label]) => <option key={id} value={id}>{label[lang]}</option>)}
        </select>
      </div>

      {!list.length && <p className="text-sm text-ink-muted">{t('Chưa có bài mẫu cho lựa chọn này. Hãy xem tất cả điểm đến.', 'No templates for this choice yet. Try all destinations.')}</p>}
      <ul className="grid gap-2">
        {list.map((x) => {
          const used = isTaken(x)
          return (
            <li key={x.id} className="rounded-xl border border-line p-3">
              <label className="!mt-0 flex items-start gap-3">
                <input type="checkbox" className="!mt-1 !w-auto" checked={chosen.has(x.id) && !used} disabled={used || busy} onChange={() => toggle(x.id)} />
                <span className="grid gap-1">
                  <span className="font-semibold">{x.title}</span>
                  <span className="font-utility text-2xs uppercase tracking-wide text-ink-faint">{x.destination} · {TEMPLATE_KINDS[x.kind]?.[lang]} · {x.schedule.length > 1 ? t(`${x.schedule.length} chặng`, `${x.schedule.length} stages`) : t('1 chặng', '1 stage')}{used ? ` · ${t('Đơn vị đã có tour này', 'You already have this tour')}` : ''}</span>
                  <span className="text-sm text-ink-muted">{x.summary}</span>
                </span>
              </label>
              <button type="button" className="mt-2 text-xs font-semibold text-chili underline" aria-expanded={previewId === x.id} onClick={() => setPreviewId(previewId === x.id ? null : x.id)}>
                {previewId === x.id ? t('Ẩn bài viết', 'Hide page') : t('Đọc toàn bộ bài', 'Read the full page')}
              </button>
              {previewId === x.id && <div className="mt-2 rounded-2xl border border-dashed border-line-strong p-4"><TourDetail tour={{ ...x, ...templateDetails(x), operator_name: operator.name, departures: [] }} lang={lang} /></div>}
            </li>
          )
        })}
      </ul>

      <label>{t('Địa chỉ điểm hẹn cụ thể (áp dụng cho các tour đã chọn, sửa riêng sau được)', 'Exact meeting point address (for the chosen tours; editable per tour later)')}
        <input required minLength={5} maxLength={500} value={meeting} onChange={(e) => setMeeting(e.target.value)} disabled={busy} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className="tour-primary" disabled={busy || !selected.length}>
          {busy ? t('Đang lưu…', 'Saving…') : t(`Lưu ${selected.length} tour nháp`, `Save ${selected.length} draft tour${selected.length === 1 ? '' : 's'}`)}
        </button>
        {chosen.size > 0 && !busy && <button type="button" className="tour-secondary" onClick={() => setChosen(new Set())}>{t('Bỏ chọn', 'Clear')}</button>}
      </div>

      {result && (
        <div role="status" className="grid gap-1 text-sm">
          {result.created.length > 0 && <p className="text-herb">{t(`Đã lưu ${result.created.length} tour nháp. Mở từng tour bên dưới để sửa nội dung, thêm ảnh, giá, lịch khởi hành và chính sách huỷ trước khi công bố.`, `Saved ${result.created.length} draft tour(s). Open each below to edit it and add photos, prices, departures and a cancellation policy before publishing.`)}</p>}
          {result.failed.map(({ template, tourId, error }) => (
            <p key={template.id} className="tour-error">
              {template.title}: {tourId ? t('đã tạo tour nhưng chưa lưu được nội dung, hãy điền lại trong “Nội dung trang tour”.', 'the tour was created but its content was not saved; fill it in under “Tour page content”.') : tourError(error, lang)}
            </p>
          ))}
        </div>
      )}
    </form>
  )
}
