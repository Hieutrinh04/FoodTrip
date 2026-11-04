import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowsClockwise, Eye, EyeSlash } from '@phosphor-icons/react'
import { adminListOffers, adminSetOfferHidden, OFFER_TYPES, offerState } from '../../lib/offers.js'
import { getCity } from '../../data/destinations.js'
import Spinner from '../ui/Spinner.jsx'

const BUTTON = 'inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 font-utility text-2xs font-semibold transition-colors hover:border-chili hover:text-chili disabled:opacity-50'
const STATE = { running: ['Đang áp dụng', 'Running'], scheduled: ['Chưa tới ngày', 'Not started'], ended: ['Đã hết hạn', 'Ended'], paused: ['Đối tác tạm dừng', 'Paused'], hidden: ['Đã ẩn', 'Hidden'] }

/** Admin → Ưu đãi: every partner offer; hide one that misleads (the partner cannot undo it). */
export default function AdminOffers({ t, lang }) {
  const [list, setList] = useState({ status: 'loading', rows: [] })
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((n) => n + 1), [])
  useEffect(() => {
    let live = true
    adminListOffers().then((rows) => { if (live) setList({ status: 'ready', rows }) }).catch(() => { if (live) setList({ status: 'error', rows: [] }) })
    return () => { live = false }
  }, [tick])

  async function set(o, hidden) {
    const note = hidden ? window.prompt(t('Lý do ẩn (đối tác sẽ thấy):', 'Why it is hidden (the partner sees this):'), '') : null
    if (hidden && note === null) return
    setBusy(o.id); setError('')
    try { await adminSetOfferHidden(o.id, hidden, note?.slice(0, 500)); reload() } catch { setError(t('Chưa lưu được — kiểm tra quyền quản trị và migration 20261104100000.', 'Could not save — check admin rights and migration 20261104100000.')) }
    setBusy(null)
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-4 md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t('Ưu đãi của đối tác', 'Partner offers')}<span className="ml-2 font-utility text-sm font-semibold text-ink-faint">{list.rows.length}</span></h2>
        <div className="flex gap-2"><button type="button" onClick={reload} className={BUTTON}><ArrowsClockwise size={14} />{t('Tải lại', 'Reload')}</button><Link to="/uu-dai" className={BUTTON}>{t('Trang ưu đãi', 'Offers page')} ↗</Link></div>
      </div>
      <p className="mb-4 text-sm text-ink-muted">{t('Đối tác tự đăng ưu đãi. Ẩn khi thông tin sai, gây hiểu nhầm hoặc vi phạm điều khoản; ưu đãi không đổi giá trên FoodTrip.', 'Partners post offers themselves. Hide one that is wrong, misleading or against the terms; offers never change FoodTrip prices.')}</p>
      {error && <p role="alert" className="mb-3 rounded-xl bg-chili/10 px-4 py-2.5 text-sm text-chili">{error}</p>}
      {list.status === 'loading' && <Spinner label={t('Đang tải…', 'Loading…')} />}
      {list.status === 'error' && <p role="alert" className="text-sm text-chili">{t('Không tải được — migration 20261104100000 đã được áp dụng chưa?', 'Could not load — has migration 20261104100000 been applied?')}</p>}
      {list.status === 'ready' && !list.rows.length && <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-ink-muted">{t('Chưa có ưu đãi nào.', 'No offers yet.')}</p>}
      {list.rows.length > 0 && <ul className="divide-y divide-line">{list.rows.map((o) => {
        const state = offerState(o)
        return (
          <li key={o.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="font-semibold">{o.title} <span className="font-normal text-ink-faint">· {OFFER_TYPES[o.offer_type]?.[lang]} · {o.partner_name} · {getCity(o.city_id)?.name[lang] ?? o.city_id}</span></div>
              <p className="text-sm text-ink-muted">{o.details}{o.terms_note ? ` (${o.terms_note})` : ''}</p>
              <div className="text-xs text-ink-faint">{o.valid_from} → {o.valid_until} · {STATE[state][lang === 'vi' ? 0 : 1]}{o.hidden_note ? ` · ${o.hidden_note}` : ''}</div>
            </div>
            {o.admin_hidden
              ? <button type="button" disabled={busy === o.id} onClick={() => set(o, false)} className={BUTTON}><Eye size={13} />{t('Hiện lại', 'Restore')}</button>
              : <button type="button" disabled={busy === o.id} onClick={() => set(o, true)} className={BUTTON}><EyeSlash size={13} />{t('Ẩn…', 'Hide…')}</button>}
          </li>
        )
      })}</ul>}
    </div>
  )
}
