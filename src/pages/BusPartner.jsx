import { createPortal } from 'react-dom'
import PortalShell from '../components/portal/PortalShell.jsx'
import {serviceDisplayName} from '../lib/serviceDisplayName.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bus, CalendarPlus, Check, Coins, MapTrifold, Plus, Ticket, Users, Warning, X } from '@phosphor-icons/react'
import SeatMap from '../components/bus/SeatMap.jsx'
import BusSimulationNotice from '../components/bus/BusSimulationNotice.jsx'
import BusPartnerApplication, { BusApplicationDetails } from '../components/bus/BusPartnerApplication.jsx'
import { useAccess } from '../auth/AccessContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { useBusResource } from '../hooks/useBusResource.js'
import Spinner from '../components/ui/Spinner.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { GROUND_STOPS } from '../lib/gettingThere.js'
import { PRESETS, VEHICLE_KINDS, layoutProblem, resize, toggleCell } from '../lib/busLayout.js'
import {
  TICKET_STATUS, busDate, busError, busMoney, busOperatorOverview, busStatement, busTeam, busTime, busTripManifest,
  markBusTicket, myBusOperators, saveBusRoute, saveBusVehicle, scheduleBusTrips, setBusPaymentOptions, setBusPayout, setBusStaff, setBusTrip,
} from '../lib/bus.js'
import { usePageMeta } from '../hooks/usePageMeta.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'

const STOPS = [...GROUND_STOPS].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
const field = 'mt-1.5 min-h-11 min-w-0 w-full rounded-xl border-[1.5px] border-line-strong bg-paper px-3 py-2 font-body text-base sm:text-md font-normal normal-case tracking-normal text-ink outline-none focus:border-chili'
const label = 'block min-w-0 font-utility text-sm font-medium text-ink-muted'
const primary = 'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-chili px-4 py-2 font-utility text-sm font-semibold text-chili-ink disabled:opacity-50'
const ghost = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-line-strong px-4 py-2 font-utility text-sm font-semibold hover:border-chili'
const card = 'rounded-2xl border border-line bg-surface p-4 shadow-soft sm:p-5'
const OP_STATUS = { pending: ['Chờ FoodTrip duyệt', 'Awaiting review'], approved: ['Đã duyệt', 'Approved'], rejected: ['Bị từ chối', 'Rejected'], suspended: ['Tạm khoá', 'Suspended'] }

/** The bus operator's portal: application, coaches and seat maps, routes, departures, passengers, money and team. */
export default function BusPartner() {
  const { user } = useAuth()
  return <PartnerForAccount key={user?.id ?? 'guest'} />
}

