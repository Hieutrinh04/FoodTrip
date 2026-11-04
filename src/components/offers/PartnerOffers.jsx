import { useCallback, useEffect, useState } from 'react'
import { Plus, Pause, Play, Trash, PencilSimple } from '@phosphor-icons/react'
import { CITIES } from '../../data/destinations.js'
import { deleteOffer, OFFER_TYPES, offerPayload, offerState, partnerOffers, saveOffer, setOfferPaused } from '../../lib/offers.js'

const C = {
  vi: {
    title: 'Ưu đãi', intro: 'Ưu đãi hiện ở trang Ưu đãi và trang đặt phòng/tour của bạn khi còn hạn. Đây là thông tin cho khách: giá trên FoodTrip không đổi, bạn xác nhận ưu đãi với khách.',
    readOnly: 'Chỉ chủ cơ sở (hoặc chủ/quản lý đơn vị tour) tạo và sửa được ưu đãi.', none: 'Chưa có ưu đãi nào.', loadError: 'Chưa tải được ưu đãi — migration 20261104100000 đã được áp dụng chưa?',
    add: 'Thêm ưu đãi', edit: 'Sửa', pause: 'Tạm dừng', resume: 'Chạy lại', remove: 'Xoá', confirmRemove: 'Xoá ưu đãi này?',
    state: { running: 'Đang áp dụng', scheduled: 'Chưa tới ngày', ended: 'Đã hết hạn', paused: 'Đang tạm dừng', hidden: 'FoodTrip đã ẩn' },
    f: { title: 'Tên ưu đãi', details: 'Nội dung', offer_type: 'Loại', city_id: 'Thành phố', terms_note: 'Điều kiện ngắn (không bắt buộc), ví dụ “từ 2 đêm”', valid_from: 'Từ ngày', valid_until: 'Đến ngày', tour_id: 'Áp dụng cho tour (không bắt buộc)', anyTour: 'Mọi tour của đơn vị', save: 'Lưu', saving: 'Đang lưu…', cancel: 'Thôi' },
    errors: { title: 'Tên cần ít nhất 3 ký tự.', details: 'Nội dung cần ít nhất 10 ký tự.', offer_type: 'Chọn loại ưu đãi.', city_id: 'Chọn thành phố.', valid_until: 'Ngày kết thúc phải từ ngày bắt đầu trở đi.', too_long: 'Một ưu đãi kéo dài tối đa 1 năm.', target: 'Thiếu cơ sở hoặc đơn vị.', save: 'Chưa lưu được. Kiểm tra quyền và thông tin.' },
  },
  en: {
    title: 'Offers', intro: 'Offers show on the Offers page and on your booking or tour page while they run. They inform guests: FoodTrip prices do not change; you confirm the offer with the guest.',
    readOnly: 'Only the property owner (or the tour owner or manager) can create and edit offers.', none: 'No offers yet.', loadError: 'Could not load offers — has migration 20261104100000 been applied?',
    add: 'Add an offer', edit: 'Edit', pause: 'Pause', resume: 'Resume', remove: 'Delete', confirmRemove: 'Delete this offer?',
    state: { running: 'Running', scheduled: 'Not started', ended: 'Ended', paused: 'Paused', hidden: 'Hidden by FoodTrip' },
    f: { title: 'Offer name', details: 'Details', offer_type: 'Type', city_id: 'City', terms_note: 'Short condition (optional), e.g. “2+ nights”', valid_from: 'From', valid_until: 'Until', tour_id: 'For tour (optional)', anyTour: 'All of the operator’s tours', save: 'Save', saving: 'Saving…', cancel: 'Cancel' },
    errors: { title: 'The name needs at least 3 characters.', details: 'The details need at least 10 characters.', offer_type: 'Choose a type.', city_id: 'Choose a city.', valid_until: 'The end date must be on or after the start.', too_long: 'An offer runs for at most a year.', target: 'Missing property or operator.', save: 'Could not save. Check your access and the details.' },
  },
}
const STATE_STYLE = { running: 'bg-herb text-herb-ink', scheduled: 'bg-lantern/20 text-lantern', ended: 'bg-paper-2 text-ink-faint', paused: 'bg-paper-2 text-ink-muted', hidden: 'bg-chili/15 text-chili' }
const BUTTON = 'inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 font-utility text-2xs font-semibold transition-colors hover:border-chili hover:text-chili disabled:opacity-50'

/**
 * A partner's offers in its portal: list for everyone on the team, create,
 * edit, pause and delete for those who may (`canEdit`).
 */
export default function PartnerOffers({ lang, propertyId = null, operatorId = null, canEdit, tours = [], defaultCity = '' }) {
  const c = C[lang]
  const [list, setList] = useState({ status: 'loading', rows: [] })
  const [editing, setEditing] = useState(null) // null | 'new' | offer
  const [busy, setBusy] = useState(null)
  const load = useCallback(() => {
    partnerOffers({ propertyId, operatorId }).then((rows) => setList({ status: 'ready', rows })).catch(() => setList({ status: 'error', rows: [] }))
  }, [propertyId, operatorId])
  useEffect(() => { load() }, [load])

  async function act(id, action) {
    setBusy(id)
    try { await action(); load() } catch { /* the row keeps its state */ }
    setBusy(null)
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{c.title}</h2>
        {canEdit && !editing && <button type="button" onClick={() => setEditing('new')} className="inline-flex items-center gap-2 rounded-full bg-chili px-4 py-2 font-utility text-sm font-semibold text-chili-ink"><Plus size={14} />{c.add}</button>}
      </div>
      <p className="mt-1 text-sm text-ink-muted">{c.intro}</p>
      {!canEdit && <p className="mt-1 text-xs text-ink-faint">{c.readOnly}</p>}
      {editing && <OfferForm c={c} lang={lang} offer={editing === 'new' ? null : editing} target={{ propertyId, operatorId }} tours={tours} defaultCity={defaultCity}
        onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
      {list.status === 'error' && <p role="alert" className="mt-4 text-sm text-chili">{c.loadError}</p>}
      {list.status === 'ready' && !list.rows.length && !editing && <p className="mt-4 text-sm text-ink-muted">{c.none}</p>}
      {list.rows.length > 0 && <ul className="mt-4 divide-y divide-line">
        {list.rows.map((o) => {
          const state = offerState(o)
          return (
            <li key={o.id} className="py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0"><div className="font-semibold">{o.title} <span className="font-normal text-ink-faint">· {OFFER_TYPES[o.offer_type][lang]}</span></div>
                  <div className="text-xs text-ink-muted">{o.valid_from.split('-').reverse().join('/')} – {o.valid_until.split('-').reverse().join('/')}{o.terms_note ? ` · ${o.terms_note}` : ''}</div>
                  {o.admin_hidden && o.hidden_note && <div className="mt-1 text-xs text-chili">{o.hidden_note}</div>}</div>
                <span className={`rounded-full px-2.5 py-1 font-utility text-2xs font-bold ${STATE_STYLE[state]}`}>{c.state[state]}</span>
              </div>
              {canEdit && <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={busy === o.id} onClick={() => setEditing(o)} className={BUTTON}><PencilSimple size={13} />{c.edit}</button>
                {!o.admin_hidden && <button type="button" disabled={busy === o.id} onClick={() => act(o.id, () => setOfferPaused(o.id, o.status !== 'paused'))} className={BUTTON}>{o.status === 'paused' ? <><Play size={13} />{c.resume}</> : <><Pause size={13} />{c.pause}</>}</button>}
                <button type="button" disabled={busy === o.id} onClick={() => window.confirm(c.confirmRemove) && act(o.id, () => deleteOffer(o.id))} className={BUTTON}><Trash size={13} />{c.remove}</button>
              </div>}
            </li>
          )
        })}
      </ul>}
    </div>
  )
}

function OfferForm({ c, lang, offer, target, tours, defaultCity, onCancel, onSaved }) {
  const [form, setForm] = useState(() => ({
    title: offer?.title ?? '', details: offer?.details ?? '', offer_type: offer?.offer_type ?? 'discount', city_id: offer?.city_id ?? defaultCity ?? '',
    terms_note: offer?.terms_note ?? '', valid_from: offer?.valid_from ?? '', valid_until: offer?.valid_until ?? '', tour_id: offer?.tour_id ?? '',
  }))
  const [state, setState] = useState({ busy: false, error: null })
  const set = (key) => (e) => setForm((x) => ({ ...x, [key]: e.target.value }))
  async function submit(e) {
    e.preventDefault()
    const { row, error } = offerPayload(form, target)
    if (error) return setState({ busy: false, error: c.errors[error] })
    setState({ busy: true, error: null })
    try { await saveOffer(row, offer?.id ?? null); onSaved() } catch { setState({ busy: false, error: c.errors.save }) }
  }
  const input = 'mt-1 w-full rounded-lg border border-line-strong bg-paper px-3 py-2 text-sm outline-none focus:border-chili'
  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 rounded-xl border border-line bg-paper-2 p-4 md:grid-cols-2">
      <label className="block text-sm font-semibold md:col-span-2">{c.f.title}<input value={form.title} onChange={set('title')} maxLength={120} required className={input} /></label>
      <label className="block text-sm font-semibold md:col-span-2">{c.f.details}<textarea value={form.details} onChange={set('details')} rows={3} maxLength={1000} required className={input} /></label>
      <label className="block text-sm font-semibold">{c.f.offer_type}<select value={form.offer_type} onChange={set('offer_type')} className={input}>{Object.entries(OFFER_TYPES).map(([id, l]) => <option key={id} value={id}>{l[lang]}</option>)}</select></label>
      <label className="block text-sm font-semibold">{c.f.city_id}<select value={form.city_id} onChange={set('city_id')} required className={input}><option value="">—</option>{CITIES.map((city) => <option key={city.id} value={city.id}>{city.name[lang]}</option>)}</select></label>
      <label className="block text-sm font-semibold md:col-span-2">{c.f.terms_note}<input value={form.terms_note} onChange={set('terms_note')} maxLength={200} className={input} /></label>
      <label className="block text-sm font-semibold">{c.f.valid_from}<input type="date" value={form.valid_from} onChange={set('valid_from')} className={input} /></label>
      <label className="block text-sm font-semibold">{c.f.valid_until}<input type="date" value={form.valid_until} onChange={set('valid_until')} required className={input} /></label>
      {target.operatorId && tours.length > 0 && <label className="block text-sm font-semibold md:col-span-2">{c.f.tour_id}<select value={form.tour_id} onChange={set('tour_id')} className={input}><option value="">{c.f.anyTour}</option>{tours.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
      {state.error && <p role="alert" className="text-sm text-chili md:col-span-2">{state.error}</p>}
      <div className="flex justify-end gap-2 md:col-span-2">
        <button type="button" onClick={onCancel} className="rounded-full border border-line px-4 py-2 font-utility text-sm font-semibold">{c.f.cancel}</button>
        <button type="submit" disabled={state.busy} className="rounded-full bg-chili px-4 py-2 font-utility text-sm font-semibold text-chili-ink disabled:opacity-60">{state.busy ? c.f.saving : c.f.save}</button>
      </div>
    </form>
  )
}