function PartnerForAccount() {
  const { lang } = useLanguage()
  const access = useAccess()
  const [params, setParams] = useSearchParams()
  const requestedId = params.get('operator')
  const applying = params.get('view') === 'application'
  const [editing, setEditing] = useState(false)
  const t = useCallback((vi, en) => (lang === 'vi' ? vi : en), [lang])
  usePageMeta({ title: t('Quản lý nhà xe', 'Bus operator portal') })
  const [opId, setOpId] = useState(requestedId)
  const { data: ops, error, refresh: load } = useBusResource(myBusOperators, 30000)
  useEffect(() => {
    if (ops) setOpId((id) => ops.find((o) => o.id === requestedId)?.id ?? ops.find((o) => o.id === id)?.id ?? ops.find((o) => o.status === 'approved' && o.role)?.id ?? ops[0]?.id ?? null)
  }, [ops, requestedId])
  function submitted(id) {
    setEditing(false); setOpId(id); setParams({ operator: id }); load(); access.refresh()
  }

  if (error && !ops) return <Shell t={t}><p role="alert" className="flex items-center gap-2 text-ink-muted"><Warning size={18} /> {busError(error, lang)}</p><button type="button" onClick={load} className={`${ghost} mt-4`}>{t('Thử lại', 'Retry')}</button></Shell>
  if (!ops) return <Shell t={t}><Spinner label="…" /></Shell>
  const op = ops.find((o) => o.id === requestedId) ?? ops.find((o) => o.id === opId)
  const switcher = !applying && ops.length > 1 && (
    <select value={op?.id ?? ''} onChange={(e) => { setEditing(false); setParams({ operator: e.target.value }); setOpId(e.target.value) }} className={`${field} max-w-sm`} aria-label={t('Nhà xe', 'Operator')}>
          {ops.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
  )
  const notices = <>
      {error && <div role="alert" className={`${card} mb-4`}><p>{t('Chưa cập nhật được trạng thái nhà xe.', 'Could not refresh operator status.')}</p><button type="button" onClick={load} className={`${ghost} mt-3`}>{t('Thử lại', 'Retry')}</button></div>}
      {op?.is_simulated && <div className="mb-6"><BusSimulationNotice lang={lang} /></div>}
  </>
  if (!applying && !editing && op?.status === 'approved' && op.role) {
    return <Workspace key={`${op.id}:${op.role}`} op={op} t={t} lang={lang} onOperatorChange={load} switcher={switcher} notices={notices} />
  }
  return (
    <Shell t={t}>
      {notices}
      {switcher && <div className="mb-6">{switcher}</div>}
      {(applying || editing || !op) && <BusPartnerApplication key={applying ? 'new' : op?.id ?? 'new'} operatorId={editing && !applying ? op?.id : null} lang={lang} onDone={submitted} onCancel={op ? () => { setEditing(false); setParams({ operator: op.id }) } : undefined} />}
      {!applying && !editing && op && op.status !== 'approved' && (
        <div className={card}>
          <p className="font-bold">{op.name}</p>
          <p className="mt-1 text-ink-muted">{OP_STATUS[op.status]?.[lang === 'vi' ? 0 : 1]}{op.review_note ? ` · ${op.review_note}` : ''}</p>
          <p className="mt-3 text-sm text-ink-muted">{op.status === 'pending' ? t('Hồ sơ đã được lưu. Chỉ nhà xe được FoodTrip duyệt mới có thể tạo chuyến và mở bán.', 'Your application is saved. Only approved operators can create departures and sell tickets.') : t('Bạn có thể xem lịch sử xét duyệt và phản hồi của FoodTrip bên dưới.', 'Review FoodTrip’s application history and feedback below.')}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {['pending', 'rejected'].includes(op.status) && <button type="button" onClick={() => setEditing(true)} className={primary}>{op.status === 'rejected' ? t('Bổ sung và gửi lại hồ sơ', 'Revise and resubmit') : t('Bổ sung hồ sơ', 'Update application')}</button>}
            <button type="button" onClick={() => { load(); access.refresh() }} className={ghost}>{t('Kiểm tra trạng thái', 'Refresh status')}</button>
          </div>
          {op.role !== 'staff' && <BusApplicationDetails key={`${op.id}:${op.status}`} operatorId={op.id} lang={lang} />}
        </div>
      )}
    </Shell>
  )
}

function Shell({ t, children }) {
  return (
    <div className="portal-workspace stagger-in mx-auto max-w-[1180px] px-4 py-6 md:px-8 md:py-10">
      <span className="eyebrow eyebrow-tick">{t('Đối tác nhà xe', 'Bus partner')}</span>
      <h1 className="mb-6 mt-3 flex items-center gap-3 text-3xl font-bold md:text-4xl"><Bus size={30} className="text-chili" /> {t('Quản lý nhà xe', 'Bus operator portal')}</h1>
      {children}
    </div>
  )
}

const TABS = [
  ['trips', CalendarPlus, 'Lịch chạy & khách', 'Departures'],
  ['vehicles', Bus, 'Xe & sơ đồ ghế', 'Coaches'],
  ['routes', MapTrifold, 'Tuyến', 'Routes'],
  ['money', Coins, 'Thanh toán & đối soát', 'Money'],
  ['team', Users, 'Nhân viên', 'Team'],
]

function Workspace({ op, t, lang, onOperatorChange, switcher, notices }) {
  const owner = op.role === 'owner'
  const fetchOverview = useCallback(() => busOperatorOverview(op.id), [op.id])
  const { data, error, refresh: reload } = useBusResource(fetchOverview, 30000)
  const tabs = TABS.filter(([k]) => (owner || k === 'trips') && !(op.is_simulated && k === 'money'))
  const sections = tabs.map(([id, icon, vi, en]) => ({ id, icon, label: t(vi, en) }))
  return (
    <PortalShell eyebrow={t('Đối tác nhà xe', 'Bus partner')} title={serviceDisplayName(op.name, lang)}
      subtitle={owner ? t('Chủ nhà xe', 'Operator owner') : t('Nhân viên nhà xe', 'Operator staff')}
      switcher={switcher} sections={sections} defaultSection="trips"
      actions={<>
        <Link to={`/bus/operators/${op.id}`} className={ghost}>{t('Xem trang nhà xe', 'View operator page')}</Link>
        <Link to="/partner/bus?view=application" className={ghost}>{t('Đăng ký thêm nhà xe', 'Register another operator')}</Link>
      </>}>
      {(tab, open) => <>
      {notices}
      {tab === 'trips' && owner && !op.is_simulated && data && <section className={`${card} mb-5`}>
        <h2 className="font-bold">{t('Tổng quan nhà xe', 'Operator overview')}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t('Mỗi nhà xe tự quản lý kho ghế của mình. Hoa hồng hiện tại:', 'Each operator manages its own seat inventory. Current commission:')} {op.commission_pct}%.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ['vehicles', data.vehicles.filter((v) => v.active).length, t('Thêm xe & sơ đồ ghế', 'Add coaches & seat maps')],
            ['routes', data.routes.filter((r) => r.published).length, t('Tạo tuyến & điểm đón trả', 'Add routes & pick-up points')],
            ['trips', data.trips.filter((tr) => tr.status === 'open').length, t('Lên lịch chạy & mở bán', 'Schedule departures & open sales')],
          ].map(([key, count, title]) => <button key={key} type="button" onClick={() => open(key)} className="flex items-center gap-3 rounded-xl border border-line-strong bg-paper px-3 py-2 text-left hover:border-herb sm:block sm:p-4"><strong className="min-w-6 text-center text-xl text-chili sm:block sm:text-left sm:text-2xl">{count}</strong><span className="text-sm">{title}</span></button>)}
        </div>
      </section>}
      {error && <div role="alert" className={`${card} mb-4`}><p>{busError(error, lang)}</p><button type="button" onClick={reload} className={`${ghost} mt-3`}>{t('Thử lại', 'Retry')}</button></div>}
      {!data ? (!error && <Spinner label="…" />) : (
        <>
          {tab === 'trips' && <Trips data={data} owner={owner} t={t} lang={lang} reload={reload} />}
          {tab === 'vehicles' && <Vehicles op={op} data={data} t={t} lang={lang} reload={reload} />}
          {tab === 'routes' && <Routes op={op} data={data} t={t} lang={lang} reload={reload} />}
          {tab === 'money' && <Money op={op} t={t} lang={lang} onChange={onOperatorChange} />}
          {tab === 'team' && <Team op={op} t={t} lang={lang} />}
        </>
      )}
      </>}
    </PortalShell>
  )
}

function Vehicles({ op, data, t, lang, reload }) {
  const toast = useToast()
  const [edit, setEdit] = useState(null)
  function start(preset) {
    const p = PRESETS[preset]
    setEdit({ id: null, name: p.name[lang], kind: p.kind, layout: p.layout(), active: true })
  }
  async function save() {
    try { await saveBusVehicle(op.id, edit.id, edit); toast.success(t('Đã lưu xe.', 'Coach saved.')); setEdit(null); reload() }
    catch (err) { toast.error(busError(err, lang)) }
  }
  const problem = edit && layoutProblem(edit.layout)
  return (
    <div className="grid gap-4">
      <div className={card}>
        <h2 className="font-bold">{t('Thêm xe từ mẫu', 'Add a coach from a template')}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(PRESETS).map(([k, p]) => <button key={k} type="button" onClick={() => start(k)} className={ghost}><Plus size={14} /> {p.name[lang]}</button>)}
        </div>
      </div>
      {edit && (
        <div className={card}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_180px_repeat(3,90px)]">
            <label className={label}>{t('Tên xe / biển số', 'Name / plate')}<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className={field} /></label>
            <label className={label}>{t('Loại', 'Kind')}<select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} className={field}>{Object.entries(VEHICLE_KINDS).map(([k, v]) => <option key={k} value={k}>{v[lang]}</option>)}</select></label>
            {[['decks', t('Tầng', 'Decks')], ['rows', t('Hàng', 'Rows')], ['cols', t('Cột', 'Columns')]].map(([k, l]) => (
              <label key={k} className={label}>{l}<input type="number" min={1} max={k === 'decks' ? 2 : k === 'rows' ? 20 : 6} value={edit.layout[k]} onChange={(e) => setEdit({ ...edit, layout: resize(edit.layout, { [k]: e.target.value }) })} className={field} /></label>
            ))}
          </div>
          <p className="my-3 text-sm text-ink-muted">{t('Bấm vào ô để thêm hoặc bỏ ghế. Số ghế được đánh lại tự động.', 'Click a cell to add or remove a seat. Seats are renumbered for you.')} · {edit.layout.seats.length} {t('ghế', 'seats')}</p>
          <SeatMap layout={edit.layout} onCell={(d, r, c) => setEdit({ ...edit, layout: toggleCell(edit.layout, d, r, c) })} lang={lang} />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" disabled={Boolean(problem) || !edit.name.trim()} onClick={save} className={primary}><Check size={14} /> {t('Lưu xe', 'Save coach')}</button>
            <button type="button" onClick={() => setEdit(null)} className={ghost}>{t('Huỷ', 'Cancel')}</button>
            {problem && <span className="text-sm text-chili">{t('Sơ đồ chưa hợp lệ', 'Seat map not valid')} ({problem})</span>}
          </div>
          <p className="mt-2 text-xs text-ink-muted">{t('Sửa sơ đồ không đổi các chuyến đã lên lịch: mỗi chuyến giữ sơ đồ lúc tạo.', 'Editing the map does not change departures already scheduled.')}</p>
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.vehicles.map((v) => (
          <li key={v.id} className={card}>
            <p className="font-bold">{v.name} {!v.active && <span className="text-sm font-normal text-ink-faint">· {t('ngừng chạy', 'inactive')}</span>}</p>
            <p className="text-sm text-ink-muted">{VEHICLE_KINDS[v.kind]?.[lang]} · {v.seat_count} {t('ghế', 'seats')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => setEdit({ ...v })} className={ghost}>{t('Sửa', 'Edit')}</button>
              <button type="button" onClick={async () => { try { await saveBusVehicle(op.id, v.id, { ...v, active: !v.active }); reload() } catch (err) { toast.error(busError(err, lang)) } }} className={ghost}>{v.active ? t('Ngừng chạy', 'Deactivate') : t('Chạy lại', 'Reactivate')}</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

const EMPTY_ROUTE = { from_stop: '', to_stop: '', pickup: '', dropoff: '', duration_minutes: 300, free_cancel_hours: 24, note: '', published: true }

function Routes({ op, data, t, lang, reload }) {
  const toast = useToast()
  const [edit, setEdit] = useState(null)
  const nameOf = (slug) => STOPS.find((s) => s.slug === slug)?.name ?? slug
  async function save(e) {
    e.preventDefault()
    try {
      await saveBusRoute(op.id, edit.id, { ...edit, from_name: nameOf(edit.from_stop), to_name: nameOf(edit.to_stop) })
      toast.success(t('Đã lưu tuyến.', 'Route saved.')); setEdit(null); reload()
    } catch (err) { toast.error(busError(err, lang)) }
  }
  return (
    <div className="grid gap-4">
      {!edit && <div><button type="button" onClick={() => setEdit({ ...EMPTY_ROUTE, id: null })} className={primary}><Plus size={14} /> {t('Thêm tuyến', 'Add route')}</button></div>}
      {edit && (
        <form onSubmit={save} className={`${card} grid gap-3 sm:grid-cols-2`}>
          {[['from_stop', t('Điểm đi', 'From')], ['to_stop', t('Điểm đến', 'To')]].map(([k, l]) => (
            <label key={k} className={label}>{l}<select required value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} className={field}><option value="">—</option>{STOPS.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></label>
          ))}
          <label className={label}>{t('Điểm đón (bến, văn phòng)', 'Pick-up point')}<input required minLength={3} value={edit.pickup} onChange={(e) => setEdit({ ...edit, pickup: e.target.value })} className={field} /></label>
          <label className={label}>{t('Điểm trả', 'Drop-off point')}<input required minLength={3} value={edit.dropoff} onChange={(e) => setEdit({ ...edit, dropoff: e.target.value })} className={field} /></label>
          <label className={label}>{t('Thời gian chạy (phút)', 'Duration (minutes)')}<input required type="number" min={15} max={3000} value={edit.duration_minutes} onChange={(e) => setEdit({ ...edit, duration_minutes: Number(e.target.value) })} className={field} /></label>
          <label className={label}>{t('Huỷ miễn phí trước (giờ, 0 = không hoàn)', 'Free cancellation (hours before, 0 = none)')}<input type="number" min={0} max={168} value={edit.free_cancel_hours} onChange={(e) => setEdit({ ...edit, free_cancel_hours: Number(e.target.value) })} className={field} /></label>
          <label className={`${label} sm:col-span-2`}>{t('Ghi chú cho khách', 'Note for travellers')}<input maxLength={1000} value={edit.note ?? ''} onChange={(e) => setEdit({ ...edit, note: e.target.value })} className={field} /></label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={edit.published} onChange={(e) => setEdit({ ...edit, published: e.target.checked })} /> {t('Mở bán trên FoodTrip', 'On sale on FoodTrip')}</label>
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button type="submit" className={primary}>{t('Lưu tuyến', 'Save route')}</button><button type="button" onClick={() => setEdit(null)} className={ghost}>{t('Huỷ', 'Cancel')}</button></div>
        </form>
      )}
      <ul className="grid gap-3">
        {data.routes.map((r) => (
          <li key={r.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
            <div>
              <p className="font-bold">{r.from_name} → {r.to_name} {!r.published && <span className="text-sm font-normal text-ink-faint">· {t('chưa mở bán', 'not on sale')}</span>}</p>
              <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                <dt className="text-ink-muted">{t('Đón', 'Pickup')}</dt><dd>{r.pickup}</dd>
                <dt className="text-ink-muted">{t('Trả', 'Drop-off')}</dt><dd>{r.dropoff}</dd>
                <dt className="text-ink-muted">{t('Thời gian', 'Duration')}</dt><dd>{Math.floor(r.duration_minutes / 60)} {t('giờ', 'h')} {r.duration_minutes % 60} {t('phút', 'min')}</dd>
              </dl>
            </div>
            <button type="button" onClick={() => setEdit({ ...r })} className={ghost}>{t('Sửa', 'Edit')}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function vnToday(offset = 0) { return new Date(Date.now() + 7 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10) }

function Trips({ data, owner, t, lang, reload }) {
  const toast = useToast()
  const [form, setForm] = useState({ route: '', vehicle: '', start: vnToday(1), end: vnToday(7), times: '07:00, 21:30', price: 250000 })
  const [manifest, setManifest] = useState(null)
  const activeVehicles = data.vehicles.filter((v) => v.active)
  async function schedule(e) {
    e.preventDefault()
    try {
      const times = form.times.split(/[,\s]+/).filter(Boolean)
      const n = await scheduleBusTrips({ ...form, times, price: Number(form.price) })
      toast.success(t(`Đã tạo ${n} chuyến.`, `${n} departures added.`)); reload()
    } catch (err) { toast.error(busError(err, lang)) }
  }
  async function act(trip, status) {
    if (status === 'cancelled' && !window.confirm(t('Huỷ chuyến? Khách đã trả qua FoodTrip được hoàn đủ và mọi khách đều được báo.', 'Cancel this departure? Travellers who paid through FoodTrip are refunded in full and everyone is told.'))) return
    try { await setBusTrip(trip.id, status); reload() } catch (err) { toast.error(busError(err, lang)) }
  }
  const byDay = useMemo(() => {
    const groups = new Map()
    for (const trip of data.trips) {
      const day = busDate(trip.departs_at, lang)
      groups.set(day, [...(groups.get(day) ?? []), trip])
    }
    return [...groups]
  }, [data.trips, lang])
  return (
    <div className="grid gap-4">
      {owner && (data.routes.length === 0 || activeVehicles.length === 0
        ? <p className={`${card} text-ink-muted`}>{t('Thêm ít nhất một xe và một tuyến trước khi lên lịch chạy.', 'Add a coach and a route before scheduling departures.')}</p>
        : (
          <form onSubmit={schedule} className={`${card} grid gap-3 grid-cols-1 items-end sm:grid-cols-2 xl:grid-cols-3`}>
            <label className={label}>{t('Tuyến', 'Route')}<select required value={form.route} onChange={(e) => setForm({ ...form, route: e.target.value })} className={field}><option value="">—</option>{data.routes.map((r) => <option key={r.id} value={r.id}>{r.from_name} → {r.to_name}</option>)}</select></label>
            <label className={label}>{t('Xe', 'Coach')}<select required value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })} className={field}><option value="">—</option>{activeVehicles.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.seat_count})</option>)}</select></label>
            <label className={label}>{t('Từ ngày', 'From')}<input type="date" required min={vnToday()} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} className={field} /></label>
            <label className={label}>{t('Đến ngày', 'Until')}<input type="date" required min={form.start} value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} className={field} /></label>
            <label className={label}>{t('Giờ chạy', 'Times')}<input required value={form.times} onChange={(e) => setForm({ ...form, times: e.target.value })} placeholder="07:00, 21:30" className={field} /></label>
            <label className={label}>{t('Giá vé', 'Fare')}<input required type="number" min={10000} step={1000} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={field} /></label>
            <button type="submit" className={primary}><CalendarPlus size={14} /> {t('Tạo chuyến', 'Add')}</button>
          </form>
        ))}
      {byDay.length === 0 && <p className="text-ink-muted">{t('Chưa có chuyến nào trong 62 ngày tới.', 'No departures in the next 62 days.')}</p>}
      {byDay.map(([day, trips]) => (
        <section key={day}>
          <h3 className="mb-2 font-bold">{day}</h3>
          <ul className="grid gap-2">
            {trips.map((trip) => (
              <li key={trip.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                <div>
                  <p className="font-semibold"><span className="tabular">{busTime(trip.departs_at, lang)}</span> · {trip.route.from_name} → {trip.route.to_name} <span className="font-normal text-ink-muted">· {serviceDisplayName(trip.vehicle.name,lang)}</span></p>
                  <p className="text-sm text-ink-muted">{busMoney(trip.price)} · {t('đã bán', 'sold')} {trip.sold}/{trip.seat_count}{trip.held ? ` · ${t('đang giữ', 'held')} ${trip.held}` : ''} · {trip.status === 'open' ? t('mở bán', 'on sale') : trip.status === 'closed' ? t('đóng bán', 'closed') : t('đã huỷ', 'cancelled')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setManifest(trip)} className={ghost}><Ticket size={14} /> {t('Danh sách khách', 'Passengers')}</button>
                  {owner && trip.status === 'open' && <button type="button" onClick={() => act(trip, 'closed')} className={ghost}>{t('Đóng bán', 'Close')}</button>}
                  {owner && trip.status === 'closed' && <button type="button" onClick={() => act(trip, 'open')} className={ghost}>{t('Mở bán lại', 'Reopen')}</button>}
                  {owner && trip.status !== 'cancelled' && <button type="button" onClick={() => act(trip, 'cancelled')} className={`${ghost} text-chili`}><X size={14} /> {t('Huỷ chuyến', 'Cancel')}</button>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {manifest && <Manifest trip={manifest} t={t} lang={lang} onClose={() => { setManifest(null); reload() }} />}
    </div>
  )
}

function Manifest({ trip, t, lang, onClose }) {
  const toast = useToast()
  const dialogRef = useRef(null)
  const fetchManifest = useCallback(() => busTripManifest(trip.id), [trip.id])
  const { data: rows, error, refresh: load } = useBusResource(fetchManifest, 10000)
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  useEffect(() => {
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.querySelector('button')?.focus()
    function containFocus(event) {
      if (event.key !== 'Tab') return
      const items = [...dialogRef.current.querySelectorAll('button:not(:disabled), a[href]')]
      const first = items[0], last = items.at(-1)
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', containFocus)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', containFocus)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])
  const [marking, setMarking] = useState(null)
  const markingRef = useRef(false)
  async function mark(id, status) {
    if (markingRef.current) return
    markingRef.current = true; setMarking(id)
    try { await markBusTicket(id, status); await load() }
    catch (err) { toast.error(busError(err, lang)); load() }
    finally { markingRef.current = false; setMarking(null) }
  }
  return createPortal(
    <div className="fixed inset-0 z-[100] grid grid-cols-1 place-items-center bg-ink/40 p-3 [overflow-wrap:anywhere]" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Danh sách khách', 'Passengers')} className="max-h-[90dvh] min-w-0 w-full max-w-[720px] overflow-auto rounded-2xl bg-surface px-4 pb-4 sm:px-5 shadow-soft">
        <div className="sticky top-0 z-10 mb-3 flex items-start justify-between gap-3 border-b border-line bg-surface py-3">
          <div><h2 className="font-bold">{t('Danh sách khách', 'Passengers')}</h2><p className="text-sm text-ink-muted">{busDate(trip.departs_at, lang)} {busTime(trip.departs_at, lang)} · {trip.route.from_name} → {trip.route.to_name}</p></div>
          <button type="button" onClick={onClose} aria-label={t('Đóng', 'Close')} className="grid size-11 shrink-0 place-items-center rounded-full bg-paper hover:bg-paper-2"><X size={18} /></button>
        </div>
        {error && <div role="alert" className="mb-3 rounded-xl border border-lantern/40 bg-lantern/10 p-3 text-sm"><p>{t('Chưa cập nhật được danh sách khách.', 'Could not refresh the passenger list.')}</p><button type="button" onClick={load} className="mt-2 text-chili underline">{t('Thử lại', 'Retry')}</button></div>}
        {!rows && !error && <Spinner label="…" />}
        {rows && (rows.length === 0 ? <p className="text-ink-muted">{t('Chưa có khách.', 'No passengers yet.')}</p> : (
          <ul className="grid gap-3" aria-label={t('Vé hành khách', 'Passenger tickets')}>
            {rows.map((k) => (
              <li key={k.id} className="min-w-0 rounded-xl border border-line p-4 text-sm" data-testid="manifest-ticket">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-bold">{t('Ghế', 'Seats')} {k.seats.join(', ')} · {k.passenger_name}</p>
                  <span className="rounded-full bg-paper-2 px-2.5 py-1 text-xs font-semibold">{TICKET_STATUS[k.status]?.[lang]}</span>
                </div>
                <a href={`tel:${k.phone}`} className="mt-1 inline-flex min-h-11 items-center font-semibold text-chili">{k.phone}</a>
                <p>{k.payment_status === 'refunded' ? t('Đã hoàn tiền', 'Refunded') : k.payment_status === 'refund_pending' ? t('Chờ hoàn tiền', 'Refund pending') : k.payment_status === 'paid' ? (k.payment_method === 'direct' ? t('Đã thu trực tiếp', 'Collected by operator') : t('Đã trả FoodTrip', 'Paid to FoodTrip')) : ['cancelled', 'expired', 'no_show'].includes(k.status) ? t('Chưa thanh toán · Không thu tiền', 'Unpaid · Do not collect') : k.payment_method === 'direct' ? t(`Cần thu ${busMoney(k.total_price)}`, `Collect ${busMoney(k.total_price)}`) : t('Chờ chuyển khoản', 'Awaiting transfer')}</p>
                <p className="mt-1 break-all font-utility text-xs text-ink-muted">{k.roundtrip_id && <span>{t('Khứ hồi · Mã đơn chung', 'Round trip · Order reference')}: </span>}{k.payment_code}</p>
                {k.status === 'confirmed' && <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={marking !== null} onClick={() => mark(k.id, 'boarded')} className="min-h-11 rounded-full bg-herb/15 px-4 py-2 font-utility text-sm font-bold text-herb disabled:opacity-50">{k.payment_method === 'direct' && k.payment_status !== 'paid' ? t('Đã thu tiền · Lên xe', 'Collected · Boarded') : t('Lên xe', 'Boarded')}</button>
                  <button type="button" disabled={marking !== null} onClick={() => mark(k.id, 'no_show')} className="min-h-11 rounded-full bg-paper-2 px-4 py-2 font-utility text-sm font-bold disabled:opacity-50">{t('Vắng', 'No-show')}</button>
                </div>}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>, document.body
  )
}

function Money({ op, t, lang, onChange }) {
  const toast = useToast()
  const [pay, setPay] = useState(op.payment)
  const [payout, setPayout] = useState(op.payout ?? { bank: '', account: '', holder: '' })
  const fetchStatement = useCallback(() => busStatement(op.id), [op.id])
  const { data: statement, error, refresh } = useBusResource(fetchStatement, 15000)
  const [saving, setSaving] = useState(false)
  const savingPay = useRef(false)
  useEffect(() => { setPay(op.payment) }, [op.payment])
  async function savePay(next) {
    if (savingPay.current) return
    savingPay.current = true; setSaving(true)
    try { await setBusPaymentOptions(op.id, next); setPay(next); onChange() } catch (err) { toast.error(busError(err, lang)); onChange() }
    finally { savingPay.current = false; setSaving(false) }
  }
  async function savePayout(e) {
    e.preventDefault()
    try { await setBusPayout(op.id, payout); toast.success(t('Đã lưu tài khoản nhận tiền.', 'Payout account saved.')); onChange() } catch (err) { toast.error(busError(err, lang)) }
  }
  const u = statement?.unsettled
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card}>
        <h2 className="font-bold">{t('Cách khách thanh toán', 'How travellers pay')}</h2>
        <label className="mt-3 flex gap-2 text-sm"><input type="checkbox" disabled={saving} checked={pay.online} onChange={(e) => savePay({ ...pay, online: e.target.checked })} /> {t('Trả trước qua FoodTrip (QR). FoodTrip giữ tiền và chuyển lại sau chuyến, trừ hoa hồng.', 'Prepay through FoodTrip (QR). FoodTrip holds it and pays you after the trip, less commission.')}</label>
        <label className="mt-2 flex gap-2 text-sm"><input type="checkbox" disabled={saving} checked={pay.direct} onChange={(e) => savePay({ ...pay, direct: e.target.checked })} /> {t('Trả nhà xe khi lên xe. Nhà xe thu tiền và chuyển hoa hồng cho FoodTrip khi đối soát.', 'Pay on boarding. You collect it and pay FoodTrip the commission at settlement.')}</label>
        <p className="mt-3 text-sm text-ink-muted">{t('Hoa hồng', 'Commission')}: {op.commission_pct}%</p>
        {saving && <p role="status" className="mt-2 text-sm text-ink-muted">{t('Đang lưu cách thanh toán…', 'Saving payment options…')}</p>}
      </section>
      <form onSubmit={savePayout} className={`${card} grid gap-3`}>
        <h2 className="font-bold">{t('Tài khoản nhận tiền', 'Payout account')}</h2>
        <label className={label}>{t('Ngân hàng', 'Bank')}<input required value={payout.bank ?? ''} onChange={(e) => setPayout({ ...payout, bank: e.target.value })} className={field} /></label>
        <label className={label}>{t('Số tài khoản', 'Account number')}<input required inputMode="numeric" value={payout.account ?? ''} onChange={(e) => setPayout({ ...payout, account: e.target.value.replace(/\D/g, '') })} className={field} /></label>
        <label className={label}>{t('Chủ tài khoản', 'Holder')}<input required value={payout.holder ?? ''} onChange={(e) => setPayout({ ...payout, holder: e.target.value.toUpperCase() })} className={field} /></label>
        <div><button type="submit" className={primary}>{t('Lưu', 'Save')}</button></div>
      </form>
      <section className={`${card} lg:col-span-2`}>
        <h2 className="font-bold">{t('Đối soát', 'Settlement')}</h2>
        {error && <div role="alert" className="mt-3 text-sm"><p>{t('Chưa cập nhật được đối soát.', 'Could not refresh settlement.')}</p><button type="button" onClick={refresh} className={`${ghost} mt-2`}>{t('Thử lại', 'Retry')}</button></div>}
        {!statement ? (!error && <Spinner label="…" />) : (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-herb/10 px-4 py-3 text-herb">
              <span className="text-sm font-semibold">{t('Chưa đối soát', 'Not yet settled')} · {u.count} {t('vé', 'tickets')}</span>
              <strong className="tabular-nums">{u.net >= 0 ? t(`FoodTrip trả bạn ${busMoney(u.net)}`, `FoodTrip owes you ${busMoney(u.net)}`) : t(`Bạn trả FoodTrip ${busMoney(-u.net)}`, `You owe FoodTrip ${busMoney(-u.net)}`)}</strong>
            </div>
            <dl className="mt-3 grid gap-2 sm:grid-cols-3">
              {[[t('Doanh thu', 'Gross'), u.gross], [t('Đã thu qua FoodTrip', 'Paid via FoodTrip'), u.paid_online], [t('Hoa hồng', 'Commission'), u.commission]].map(([name, amount]) =>
                <div key={name} className="flex min-w-0 flex-wrap justify-between gap-1 rounded-xl bg-paper p-3 sm:flex-col">
                  <dt className="text-sm text-ink-muted">{name}</dt>
                  <dd className="font-bold tabular-nums">{busMoney(amount)}</dd>
                </div>
              )}
            </dl>
            <ul className="mt-3 grid gap-1 text-sm">
              {statement.settlements.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-2 border-t border-line pt-1">
                  <span>{t('Đến', 'Until')} {s.period_end} · {s.item_count} {t('vé', 'tickets')}</span>
                  <span>{busMoney(s.net)} · {s.status === 'paid' ? t('đã thanh toán', 'paid') : t('chờ thanh toán', 'pending')}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  )
}

function Team({ op, t, lang }) {
  const toast = useToast()
  const [email, setEmail] = useState('')
  const fetchTeam = useCallback(() => busTeam(op.id), [op.id])
  const { data: team, error, refresh: load } = useBusResource(fetchTeam, 30000)
  async function change(address, add) {
    try { await setBusStaff(op.id, address, add); setEmail(''); load() } catch (err) { toast.error(busError(err, lang)) }
  }
  return (
    <section className={card}>
      <h2 className="font-bold">{t('Nhân viên soát vé', 'Check-in staff')}</h2>
      <p className="text-sm text-ink-muted">{t('Nhân viên xem danh sách khách và đánh dấu lên xe; không thấy tiền và cài đặt.', 'Staff see passengers and check them in; not money or settings.')}</p>
      <form onSubmit={(e) => { e.preventDefault(); change(email, true) }} className="mt-3 flex flex-wrap gap-2">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-label={t('Email nhân viên', 'Staff email')} placeholder="email@…" className={`${field} mt-0 max-w-xs`} />
        <button type="submit" className={primary}><Plus size={14} /> {t('Thêm', 'Add')}</button>
      </form>
      {error && <div role="alert" className="mt-3 text-sm"><p>{t('Chưa cập nhật được nhân viên.', 'Could not refresh staff.')}</p><button type="button" onClick={load} className={`${ghost} mt-2`}>{t('Thử lại', 'Retry')}</button></div>}
      {!team && !error && <Spinner label="…" />}
      {team?.length === 0 && <p className="mt-3 text-sm text-ink-muted">{t('Chưa có nhân viên.', 'No staff yet.')}</p>}
      <ul className="mt-3 grid gap-1 text-sm">
        {(team ?? []).map((m) => (
          <li key={m.user_id} className="flex items-center justify-between gap-3 border-t border-line py-2">
            <span className="min-w-0 font-semibold"><span className="block">{m.email}</span><span className="mt-1 block w-fit rounded-full bg-herb/10 px-2 py-1 text-xs text-herb">{m.role === 'owner' ? t('chủ', 'owner') : t('nhân viên', 'staff')}</span></span>
            {m.role === 'staff' && <button type="button" onClick={() => change(m.email, false)} aria-label={t(`Gỡ ${m.email}`, `Remove ${m.email}`)} className="min-w-11 shrink-0 rounded-full border border-line px-3 font-semibold text-chili">{t('Gỡ', 'Remove')}</button>}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-ink-muted"><Link to="/bus" className="text-chili">{t('Xem trang tìm vé của khách →', 'See the traveller search →')}</Link></p>
    </section>
  )
}
