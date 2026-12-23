import Table from '../components/portal/RecordsTable.jsx'
import { Balance, BankLine, MoneyFields, financeButton, financeFooter, financeRow } from '../components/admin/Finance.jsx'
import { ServiceList, serviceRow, serviceActions, serviceTitle } from '../components/admin/ServiceList.jsx'
import { useBusResource } from '../hooks/useBusResource.js'
import EcosystemOperations from '../components/portal/EcosystemOperations.jsx'
import TourAutoSchedule from '../components/tours/TourAutoSchedule.jsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowSquareOut, ArrowsClockwise, Bed, ChartBar, ChatCircleText, DownloadSimple, EnvelopeSimple,
  X, Lock, LockKey, MagnifyingGlass, Trash, UserCircle, Users, VideoCamera, WarningCircle, Check, ArrowCounterClockwise, Receipt, CaretDown, ClockCounterClockwise, ShieldCheck, Buildings, Wallet, Compass, Star, Robot, CalendarBlank, Tag, Flag, Bus,
} from '@phosphor-icons/react'
import * as admin from '../lib/admin.js'
import { ChartCard, HBarList, SegmentedBar, TimeChart } from '../components/charts/Charts.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import AuthModal from '../components/auth/AuthModal.jsx'
import { useInputDialog } from '../components/ui/useInputDialog.jsx'
import { FULFILLMENT, PROPERTY_TYPES } from '../lib/partner.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { TourOperatorReview } from './TourPartner.jsx'
import AdminReviews from '../components/reviews/AdminReviews.jsx'
import SystemReadiness from '../components/portal/SystemReadiness.jsx'
import AdminSecurity from '../components/admin/AdminSecurity.jsx'
import AdminAssistant from '../components/admin/AdminAssistant.jsx'
import AdminEvents from '../components/admin/AdminEvents.jsx'
import AdminOffers from '../components/admin/AdminOffers.jsx'
import AdminReports from '../components/admin/AdminReports.jsx'
import AdminBus from '../components/admin/AdminBus.jsx'
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx'
import { BUTTON } from '../components/ui/buttonStyles.js'

const TABS = [
  { id: 'operations', icon: ChartBar, vi: 'Vận hành & tài chính', en: 'Operations & finance' },
  { id: 'overview', icon: ChartBar, vi: 'Tổng quan', en: 'Overview' },
  { id: 'system', icon: ShieldCheck, vi: 'Trạng thái hệ thống', en: 'System readiness' },
  { id: 'security', icon: LockKey, vi: 'Bảo mật', en: 'Security' },
  { id: 'bookings', icon: Bed, vi: 'Đặt phòng', en: 'Bookings' },
  { id: 'payments', icon: Receipt, vi: 'Giao dịch', en: 'Payments' },
  { id: 'settlements', icon: Wallet, vi: 'Đối soát & hoàn tiền', en: 'Payouts & refunds' },
  { id: 'partners', icon: Buildings, vi: 'Đối tác', en: 'Partners' },
  { id: 'tour-partners', icon: Compass, vi: 'Tour & đối tác tour', en: 'Tours & operators' },
  { id: 'bus', icon: Bus, vi: 'Nhà xe & vé xe', en: 'Bus operators' },
  { id: 'reviews', icon: Star, vi: 'Đánh giá', en: 'Reviews' },
  { id: 'reports', icon: Flag, vi: 'Báo cáo vi phạm', en: 'Content reports' },
  { id: 'community', icon: ChatCircleText, vi: 'Cộng đồng', en: 'Community' },
  { id: 'videos', icon: VideoCamera, vi: 'Video review', en: 'Video reviews' },
  { id: 'messages', icon: EnvelopeSimple, vi: 'Liên hệ', en: 'Messages' },
  { id: 'assistant', icon: Robot, vi: 'Trợ lý', en: 'Assistant' },
  { id: 'events', icon: CalendarBlank, vi: 'Sự kiện', en: 'Events' },
  { id: 'offers', icon: Tag, vi: 'Ưu đãi', en: 'Offers' },
  { id: 'subscribers', icon: Users, vi: 'Bản tin', en: 'Newsletter' },
  { id: 'users', icon: UserCircle, vi: 'Người dùng', en: 'Users' },
  { id: 'audit', icon: ClockCounterClockwise, vi: 'Nhật ký', en: 'Activity log' },
]

const BOOKING_STATUS = {
  pending: { vi: 'Chờ thanh toán', en: 'Pending', style: 'bg-lantern/20 text-lantern' },
  paid: { vi: 'Đã thanh toán', en: 'Paid', style: 'bg-herb text-herb-ink' },
  failed: { vi: 'Thất bại', en: 'Failed', style: 'bg-chili/15 text-chili' },
  cancelled: { vi: 'Đã huỷ', en: 'Cancelled', style: 'bg-paper-2 text-ink-faint' },
  refunded: { vi: 'Đã hoàn tiền', en: 'Refunded', style: 'bg-ink/10 text-ink-muted' },
}

const DANGER = 'inline-flex items-center gap-1.5 rounded-full border border-chili/40 px-3 py-1.5 font-utility text-xs font-semibold text-chili transition-colors hover:bg-chili hover:text-chili-ink disabled:opacity-50'
const PRIMARY = 'inline-flex items-center gap-2 font-utility font-semibold text-md px-6 py-[13px] rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted transition-shadow'

const formatVnd = (n) => `${Number(n ?? 0).toLocaleString('vi-VN')}đ`
const formatDate = (value, withTime = true) => (value
  ? new Date(value).toLocaleString('vi-VN', withTime ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'short' })
  : '—')

/**
 * Loads one page of a list and reloads it on demand. `load` gets the page
 * index; its identity decides when the list starts again from page one.
 */
function usePagedList(load) {
  const [state, setState] = useState({ status: 'loading', rows: [], count: null })
  const [pageIndex, setPageIndex] = useState(0)
  const [tick, setTick] = useState(0)

  useEffect(() => setPageIndex(0), [load])
  useEffect(() => {
    let cancelled = false
    setState((s) => ({ ...s, status: 'loading' }))
    load(pageIndex)
      .then(({ rows, count }) => { if (!cancelled) setState({ status: 'ready', rows, count }) })
      .catch(() => { if (!cancelled) setState({ status: 'error', rows: [], count: null }) })
    return () => { cancelled = true }
  }, [load, pageIndex, tick])

  return { ...state, pageIndex, setPageIndex, reload: () => setTick((n) => n + 1) }
}

export default function Admin() {
  const { lang } = useLanguage()
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const { user, loading: authLoading, hasAuth } = useAuth()
  const [access, setAccess] = useState('checking')
  const [accessRevision, setAccessRevision] = useState(0)
  const [authOpen, setAuthOpen] = useState(false)

  useEffect(() => {
    let active = true
    if (!user) { setAccess('signed-out'); return }
    setAccess('checking')
    admin.getAdminStatus().then((status) => { if (active) setAccess(status) }).catch(() => { if (active) setAccess('error') })
    return () => { active = false }
  }, [user, accessRevision])

  const header = (
    <div className="mb-5 max-w-[700px]">
      <h1 className="text-2xl font-bold leading-tight md:text-3xl">{t('Trang quản trị FoodTrip', 'FoodTrip admin')}</h1>
    </div>
  )

  let body
  if (authLoading || access === 'checking') body = <Spinner label={t('Đang kiểm tra quyền…', 'Checking access…')} />
  else if (access === 'signed-out') {
    body = <EmptyState icon={Lock} title={t('Đăng nhập để vào trang quản trị', 'Log in to continue')}
      body={t('Trang này chỉ dành cho tài khoản quản trị.', 'This page is for administrator accounts only.')}
      action={hasAuth && <button type="button" onClick={() => setAuthOpen(true)} className={PRIMARY}><UserCircle size={16} />{t('Đăng nhập', 'Log in')}</button>} />
  } else if (access === 'not-admin') {
    body = <EmptyState icon={Lock} title={t('Tài khoản này không có quyền quản trị', 'This account is not an administrator')}
      body={t(`Bạn đang đăng nhập bằng ${user.email}. Quyền quản trị được cấp trong cơ sở dữ liệu.`, `You are signed in as ${user.email}. Admin rights are granted in the database.`)} />
  } else if (access === 'not-installed') {
    body = <EmptyState icon={WarningCircle} title={t('Chưa cài đặt quyền quản trị', 'Admin roles are not set up')}
      body={t('Cơ sở dữ liệu chưa có migration quản trị (supabase/migrations/20260923120000_admin.sql).', 'The admin migration (supabase/migrations/20260923120000_admin.sql) has not been applied.')} />
  } else if (access === 'error') {
    body = <EmptyState icon={WarningCircle} title={t('Không kiểm tra được quyền', 'Could not check access')}
      action={<button type="button" onClick={() => setAccessRevision((n) => n + 1)} className={BUTTON}><ArrowsClockwise size={14} />{t('Thử lại', 'Retry')}</button>} />
  } else {
    body = (
      <AdminWorkspace sections={TABS} lang={lang}>
        {(tab, setTab) => <div className="space-y-5">
          {tab === 'overview' && <Overview t={t} onOpen={setTab} />}
          {tab === 'operations' && <EcosystemOperations lang={lang} />}
          {tab === 'system' && <SystemReadiness lang={lang} />}
          {tab === 'security' && <AdminSecurity t={t} />}
          {tab === 'bookings' && <BookingsTab t={t} lang={lang} />}
          {tab === 'payments' && <PaymentsTab t={t} />}
          {tab === 'partners' && <PartnersTab t={t} />}
          {tab === 'settlements' && <SettlementsTab t={t} />}
          {tab === 'tour-partners' && <div className="space-y-6"><TourOperatorReview /><AdminTourOperators t={t} /><AdminTours t={t} /></div>}
          {tab === 'bus' && <AdminBus t={t} lang={lang} />}
          {tab === 'reviews' && <AdminReviews t={t} lang={lang} />}
          {tab === 'reports' && <AdminReports t={t} lang={lang} />}
          {tab === 'community' && <CommunityTab t={t} />}
          {tab === 'videos' && <VideosTab t={t} />}
          {tab === 'messages' && <MessagesTab t={t} />}
          {tab === 'assistant' && <AdminAssistant t={t} lang={lang} />}
          {tab === 'events' && <AdminEvents t={t} lang={lang} />}
          {tab === 'offers' && <AdminOffers t={t} lang={lang} />}
          {tab === 'subscribers' && <SubscribersTab t={t} />}
          {tab === 'users' && <UsersTab t={t} currentUserId={user.id} />}
          {tab === 'audit' && <AuditTab t={t} />}
        </div>}
      </AdminWorkspace>
    )
  }

  return (
    <>
      {access === 'admin' ? body : <div className="mx-auto max-w-[1280px] px-4 py-6 md:px-8 md:py-10">{header}{body}</div>}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </>
  )
}

function Panel({ title, count, actions, children }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <h2 className="text-lg font-bold">{title}{count != null && <span className="ml-2 inline-flex rounded-full bg-herb/10 px-2.5 py-1 text-xs font-bold tabular-nums text-herb">{count.toLocaleString('vi-VN')}</span>}</h2>
        {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  )
}

/** Loading, error, empty and pager around a list. */
function ListState({ list, t, empty, children, paginated = true }) {
  if (list.status === 'loading' && !list.rows.length) return <Spinner label={t('Đang tải…', 'Loading…')} />
  if (list.status === 'error') {
    return <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-chili/10 px-4 py-3 text-sm text-chili">
      {t('Không tải được dữ liệu.', 'Could not load this list.')}
      <button type="button" onClick={list.reload} className={BUTTON}><ArrowsClockwise size={14} />{t('Thử lại', 'Retry')}</button>
    </div>
  }
  if (!list.rows.length) return <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-ink-muted">{empty}</p>
  const pages = list.count != null ? Math.max(1, Math.ceil(list.count / admin.PAGE_SIZE)) : null
  const hasNext = pages != null ? list.pageIndex + 1 < pages : list.rows.length === admin.PAGE_SIZE
  return (
    <div className={list.status === 'loading' ? 'opacity-60 transition-opacity' : ''}>
      {children}
      {paginated && (list.pageIndex > 0 || hasNext) && (
        <div className="mt-4 flex items-center justify-end gap-2 font-utility text-2xs text-ink-muted">
          <button type="button" className={BUTTON} disabled={list.status === 'loading' || list.pageIndex === 0} onClick={() => list.setPageIndex(list.pageIndex - 1)}>{t('Trước', 'Previous')}</button>
          <span>{t('Trang', 'Page')} {list.pageIndex + 1}{pages != null && ` / ${pages}`}</span>
          <button type="button" className={BUTTON} disabled={list.status === 'loading' || !hasNext} onClick={() => list.setPageIndex(list.pageIndex + 1)}>{t('Sau', 'Next')}</button>
        </div>
      )}
    </div>
  )
}

/** Server errors from the admin functions, in words an admin can act on. */
const ERROR_TEXT = {
  'refund-changed': ['Khoản hoàn hoặc tài khoản nhận vừa thay đổi. Hãy xem lại thông tin mới trước khi xác nhận.', 'The refund or account changed. Review the updated details before confirming.'],
  'refund-account-required': ['Chưa có tài khoản nhận hoàn tiền hợp lệ.', 'A valid refund account is required.'],
  'note-required': ['Hãy ghi chú (ít nhất 3 ký tự) — ví dụ khách trả bằng cách nào.', 'Add a note (3+ characters) — how the money was paid, say.'],
  'amount-too-small': ['Số tiền giao dịch nhỏ hơn tổng tiền của đơn.', 'The transfer is less than the booking total.'],
  'booking-not-found': ['Không tìm thấy đơn với mã thanh toán này.', 'No booking has that payment code.'],
  'booking-not-pending': ['Đơn này không còn ở trạng thái chờ thanh toán.', 'That booking is no longer pending.'],
  'transition-not-allowed': ['Không thể chuyển đơn sang trạng thái này.', 'That status change is not allowed.'],
  'transaction-already-handled': ['Giao dịch này đã được xử lý.', 'That transfer has already been handled.'],
  'cannot-remove-self': ['Bạn không thể tự gỡ quyền admin của chính mình.', 'You cannot remove your own admin rights.'],
  'not-admin': ['Tài khoản không có quyền quản trị.', 'This account is not an administrator.'],
  'user-not-found': ['Không có tài khoản FoodTrip nào dùng email này. Người đó cần đăng ký trước.', 'No FoodTrip account uses that email. They need to sign up first.'],
  'last-owner': ['Đơn vị phải còn ít nhất một chủ. Thêm chủ mới trước khi gỡ hoặc đổi vai trò người này.', 'The operator must keep an owner. Add a new owner before removing or changing this one.'],
  'operator-not-approved': ['Đơn vị này chưa được duyệt.', 'This operator is not approved.'],
  'member-not-found': ['Người này không còn trong đơn vị.', 'That person is no longer in the operator.'],
}
function explainError(error, t) {
  const key = Object.keys(ERROR_TEXT).find((k) => String(error?.message ?? '').includes(k))
  return key ? t(...ERROR_TEXT[key]) : t('Thao tác không thành công. Vui lòng thử lại.', 'That did not work. Please try again.')
}

/** Runs an action (after confirmation, if asked), then reloads the list. */
function useAction(list, t) {
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const run = async (id, confirmText, action) => {
    if (confirmText && !window.confirm(confirmText)) return false
    setBusyId(id); setError('')
    let ok = true
    try { await action(); list.reload() } catch (err) { ok = false; setError(explainError(err, t)) }
    setBusyId(null)
    return ok
  }
  return { busyId, error, run }
}

function ActionError({ error }) {
  return error ? <p role="alert" className="mb-3 rounded-xl bg-chili/10 px-4 py-2.5 text-sm text-chili">{error}</p> : null
}



function Overview({ t, onOpen }) {
  const [state, setState] = useState({ status: 'loading', data: null })
  const load = useCallback(() => {
    setState({ status: 'loading', data: null })
    admin.getOverview().then((data) => setState({ status: 'ready', data })).catch(() => setState({ status: 'error', data: null }))
  }, [])
  useEffect(load, [load])

  if (state.status === 'loading') return <Spinner label={t('Đang tải số liệu…', 'Loading figures…')} />
  if (state.status === 'error') return <ListState list={{ status: 'error', rows: [], reload: load }} t={t} />
  const d = state.data
  const bookings = d.bookings ?? {}
  const totalBookings = Object.values(bookings).reduce((a, b) => a + b, 0)
  const days = d.by_day ?? []
  const shortVnd = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n))
  const seriesOf = (key) => days.map((day) => { const date = new Date(day.day); return { label: `${date.getDate()}/${date.getMonth() + 1}`, full: formatDate(day.day, false), value: Number(day[key]) || 0 } })
  const sumOf = (key) => days.reduce((sum, day) => sum + (Number(day[key]) || 0), 0)
  const dayRows = days.map((day) => [formatDate(day.day, false), formatVnd(day.revenue), day.bookings, day.signups])
  const statusParts = Object.entries(BOOKING_STATUS).map(([key, s], i) => ({ key, label: t(s.vi, s.en), value: bookings[key] ?? 0, slot: i + 1 }))
  const contentItems = [
    { label: t('Bình luận', 'Comments'), value: d.comments ?? 0 },
    { label: t('Lịch trình đã lưu', 'Saved trips'), value: d.itineraries ?? 0 },
    { label: t('Bài cộng đồng', 'Community posts'), value: d.posts ?? 0 },
    { label: t('Video review', 'Video reviews'), value: d.video_reviews ?? 0 },
    { label: t('Người nhận bản tin', 'Subscribers'), value: d.subscribers ?? 0 },
  ].sort((a, b) => b.value - a.value)
  const cards = [
    { label: t('Tiền phòng đã trả · 30 ngày', 'Hotel payments · 30 days'), value: formatVnd(d.revenue_30d), note: t(`Tổng: ${formatVnd(d.revenue_paid)}`, `All time: ${formatVnd(d.revenue_paid)}`), tab: 'bookings' },
    { label: t('Tiền phòng chờ thanh toán', 'Hotel payments pending'), value: formatVnd(d.pending_amount), note: t(`${bookings.pending ?? 0} đơn`, `${bookings.pending ?? 0} bookings`), tab: 'bookings' },
    { label: t('Giao dịch cần xem', 'Transfers to review'), value: d.payments_attention ?? '—', tab: 'payments', alert: d.payments_attention > 0 },
    { label: t('Tin nhắn chưa xử lý', 'Open messages'), value: d.messages_open ?? '—', tab: 'messages', alert: d.messages_open > 0 },
    { label: t('Khách sạn từ chối — cần hoàn tiền', 'Hotel rejected — refund due'), value: d.hotel_rejected_paid ?? 0, tab: 'bookings', alert: d.hotel_rejected_paid > 0 },
    { label: t('Đơn đăng ký đối tác', 'Partner applications'), value: d.partner_applications ?? 0, tab: 'partners', alert: d.partner_applications > 0 },
    { label: t('Đặt phòng', 'Bookings'), value: totalBookings, note: t(`${bookings.paid ?? 0} đã trả · ${bookings.refunded ?? 0} hoàn tiền`, `${bookings.paid ?? 0} paid · ${bookings.refunded ?? 0} refunded`), tab: 'bookings' },
    { label: t('Người dùng', 'Users'), value: d.users ?? '—', note: t(`${d.users_7d == null ? '—' : '+' + d.users_7d} trong 7 ngày`, `${d.users_7d == null ? '—' : '+' + d.users_7d} in 7 days`), tab: 'users' },
    { label: t('Bài cộng đồng', 'Community posts'), value: d.posts ?? '—', note: t(`${d.comments ?? '—'} bình luận · ${d.video_reviews ?? '—'} video`, `${d.comments ?? '—'} comments · ${d.video_reviews ?? '—'} videos`), tab: 'community' },
    { label: t('Lịch trình đã lưu', 'Saved itineraries'), value: d.itineraries ?? '—', note: t(`${d.subscribers ?? '—'} người nhận bản tin`, `${d.subscribers ?? '—'} newsletter subscribers`), tab: 'subscribers' },
  ]

  return (
    <div className="space-y-6">
      <PartnerOverview t={t} onOpen={onOpen} />
      <h2 className="text-lg font-bold">{t('Toàn hệ thống', 'Platform')}</h2>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => (
          <button key={card.label} type="button" onClick={() => onOpen(card.tab)}
            className={`flex min-w-0 flex-col rounded-2xl border bg-surface p-3 text-left transition-colors hover:border-chili sm:p-4 ${card.tab === 'bookings' && typeof card.value === 'string' ? 'col-span-2 sm:col-span-1' : ''} ${card.alert ? 'border-chili/50' : 'border-line'}`}>
            <div className="text-sm font-semibold text-ink-muted">{card.label}</div>
            <div className={`mt-1.5 max-w-full text-lg font-bold tabular-nums sm:text-xl xl:text-2xl ${card.alert ? 'text-chili' : ''}`}>{typeof card.value === 'number' ? card.value.toLocaleString('vi-VN') : card.value}</div>
            {card.note && <div className="mt-1 text-xs text-ink-muted">{card.note}</div>}
          </button>
        ))}
      </div>
      <h2 className="text-lg font-bold">{t('Biểu đồ — 14 ngày gần nhất', 'Charts — last 14 days')}</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard t={t} className="lg:col-span-2" title={t('Doanh thu theo ngày', 'Revenue per day')} value={formatVnd(sumOf('revenue'))} note={t('Đơn đã thanh toán, 14 ngày', 'Paid bookings, 14 days')}
          columns={[t('Ngày', 'Day'), t('Doanh thu', 'Revenue'), t('Đơn mới', 'Bookings'), t('Người dùng mới', 'New users')]} rows={dayRows}>
          <TimeChart data={seriesOf('revenue')} kind="area" color="var(--herb)" format={shortVnd} ariaLabel={t('Biểu đồ doanh thu 14 ngày; xem Bảng số liệu để đọc từng ngày', 'Revenue chart for 14 days; open the data table to read each day')} />
        </ChartCard>
        <ChartCard t={t} title={t('Tình trạng đơn đặt phòng', 'Bookings by status')} value={totalBookings.toLocaleString('vi-VN')} note={t('Tất cả đơn từ trước tới nay', 'All bookings to date')}
          columns={[t('Tình trạng', 'Status'), t('Số đơn', 'Bookings')]} rows={statusParts.map((part) => [part.label, part.value])}>
          <SegmentedBar t={t} parts={statusParts} ariaLabel={statusParts.map((part) => `${part.label}: ${part.value}`).join(', ')} />
        </ChartCard>
        <ChartCard t={t} title={t('Đơn đặt phòng mới', 'New bookings')} value={sumOf('bookings').toLocaleString('vi-VN')} note={t('14 ngày', '14 days')} columns={[t('Ngày', 'Day'), t('Đơn mới', 'Bookings')]} rows={days.map((day) => [formatDate(day.day, false), day.bookings])}>
          <TimeChart data={seriesOf('bookings')} kind="bar" color="var(--chili)" ariaLabel={t('Biểu đồ cột đơn mới theo ngày', 'New bookings per day, columns')} />
        </ChartCard>
        <ChartCard t={t} title={t('Người dùng mới', 'New users')} value={sumOf('signups').toLocaleString('vi-VN')} note={t('14 ngày', '14 days')} columns={[t('Ngày', 'Day'), t('Người dùng mới', 'New users')]} rows={days.map((day) => [formatDate(day.day, false), day.signups])}>
          <TimeChart data={seriesOf('signups')} kind="bar" color="var(--lantern)" ariaLabel={t('Biểu đồ cột người dùng mới theo ngày', 'New users per day, columns')} />
        </ChartCard>
        <ChartCard t={t} title={t('Nội dung trên FoodTrip', 'Content on FoodTrip')} note={t('Tổng số đến hôm nay', 'Totals to date')} columns={[t('Loại', 'Kind'), t('Số lượng', 'Count')]} rows={contentItems.map((it) => [it.label, it.value])}>
          <HBarList items={contentItems} color="var(--herb)" />
        </ChartCard>
      </div>
    </div>
  )
}

function DetailRow({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm">{children || '—'}</dd>
    </div>
  )
}

/** Everything about one booking, with the transfers SePay tied to it. */
function BookingDetail({ booking: b, t, lang }) {
  const [transactions, setTransactions] = useState(null)
  useEffect(() => {
    admin.getBookingTransactions(b.id).then(setTransactions).catch(() => setTransactions([]))
  }, [b.id])
  return (
    <div className="grid gap-4 rounded-xl border border-line bg-surface p-3 sm:p-4 xl:grid-cols-2">
      <dl className="grid min-w-0 gap-3 sm:grid-cols-2">
        <DetailRow label={t('Mã đơn', 'Booking id')}><span className="font-utility text-2xs">{b.id}</span></DetailRow>
        <DetailRow label={t('Mã thanh toán', 'Payment code')}><span className="font-utility">{b.payment_code}</span></DetailRow>
        <DetailRow label={t('Khách', 'Guest')}>{b.guest_name}</DetailRow>
        <DetailRow label={t('Liên hệ', 'Contact')}>{[b.guest_email, b.guest_phone].filter(Boolean).join(' · ')}</DetailRow>
        <DetailRow label={t('Giá / đêm', 'Per night')}>{formatVnd(b.price_per_night)}</DetailRow>
        <DetailRow label={t('Tổng giá phòng', 'Room total')}>{formatVnd(b.total_price)}</DetailRow>
        {b.transfer_total != null && <DetailRow label={t('Số tiền chuyển khoản', 'Transfer amount')}>{formatVnd(b.transfer_total)}</DetailRow>}
        <DetailRow label={t('Cổng thanh toán', 'Provider')}>{b.payment_provider}</DetailRow>
        <DetailRow label={t('Mã giao dịch', 'Reference')}>{b.payment_txn_ref}</DetailRow>
        <DetailRow label={t('Đặt lúc', 'Booked')}>{formatDate(b.created_at)}</DetailRow>
        <DetailRow label={t('Thanh toán lúc', 'Paid')}>{b.paid_at && formatDate(b.paid_at)}</DetailRow>
        <DetailRow label={t('Địa chỉ khách sạn', 'Hotel address')}>{b.hotel_address}</DetailRow>
        <DetailRow label={t('Mã khách sạn', 'Hotel id')}><span className="font-utility text-2xs">{b.hotel_place_id}</span></DetailRow>
      </dl>
      <div className="min-w-0">
        <div className="mb-2 font-utility text-micro uppercase tracking-wide text-ink-faint">{t('Giao dịch chuyển khoản', 'Bank transfers')}</div>
        {transactions == null && <Spinner label={t('Đang tải…', 'Loading…')} />}
        {transactions?.length === 0 && <p className="text-sm text-ink-muted">{t('Chưa có giao dịch nào gắn với đơn này.', 'No transfers linked to this booking.')}</p>}
        <ul className="space-y-2">
          {transactions?.map((tx) => {
            const o = PAYMENT_OUTCOME[tx.outcome] ?? PAYMENT_OUTCOME.processing
            return (
              <li key={tx.id} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-utility font-semibold">{formatVnd(tx.amount)}</span><span className={`rounded-full px-2 py-0.5 font-utility text-micro font-semibold ${o.style}`}>{o[lang]}</span></div>
                <div className="text-2xs text-ink-muted">{formatDate(tx.transaction_date)} · {tx.gateway} · #{tx.id}</div>
                <div className="line-clamp-2 text-2xs text-ink-faint">{tx.content}</div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

const BOOKING_CSV_COLUMNS = ['id', 'payment_code', 'payment_status', 'payment_provider', 'payment_txn_ref', 'total_price', 'transfer_total', 'price_per_night', 'nights', 'guests', 'check_in', 'check_out', 'hotel_name', 'room_name', 'guest_name', 'guest_email', 'guest_phone', 'created_at', 'paid_at']

function BookingsTab({ t, lang }) {
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [exporting, setExporting] = useState(false)
  const load = useCallback((pageIndex) => admin.listBookings({ status, search: query, pageIndex }), [status, query])
  const list = usePagedList(load)
  const { busyId, error, run } = useAction(list, t)
  const [dialog, ask] = useInputDialog(t)

  async function markPaid(b) {
    const note = await ask({
      title: t('Xác nhận đã thu tiền', 'Confirm payment received'),
      body: t(`Đơn ${b.payment_code} · ${formatVnd(b.transfer_total ?? b.total_price)}. Dùng khi tiền đến ngoài webhook — khách ghi sai nội dung, trả tiền mặt…`, `Booking ${b.payment_code} · ${formatVnd(b.transfer_total ?? b.total_price)}. For money that arrived outside the webhook — a mistyped note, cash…`),
      label: t('Ghi chú (bắt buộc)', 'Note (required)'), placeholder: t('VD: khách chuyển khoản ghi sai nội dung, đã đối chiếu sao kê', 'e.g. transfer with a wrong note, checked on the statement'),
      confirmLabel: t('Xác nhận đã thu', 'Confirm received'), minLength: 3,
    })
    if (note != null) run(b.id, null, () => admin.setBookingStatus(b.id, 'paid', note))
  }
  async function markRefunded(b) {
    const note = await ask({
      title: t('Đánh dấu đã hoàn tiền', 'Mark as refunded'),
      body: t(`Chỉ đánh dấu sau khi đã thực sự chuyển trả ${formatVnd(b.refund_amount > 0 ? b.refund_amount : b.transfer_total ?? b.total_price)} cho khách.`, `Only after ${formatVnd(b.refund_amount > 0 ? b.refund_amount : b.transfer_total ?? b.total_price)} has actually been sent back.`),
      label: t('Ghi chú (bắt buộc)', 'Note (required)'), placeholder: t('VD: đã hoàn qua chuyển khoản ngày 26/9', 'e.g. refunded by transfer on 26/9'),
      confirmLabel: t('Đã hoàn tiền', 'Refunded'), minLength: 3, danger: true,
    })
    if (note != null) run(b.id, null, () => admin.setBookingStatus(b.id, 'refunded', note))
  }
  async function exportCsv() {
    setExporting(true)
    try {
      const rows = await admin.allBookings({ status, search: query })
      admin.downloadCsv(`foodtrip-dat-phong-${new Date().toISOString().slice(0, 10)}.csv`, rows, BOOKING_CSV_COLUMNS)
    } finally { setExporting(false) }
  }

  return (
    <Panel title={t('Đặt phòng', 'Bookings')} count={list.count}
      actions={<>
        <form onSubmit={e => { e.preventDefault(); setQuery(search.trim()) }} className="flex min-w-0 max-w-full flex-auto items-center gap-2">
          <input type="search" value={search} onChange={e => setSearch(e.target.value)}
            aria-label={t('Tìm đơn đặt phòng', 'Search bookings')} placeholder={t('Khách sạn, tên, email, SĐT', 'Hotel, name, email, phone')}
            className="min-h-11 w-56 min-w-0 flex-auto rounded-xl border border-line bg-paper px-3 text-base sm:text-sm" />
          <button type="submit" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-herb px-4 text-sm font-semibold text-herb-ink"><MagnifyingGlass />{t('Tìm', 'Search')}</button>
        </form>
        <select aria-label={t('Trạng thái đơn', 'Booking status')} value={status} onChange={(e) => setStatus(e.target.value)} className="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold">
          <option value="all">{t('Mọi trạng thái', 'All statuses')}</option>
          {Object.entries(BOOKING_STATUS).map(([id, s]) => <option key={id} value={id}>{s[lang]}</option>)}
        </select>
        <button type="button" onClick={exportCsv} disabled={exporting || !list.count} className={BUTTON}><DownloadSimple size={14} />CSV</button>
      </>}>
      <ActionError error={error} />
      <ListState list={list} t={t} empty={t('Không có đặt phòng nào.', 'No bookings.')}>
        <ul className="grid gap-3">
          {list.rows.map((b) => {
            const s = BOOKING_STATUS[b.payment_status] ?? BOOKING_STATUS.pending
            const open = openId === b.id
            return (
              <li key={b.id} className={serviceRow}>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(180px,40%)]">
                  <button type="button" onClick={() => setOpenId(open ? null : b.id)} aria-expanded={open} className="flex min-w-0 items-start gap-2 text-left hover:text-herb">
                    <CaretDown size={19} className={`mt-1 shrink-0 text-herb transition-transform ${open ? 'rotate-180' : ''}`} />
                    <span className="min-w-0">
                      <span className="block text-base font-bold">{b.hotel_name}</span>
                      <span className="mt-1 block text-sm text-ink-muted">{b.room_name} · {b.guest_name} · {t(`${b.guests} khách`, `${b.guests} guests`)}</span>
                      <span className="mt-1 block text-sm tabular-nums text-ink-muted">{formatDate(b.check_in, false)} → {formatDate(b.check_out, false)} · {b.payment_code}</span>
                    </span>
                  </button>
                  <div className="flex min-w-0 flex-wrap content-start items-center gap-2 sm:justify-end">
                    <div className="w-full tabular-nums sm:text-right">
                      {b.transfer_total != null && <p className="text-xs text-ink-muted">{t('Giá phòng', 'Room total')} · {formatVnd(b.total_price)}</p>}
                      <p className="text-lg font-bold text-herb">
                        {b.transfer_total != null && <span className="text-sm">{t('Chuyển khoản', 'Transfer')} · </span>}
                        {formatVnd(b.transfer_total ?? b.total_price)}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.style}`}>{s[lang]}</span>
                    {b.payment_txn_ref === 'DEMO' && <span className="rounded-full bg-lantern/15 px-2 py-1 text-xs">Mocktest · SIMULATED</span>}
                    {b.payment_status === 'paid' && FULFILLMENT[b.fulfillment_status] && <span title={b.hotel_note ?? ''} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${FULFILLMENT[b.fulfillment_status].style}`}>{t('KS: ', 'Hotel: ')}{FULFILLMENT[b.fulfillment_status][lang]}</span>}
                  </div>
                  <div className={serviceActions + " sm:col-span-2 empty:hidden"}>
                    {b.payment_status === 'pending' && <>
                      <button type="button" disabled={busyId === b.id} className={BUTTON} onClick={() => markPaid(b)}><Check size={16} />{t('Ghi nhận đã thu tiền', 'Mark paid')}</button>
                      <button type="button" disabled={busyId === b.id} className={DANGER}
                        onClick={() => run(b.id, t('Huỷ đặt phòng đang chờ thanh toán này?', 'Cancel this pending booking?'), () => admin.cancelPendingBooking(b.id))}>{t('Huỷ', 'Cancel')}</button>
                    </>}
                    {b.payment_status === 'paid' && b.payment_txn_ref !== 'DEMO' && <button type="button" disabled={busyId === b.id} className={DANGER} onClick={() => markRefunded(b)}><ArrowCounterClockwise size={16} />{t('Ghi nhận đã hoàn tiền', 'Record refund')}</button>}
                  </div>
                </div>
                {open && <div className="mt-3"><BookingDetail booking={b} t={t} lang={lang} /></div>}
              </li>
            )
          })}
        </ul>
      </ListState>
      {dialog}
    </Panel>
  )
}

const PAYMENT_OUTCOME = {
  'refunded-partial': { vi:'Đã hoàn khoản chuyển thiếu',en:'Partial transfer refunded',style:'bg-herb/15 text-herb' },
  'paid-partial': { vi:'Đã cộng vào đơn',en:'Credited to booking',style:'bg-herb text-herb-ink' },
  'mock-booking': { vi:'Đơn thử — không khớp tiền thật',en:'Test order — real funds not matched',style:'bg-lantern/20 text-ink-muted' },
  paid: { vi: 'Đã khớp đơn', en: 'Paid a booking', style: 'bg-herb text-herb-ink' },
  underpaid: { vi: 'Chuyển thiếu', en: 'Underpaid', style: 'bg-chili/15 text-chili' },
  'no-booking': { vi: 'Không khớp đơn', en: 'No booking', style: 'bg-lantern/20 text-lantern' },
  'not-pending': { vi: 'Đơn đã xử lý / huỷ', en: 'Booking not pending', style: 'bg-lantern/20 text-lantern' },
  'wrong-account': { vi: 'Sai tài khoản', en: 'Other account', style: 'bg-paper-2 text-ink-faint' },
  'seats-gone': { vi: 'Hết ghế · Cần đối chiếu hoàn tiền', en: 'Seats rebooked · Review refund', style: 'bg-chili/15 text-chili' },
  'pay-operator': { vi: 'Tiền đến cho vé trả nhà xe', en: 'Transfer for pay-on-boarding ticket', style: 'bg-lantern/20 text-lantern' },
  outgoing: { vi: 'Tiền ra', en: 'Outgoing', style: 'bg-paper-2 text-ink-faint' },
  processing: { vi: 'Đang xử lý', en: 'Processing', style: 'bg-paper-2 text-ink-faint' },
}

/**
 * Transfers reported by the SePay webhook. "Cần xem" lists the ones that did
 * not simply pay a booking — short payments, notes with no booking code, money
 * for a booking already paid or cancelled. A transfer with no code can be
 * attached to its booking by hand; one for a closed booking needs a refund.
 */
function PaymentsTab({ t }) {
  const [show, setShow] = useState('attention')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const load = useCallback((pageIndex) => admin.listPayments({ show, search: query, pageIndex }), [show, query])
  const list = usePagedList(load)
  const { busyId, error, run } = useAction(list, t)
  const [dialog, ask] = useInputDialog(t)
  const lang = t('vi', 'en')

  async function match(p) {
    const code = await ask({
      title: t('Gán giao dịch vào đơn', 'Attach transfer to a booking'),
      body: t(`${formatVnd(p.amount)} · "${p.content}". Nhập mã thanh toán của đơn (FT…) — đơn sẽ được đánh dấu đã thanh toán nếu số tiền đủ.`, `${formatVnd(p.amount)} · "${p.content}". Enter the booking's payment code (FT…) — it is marked paid if the amount covers it.`),
      label: t('Mã thanh toán', 'Payment code'), placeholder: 'FT3B750E1FEC', confirmLabel: t('Gán & xác nhận', 'Attach & confirm'), minLength: 12,
    })
    if (code != null) run(p.id, null, () => admin.matchPayment(p.id, code))
  }

  return (
    <Panel title={t('Giao dịch chuyển khoản (SePay)', 'Bank transfers (SePay)')} count={list.count}
      actions={<button type="button" className={BUTTON} disabled={list.status === 'loading'} onClick={list.reload}><ArrowsClockwise size={16} />{t('Cập nhật', 'Refresh')}</button>}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-full border border-line bg-paper p-1">
          {['attention', 'all'].map(key => <button key={key} type="button" aria-pressed={show === key} onClick={() => setShow(key)}
            className="min-h-11 rounded-full px-4 text-sm font-semibold aria-pressed:bg-herb aria-pressed:text-herb-ink">
            {key === 'attention' ? t('Cần xem', 'Needs attention') : t('Tất cả', 'All')}
          </button>)}
        </div>
        <form className="flex min-w-0 flex-[1_1_320px] gap-2" onSubmit={e => { e.preventDefault(); setQuery(search.trim()) }}>
          <input type="search" maxLength={100} value={search} onChange={e => { setSearch(e.target.value); if (!e.target.value) setQuery('') }}
            aria-label={t('Tìm giao dịch', 'Search transfers')} placeholder={t('Mã thanh toán, tham chiếu, nội dung', 'Payment code, reference, note')}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 text-base sm:text-sm" />
          <button type="submit" className={financeButton}><MagnifyingGlass size={17} />{t('Tìm', 'Search')}</button>
        </form>
      </div>
      <ActionError error={error} />
      <ListState list={list} t={t} empty={query ? t('Không có giao dịch phù hợp.', 'No matching transfers.') : show === 'attention' ? t('Không có giao dịch nào cần xử lý.', 'Nothing needs attention.') : t('Chưa có giao dịch.', 'No transfers yet.')}>
        <Table head={[t('Giao dịch', 'Transfer'), t('Nội dung chuyển khoản', 'Transfer note'), t('Kết quả', 'Outcome'), '']}>
          {list.rows.map((p) => {
            const o = PAYMENT_OUTCOME[p.outcome] ?? PAYMENT_OUTCOME.processing
            return (
              <tr key={p.id} className="align-top">
                <td className="px-3 py-4">
                  <strong className="block text-lg tabular-nums text-herb">{formatVnd(p.amount)}</strong>
                  <p className="text-xs text-ink-muted">{formatDate(p.transaction_date ?? p.created_at)}</p>
                  <p className="text-xs text-ink-muted">{p.gateway} · #{p.id}</p>
                  {p.provider === 'sepay-mock' && <span className="text-xs font-semibold text-chili">{t('Mô phỏng', 'Simulated')}</span>}
                </td>
                <td className="px-3 py-4">
                  <p>{p.content || '—'}</p>
                  {p.reference_code && <p className="mt-1 text-xs text-ink-muted">{t('Tham chiếu', 'Reference')} · {p.reference_code}</p>}
                </td>
                <td className="px-3 py-4">
                  <span className={`inline-block rounded-xl px-2.5 py-1 text-xs font-semibold ${o.style}`}>{o[lang]}</span>
                  <div className="mt-2 text-sm font-semibold">{p.payment_code}</div>
                  <div className="text-xs text-ink-muted">
                    {p.bus_roundtrip_id ? t('Vé xe khứ hồi', 'Bus round trip') : p.bus_ticket_id ? t('Vé xe', 'Bus ticket') : p.reservation_id ? t('Vé tour', 'Tour ticket') : p.flight_demo_booking_id ? t('Máy bay mô phỏng', 'Simulated flight') : p.booking_id ? t('Đặt phòng', 'Hotel booking') : ''}
                    {' '}{(p.bus_roundtrip_id || p.bus_ticket_id || p.reservation_id || p.flight_demo_booking_id || p.booking_id)?.slice(0, 8)}
                    {p.trip_order_item_id && <p className="mt-1 font-semibold text-herb">{t('Dịch vụ trong đơn chung', 'Combined order item')} · {p.trip_order_item_id.slice(0, 8)}</p>}
                  </div>
                </td>
                <td className="px-2 py-2.5 text-right">{p.provider === 'sepay' && !p.bus_ticket_id && !p.bus_roundtrip_id && !p.reservation_id && !p.flight_demo_booking_id && !p.trip_order_item_id && (p.outcome === 'no-booking' || p.outcome === 'underpaid') && (
                  <button type="button" disabled={busyId === p.id} className={financeButton} onClick={() => match(p)}>{t('Gán vào đơn', 'Attach')}</button>
                )}</td>
              </tr>
            )
          })}
        </Table>
      </ListState>
      {dialog}
    </Panel>
  )
}

function CommunityTab({ t }) {
  const [view, setView] = useState('posts')
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {[['posts', t('Bài đăng', 'Posts')], ['comments', t('Bình luận', 'Comments')]].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setView(id)} className={`rounded-full px-3.5 py-1.5 font-utility text-2xs font-semibold ${view === id ? 'bg-ink text-paper' : 'border border-line text-ink-muted'}`}>{label}</button>
        ))}
      </div>
      {view === 'posts' ? <PostsList t={t} /> : <CommentsList t={t} />}
    </div>
  )
}

function PostsList({ t }) {
  const load = useCallback((pageIndex) => admin.listPosts({ pageIndex }), [])
  const list = usePagedList(load)
  const { busyId, error, run } = useAction(list, t)
  return (
    <Panel title={t('Bài đăng cộng đồng', 'Community posts')} count={list.count}>
      <ActionError error={error} />
      <ListState list={list} t={t} empty={t('Chưa có bài đăng.', 'No posts yet.')}>
        <ul className="divide-y divide-line">
          {list.rows.map((post) => (
            <li key={post.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="font-semibold">{post.place_name} <span className="font-normal text-ink-muted">· {post.author_name}</span></div>
                <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{post.body}</p>
                <div className="mt-1 font-utility text-micro text-ink-faint">{formatDate(post.created_at)} · {t(`${post.photo_paths?.length ?? 0} ảnh · ${post.comments} bình luận`, `${post.photo_paths?.length ?? 0} photos · ${post.comments} comments`)}</div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link to={`/community/${post.id}`} className={BUTTON}><ArrowSquareOut size={13} />{t('Xem', 'View')}</Link>
                <button type="button" disabled={busyId === post.id} className={DANGER}
                  onClick={() => run(post.id, t('Xoá bài đăng này cùng ảnh và bình luận của nó?', 'Delete this post with its photos and comments?'), () => admin.deletePost(post))}><Trash size={13} />{t('Xoá', 'Delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      </ListState>
    </Panel>
  )
}

function CommentsList({ t }) {
  const load = useCallback((pageIndex) => admin.listComments({ pageIndex }), [])
  const list = usePagedList(load)
  const { busyId, error, run } = useAction(list, t)
  return (
    <Panel title={t('Bình luận', 'Comments')} count={list.count}>
      <ActionError error={error} />
      <ListState list={list} t={t} empty={t('Chưa có bình luận.', 'No comments yet.')}>
        <ul className="divide-y divide-line">
          {list.rows.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="text-sm"><span className="font-semibold">{c.author_name}</span> <span className="text-ink-faint">· {formatDate(c.created_at)}</span></div>
                <p className="mt-0.5 line-clamp-3 text-sm text-ink-muted">{c.body}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link to={`/community/${c.post_id}`} className={BUTTON}><ArrowSquareOut size={13} />{t('Bài viết', 'Post')}</Link>
                <button type="button" disabled={busyId === c.id} className={DANGER}
                  onClick={() => run(c.id, t('Xoá bình luận này?', 'Delete this comment?'), () => admin.deleteComment(c.id))}><Trash size={13} />{t('Xoá', 'Delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      </ListState>
    </Panel>
  )
}

function VideosTab({ t }) {
  const load = useCallback((pageIndex) => admin.listVideoReviews({ pageIndex }), [])
  const list = usePagedList(load)
  const { busyId, error, run } = useAction(list, t)
  return (
    <Panel title={t('Video review do người dùng chia sẻ', 'Shared video reviews')} count={list.count}>
      <ActionError error={error} />
      <ListState list={list} t={t} empty={t('Chưa có video nào.', 'No videos yet.')}>
        <ul className="divide-y divide-line">
          {list.rows.map((v) => (
            <li key={v.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="font-semibold">{v.place_name} <span className="ml-1 rounded-full bg-paper-2 px-2 py-0.5 font-utility text-micro font-semibold uppercase text-ink-muted">{v.platform}</span></div>
                {v.address && <div className="text-2xs text-ink-muted">{v.address}</div>}
                {v.note && <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{v.note}</p>}
                <div className="mt-1 font-utility text-micro text-ink-faint">{formatDate(v.created_at)}</div>
              </div>
              <div className="flex shrink-0 gap-2">
                <a href={v.video_url} target="_blank" rel="noopener noreferrer" className={BUTTON}><ArrowSquareOut size={13} />{t('Mở video', 'Open')}</a>
                <button type="button" disabled={busyId === v.id} className={DANGER}
                  onClick={() => run(v.id, t('Xoá video review này?', 'Delete this video review?'), () => admin.deleteVideoReview(v.id))}><Trash size={13} />{t('Xoá', 'Delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      </ListState>
    </Panel>
  )
}

function MessagesTab({ t }) {
  const [show, setShow] = useState('open')
  const load = useCallback((pageIndex) => admin.listMessages({ show, pageIndex }), [show])
  const list = usePagedList(load)
  const { busyId, error, run } = useAction(list, t)
  return (
    <Panel title={t('Tin nhắn liên hệ', 'Contact messages')} count={list.count}
      actions={<select value={show} onChange={(e) => setShow(e.target.value)} className="rounded-full border border-line bg-surface px-3 py-1.5 font-utility text-2xs font-semibold">
        <option value="open">{t('Chưa xử lý', 'Open')}</option>
        <option value="all">{t('Tất cả', 'All')}</option>
      </select>}>
      <ActionError error={error} />
      <ListState list={list} t={t} empty={show === 'open' ? t('Không còn tin nhắn nào chưa xử lý.', 'No open messages.') : t('Chưa có tin nhắn.', 'No messages yet.')}>
        <ul className="divide-y divide-line">
          {list.rows.map((m) => (
            <li key={m.id} className={`py-3 ${m.handled_at ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-sm"><span className="font-semibold">{m.name}</span> <a href={`mailto:${m.email}`} className="text-chili hover:underline">{m.email}</a>
                  {m.source === 'assistant' && <span className="ml-2 rounded-full bg-herb/15 px-2 py-0.5 font-utility text-micro font-bold text-herb">{t('Từ trợ lý', 'From the assistant')}{m.page ? ` · ${m.page}` : ''}</span>}
                  {m.user_id && <span className="ml-1 font-utility text-micro text-ink-faint">{t('có tài khoản', 'signed in')}</span>}</div>
                <span className="font-utility text-micro text-ink-faint">{formatDate(m.created_at)}{m.handled_at && ` · ${t('đã xử lý', 'handled')}`}</span>
              </div>
              <p className="mt-1 whitespace-pre-line text-sm text-ink-muted">{m.message}</p>
              {m.transcript?.length > 0 && <details className="mt-2 rounded-lg bg-paper-2 px-3 py-2 text-xs">
                <summary className="cursor-pointer font-semibold">{t(`Cuộc trò chuyện với trợ lý (${m.transcript.length} tin)`, `Assistant conversation (${m.transcript.length} messages)`)}</summary>
                <ol className="mt-2 space-y-1.5">{m.transcript.map((x, i) => <li key={i} className={x.from === 'user' ? 'font-semibold text-ink' : 'text-ink-muted'}>{x.from === 'user' ? t('Khách: ', 'Guest: ') : t('Trợ lý: ', 'Assistant: ')}<span className="whitespace-pre-line">{x.text}</span>{x.intent ? <span className="ml-1 text-ink-faint">[{x.intent}]</span> : null}</li>)}</ol>
              </details>}
              <div className="mt-2 flex flex-wrap gap-2">
                <a href={`mailto:${m.email}?subject=${encodeURIComponent('FoodTrip — phản hồi liên hệ')}`} className={BUTTON}><EnvelopeSimple size={13} />{t('Trả lời qua email', 'Reply by email')}</a>
                <button type="button" disabled={busyId === m.id} className={BUTTON} onClick={() => run(m.id, null, () => admin.setMessageHandled(m.id, !m.handled_at))}>
                  {m.handled_at ? <><ArrowCounterClockwise size={13} />{t('Đánh dấu chưa xử lý', 'Mark open')}</> : <><Check size={13} />{t('Đánh dấu đã xử lý', 'Mark handled')}</>}
                </button>
                <button type="button" disabled={busyId === m.id} className={DANGER}
                  onClick={() => run(m.id, t('Xoá tin nhắn này?', 'Delete this message?'), () => admin.deleteMessage(m.id))}><Trash size={13} />{t('Xoá', 'Delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      </ListState>
    </Panel>
  )
}

function SubscribersTab({ t }) {
  const load = useCallback((pageIndex) => admin.listSubscribers({ pageIndex }), [])
  const list = usePagedList(load)
  const { busyId, error, run } = useAction(list, t)
  const [exporting, setExporting] = useState(false)

  async function exportCsv() {
    setExporting(true)
    try {
      const rows = await admin.allSubscriberEmails()
      const blob = new Blob([String.fromCharCode(0xfeff) + admin.toCsv(rows, ['email', 'created_at'])], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = Object.assign(document.createElement('a'), { href: url, download: `foodtrip-ban-tin-${new Date().toISOString().slice(0, 10)}.csv` })
      a.click()
      URL.revokeObjectURL(url)
    } finally { setExporting(false) }
  }

  return (
    <Panel title={t('Người đăng ký bản tin', 'Newsletter subscribers')} count={list.count}
      actions={<button type="button" onClick={exportCsv} disabled={exporting || !list.count} className={BUTTON}><DownloadSimple size={14} />{t('Xuất CSV', 'Export CSV')}</button>}>
      <ActionError error={error} />
      <ListState list={list} t={t} empty={t('Chưa có ai đăng ký.', 'No subscribers yet.')}>
        <Table head={['Email', t('Ngày đăng ký', 'Subscribed'), '']}>
          {list.rows.map((s) => (
            <tr key={s.id}>
              <td className="px-2 py-2.5">{s.email}</td>
              <td className="px-2 py-2.5 text-ink-muted">{formatDate(s.created_at)}</td>
              <td className="px-2 py-2.5 text-right"><button type="button" disabled={busyId === s.id} className={DANGER}
                onClick={() => run(s.id, t(`Xoá ${s.email} khỏi danh sách?`, `Remove ${s.email}?`), () => admin.deleteSubscriber(s.id))}><Trash size={13} />{t('Xoá', 'Remove')}</button></td>
            </tr>
          ))}
        </Table>
      </ListState>
    </Panel>
  )
}

function UsersTab({ t, currentUserId }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const load = useCallback((pageIndex) => admin.listUsers({ search: query, pageIndex }), [query])
  const list = usePagedList(load)
  const { busyId, error, run } = useAction(list, t)

  function toggleAdmin(u) {
    const confirmText = u.is_admin
      ? t(`Gỡ quyền quản trị của ${u.email}?`, `Remove admin rights from ${u.email}?`)
      : t(`Cấp quyền quản trị cho ${u.email}? Người này sẽ xem được mọi đơn đặt phòng, giao dịch và dữ liệu người dùng.`, `Make ${u.email} an admin? They will see every booking, transfer and user record.`)
    run(u.id, confirmText, () => admin.setAdmin(u.id, !u.is_admin))
  }

  return (
    <Panel title={t('Người dùng', 'Users')}
      actions={<form onSubmit={e => { e.preventDefault(); setQuery(search.trim()) }} className="flex max-w-full items-center gap-2">
        <input type="search" value={search} onChange={e => setSearch(e.target.value)}
          aria-label={t('Tìm theo email', 'Search by email')} placeholder={t('Tìm theo email', 'Search by email')}
          className="min-h-11 w-52 min-w-0 rounded-xl border border-line bg-paper px-3 text-base" />
        <button type="submit" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-herb px-4 text-sm font-semibold text-herb-ink">
          <MagnifyingGlass size={17} />{t('Tìm', 'Search')}
        </button>
      </form>}>
      <ActionError error={error} />
      <ListState list={list} t={t} empty={t('Không tìm thấy người dùng.', 'No users found.')}>
        <Table head={['Email', t('Ngày tạo', 'Joined'), t('Đăng nhập gần nhất', 'Last sign-in'), t('Đặt phòng', 'Bookings'), t('Bài đăng', 'Posts'), '']}>
          {list.rows.map((u) => (
            <tr key={u.id}>
              <td className="px-2 py-2.5 font-semibold">{u.email}{u.is_admin && <span className="ml-2 rounded-full bg-ink px-2 py-0.5 font-utility text-xs font-semibold text-paper">Admin</span>}{u.id === currentUserId && <span className="ml-1 text-2xs text-ink-faint">({t('bạn', 'you')})</span>}</td>
              <td className="px-2 py-2.5 text-ink-muted">{formatDate(u.created_at)}</td>
              <td className="px-2 py-2.5 text-ink-muted">{formatDate(u.last_sign_in_at)}</td>
              <td className="px-2 py-2.5 font-utility">{u.bookings}</td>
              <td className="px-2 py-2.5 font-utility">{u.posts}</td>
              <td className="px-2 py-2.5 text-right">{u.id !== currentUserId && (
                <button type="button" disabled={busyId === u.id} onClick={() => toggleAdmin(u)} className={u.is_admin ? DANGER : BUTTON}>
                  <ShieldCheck size={13} />{u.is_admin ? t('Gỡ quyền admin', 'Remove admin') : t('Cấp quyền admin', 'Make admin')}
                </button>
              )}</td>
            </tr>
          ))}
        </Table>
      </ListState>
    </Panel>
  )
}

const AUDIT_ACTION = {
  'booking.paid': ['Xác nhận đã thu tiền', 'Confirmed payment'],
  'booking.cancelled': ['Huỷ đơn đặt phòng', 'Cancelled booking'],
  'booking.refunded': ['Đánh dấu đã hoàn tiền', 'Marked refunded'],
  'payment.matched': ['Gán giao dịch vào đơn', 'Matched transfer'],
  'admin.granted': ['Cấp quyền admin', 'Granted admin'],
  'admin.revoked': ['Gỡ quyền admin', 'Removed admin'],
  delete: ['Xoá', 'Deleted'],
  'hotel.confirmed': ['Khách sạn xác nhận đơn', 'Hotel confirmed'],
  'hotel.rejected': ['Khách sạn từ chối đơn', 'Hotel rejected'],
  'hotel.checked_in': ['Khách nhận phòng', 'Guest checked in'],
  'hotel.completed': ['Khách trả phòng', 'Guest checked out'],
  'hotel.no_show': ['Khách không đến', 'No-show'],
  'partner.approved': ['Duyệt đối tác', 'Approved partner'],
  'partner.rejected': ['Từ chối đối tác', 'Rejected partner'],
  'property.created': ['Thêm khách sạn đối tác', 'Added partner hotel'],
  'property.manager.owner': ['Thêm chủ khách sạn', 'Added hotel owner'],
  'property.manager.staff': ['Thêm nhân viên khách sạn', 'Added hotel staff'],
  'property.manager.none': ['Gỡ người quản lý khách sạn', 'Removed hotel manager'],
}
const AUDIT_TABLE = {
  bookings: ['đơn đặt phòng', 'booking'], payment_transactions: ['giao dịch', 'transfer'], admin_users: ['quản trị viên', 'admin'],
  community_posts: ['bài cộng đồng', 'community post'], community_comments: ['bình luận', 'comment'], video_reviews: ['video review', 'video review'],
  contact_messages: ['tin nhắn liên hệ', 'contact message'], newsletter_subscribers: ['người nhận bản tin', 'subscriber'],
  properties: ['khách sạn đối tác', 'partner hotel'], partner_applications: ['đơn đăng ký đối tác', 'partner application'],
}

/** What an admin's action was about, from the details the database logged. */
function auditSummary(entry, t) {
  const d = entry.details ?? {}
  if (d.note) return t(`Ghi chú: ${d.note}`, `Note: ${d.note}`)
  if (d.payment_code) return `${d.payment_code} · ${formatVnd(d.amount)}`
  if (d.email) return d.email
  return d.place_name || d.body || d.name || d.title || d.hotel_name || ''
}

/**
 * Everything an admin has done that changes money, power or other people's
 * content. Written by the database in the same transaction as the action, so
 * an action cannot happen without its entry.
 */
function AuditTab({ t }) {
  const load = useCallback((pageIndex) => admin.listAudit({ pageIndex }), [])
  const list = usePagedList(load)
  return (
    <Panel title={t('Nhật ký thao tác quản trị', 'Admin activity')} count={list.count}>
      <ListState list={list} t={t} empty={t('Chưa có thao tác nào.', 'Nothing yet.')}>
        <ul className="divide-y divide-line">
          {list.rows.map((entry) => {
            const action = AUDIT_ACTION[entry.action]
            const table = AUDIT_TABLE[entry.target_table]
            return (
              <li key={entry.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <div className="text-sm"><span className="font-semibold">{action ? t(...action) : entry.action}</span>{table && <span className="text-ink-muted"> · {t(...table)}</span>}</div>
                  <p className="line-clamp-2 text-2xs text-ink-muted">{auditSummary(entry, t)}</p>
                  {entry.target_id && <div className="font-utility text-micro text-ink-faint">{entry.target_id}</div>}
                </div>
                <div className="shrink-0 text-left sm:text-right">
                  <div className="text-2xs">{entry.actor_email ?? '—'}</div>
                  <div className="font-utility text-micro text-ink-faint">{formatDate(entry.created_at)}</div>
                </div>
              </li>
            )
          })}
        </ul>
      </ListState>
    </Panel>
  )
}

/**
 * Hotel partners: applications to review, and the properties with the people
 * who run them. Approving an application needs the hotel's id on FoodTrip —
 * what follows /booking/ in its booking page address — so its bookings reach
 * the right partner.
 */
/**
 * Approve from the application itself when it carries a FoodTrip hotel link
 * (the hotel page's "Own this hotel?" button fills it in): one click, with the
 * hotel's id on the button. A hotel that already has managers is never
 * approved in one click — the server would add the applicant as a second
 * owner — so that case goes through the dialog after a warning.
 */
function QuickApprove({ a, t, busy, properties, onApprove, onEdit }) {
  const hotelId = admin.hotelIdFromLink(a.hotel_link)
  const taken = hotelId ? properties.find((p) => p.hotel_place_id === hotelId && p.managers.length) : null
  // A homestay no search finds: it pinned itself, and approving makes it a
  // new FoodTrip id. Check the pin first — it is what travellers will see.
  if (!hotelId && a.lat != null) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-herb px-3 py-1.5 font-utility text-2xs font-semibold text-herb-ink disabled:opacity-50" onClick={() => onApprove(null)}>
          <Check size={13} />{t('Duyệt · cấp mã FoodTrip mới', 'Approve · new FoodTrip id')}
        </button>
        <a href={`https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`} target="_blank" rel="noopener noreferrer" className="font-utility text-2xs font-semibold text-chili hover:underline">{t('Xem vị trí đã ghim', 'View the pin')} ↗</a>
      </div>
    )
  }
  if (!hotelId) return <button type="button" disabled={busy} className={BUTTON} onClick={onEdit}><Check size={13} />{t('Duyệt', 'Approve')}</button>
  if (taken) {
    return (
      <div className="flex flex-col items-start gap-1.5">
        <p className="max-w-[280px] text-2xs text-chili">{t(`Khách sạn ${hotelId} đã có người quản lý (${taken.managers.map((m) => m.email).join(', ')}). Xác minh kỹ trước khi thêm chủ mới.`, `${hotelId} already has managers (${taken.managers.map((m) => m.email).join(', ')}). Verify before adding another owner.`)}</p>
        <button type="button" disabled={busy} className={BUTTON} onClick={onEdit}><Check size={13} />{t('Vẫn duyệt…', 'Approve anyway…')}</button>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-herb px-3 py-1.5 font-utility text-2xs font-semibold text-herb-ink disabled:opacity-50" onClick={() => onApprove(hotelId)}>
        <Check size={13} />{t(`Duyệt · ${hotelId}`, `Approve · ${hotelId}`)}
      </button>
      <a href={`/booking/${encodeURIComponent(hotelId)}?${new URLSearchParams({ name: a.hotel_name ?? '', address: a.address ?? '' })}`} target="_blank" rel="noopener noreferrer" className="font-utility text-2xs font-semibold text-chili hover:underline">{t('Mở trang khách sạn', 'Open hotel page')} ↗</a>
      <button type="button" disabled={busy} className="font-utility text-2xs text-ink-faint hover:text-chili" onClick={onEdit}>{t('Sửa mã', 'Change id')}</button>
    </div>
  )
}

function PartnersTab({ t }) {
  const [show, setShow] = useState('pending')
  const loadApplications = useCallback(() => admin.listApplications(show), [show])
  const applications = usePagedList(loadApplications)
  const loadProperties = useCallback(() => admin.listProperties(), [])
  const properties = usePagedList(loadProperties)
  const appAction = useAction(applications, t)
  const propAction = useAction(properties, t)
  const [dialog, ask] = useInputDialog(t)

  async function approve(a) {
    const hotelId = await ask({
      title: t(`Duyệt "${a.hotel_name}"`, `Approve "${a.hotel_name}"`),
      body: t('Nhập mã khách sạn trên FoodTrip — phần sau /booking/ trong địa chỉ trang đặt phòng của khách sạn đó. Đơn đặt phòng theo mã này sẽ hiện cho đối tác.', "Enter the hotel's FoodTrip id — what follows /booking/ in its booking page address. Bookings with this id go to the partner."),
      label: t('Mã khách sạn', 'Hotel id'), placeholder: 'hb-123456', initial: admin.hotelIdFromLink(a.hotel_link), confirmLabel: t('Duyệt', 'Approve'), minLength: 2,
    })
    if (hotelId != null) {
      const ok = await appAction.run(a.id, null, () => admin.reviewApplication(a.id, true, hotelId))
      if (ok) properties.reload()
    }
  }
  async function reject(a) {
    const note = await ask({
      title: t(`Từ chối "${a.hotel_name}"`, `Reject "${a.hotel_name}"`),
      body: t('Người đăng ký sẽ thấy lý do này.', 'The applicant will see this reason.'),
      label: t('Lý do', 'Reason'), confirmLabel: t('Từ chối', 'Reject'), minLength: 3, danger: true,
    })
    if (note != null) appAction.run(a.id, null, () => admin.reviewApplication(a.id, false, null, note))
  }
  async function addProperty() {
    const hotelId = await ask({ title: t('Thêm khách sạn đối tác', 'Add a partner hotel'), body: t('Mã khách sạn trên FoodTrip — phần sau /booking/ trong địa chỉ trang đặt phòng.', "The hotel's FoodTrip id — what follows /booking/ in its booking page address."), label: t('Mã khách sạn', 'Hotel id'), placeholder: 'hb-123456', confirmLabel: t('Tiếp', 'Next'), minLength: 2 })
    if (hotelId == null) return
    const name = await ask({ title: t('Tên khách sạn', 'Hotel name'), label: t('Tên', 'Name'), confirmLabel: t('Thêm', 'Add'), minLength: 2 })
    if (name != null) propAction.run('new', null, () => admin.createProperty(hotelId, name))
  }
  async function suspend(p) {
    const note = await ask({ title: t(`Khoá ${p.name}`, `Suspend ${p.name}`), body: t('Cơ sở ngừng nhận đơn mới ngay; các đơn đã có vẫn phải được phục vụ. Đối tác sẽ thấy lý do này.', 'The property stops taking new bookings now; existing bookings must still be honoured. The partner will see this reason.'), label: t('Lý do', 'Reason'), confirmLabel: t('Khoá cơ sở', 'Suspend'), minLength: 3, danger: true })
    if (note != null) propAction.run(p.id, null, () => admin.setPropertyActive(p.id, false, note))
  }
  async function addManager(p) {
    const email = await ask({ title: t(`Thêm người quản lý cho ${p.name}`, `Add a manager to ${p.name}`), body: t('Người này phải đã có tài khoản FoodTrip. Họ sẽ thấy mọi đơn của khách sạn này, gồm tên và số điện thoại khách.', "They need a FoodTrip account. They will see every booking for this hotel, including guests' names and phones."), label: 'Email', placeholder: 'chu.khachsan@gmail.com', confirmLabel: t('Thêm làm chủ', 'Add as owner'), minLength: 5 })
    if (email != null) propAction.run(p.id, null, () => admin.setPropertyManager(p.id, email, 'owner'))
  }

  return (
    <div className="space-y-4">
      <Panel title={t('Đơn đăng ký làm đối tác', 'Partner applications')} count={applications.count}
        actions={<select value={show} onChange={(e) => setShow(e.target.value)} className="rounded-full border border-line bg-surface px-3 py-1.5 font-utility text-2xs font-semibold">
          <option value="pending">{t('Chờ duyệt', 'Pending')}</option>
          <option value="all">{t('Tất cả', 'All')}</option>
        </select>}>
        <ActionError error={appAction.error} />
        <ListState list={applications} t={t} empty={show === 'pending' ? t('Không có đơn nào chờ duyệt.', 'No applications waiting.') : t('Chưa có đơn đăng ký.', 'No applications yet.')}>
          <ul className="grid gap-3">
            {applications.rows.map((a) => (
              <li key={a.id} className={serviceRow}>
                <div className="min-w-0 text-sm">
                  <div className={serviceTitle}>{a.hotel_name} <span className="font-normal text-ink-muted">· {a.email}</span></div>
                  <div className="text-sm text-ink-muted">{a.address} · {a.phone}</div>
                  {(a.contact_name || a.room_count) && (
                    <div className="text-sm text-ink-muted">
                      {[a.contact_name && `${a.contact_name} (${a.contact_role === 'manager' ? t('quản lý', 'manager') : t('chủ', 'owner')})`,
                        a.room_count && t(`${a.room_count} phòng`, `${a.room_count} rooms`),
                        a.star_rating ? `${a.star_rating}★` : null,
                        a.business_license && `GPKD ${a.business_license}`,
                        a.tax_code && `MST ${a.tax_code}`].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  {a.terms_accepted_at && <div className="text-2xs text-herb">{t(`Đã đồng ý điều khoản v${a.terms_version} · ${formatDate(a.terms_accepted_at)}`, `Accepted terms v${a.terms_version} · ${formatDate(a.terms_accepted_at)}`)}</div>}
                  {a.lat != null && (
                    <div className="mt-0.5 text-2xs text-herb">
                      {t('Tự khai báo', 'Self-listed')}{a.property_type ? ` · ${PROPERTY_TYPES[a.property_type]?.[t('vi', 'en')] ?? a.property_type}` : ''}{a.city ? ` · ${a.city}` : ''}
                      {a.description && <span className="block text-ink-muted">{a.description}</span>}
                    </div>
                  )}
                  {a.hotel_link && <a href={a.hotel_link} target="_blank" rel="noopener noreferrer" className="break-all text-2xs text-chili hover:underline">{a.hotel_link}</a>}
                  {a.message && <p className="mt-1 text-sm text-ink-muted">"{a.message}"</p>}
                  <div className="mt-1 mt-1 text-sm text-ink-muted">{formatDate(a.created_at)}{a.status !== 'pending' && ` · ${a.status === 'approved' ? t('đã duyệt', 'approved') : t('đã từ chối', 'rejected')}${a.review_note ? ` — ${a.review_note}` : ''}`}</div>
                </div>
                {a.status === 'pending' && (
                  <div className={serviceActions}>
                    <QuickApprove a={a} t={t} busy={appAction.busyId === a.id} properties={properties.rows} onApprove={async (hotelId) => {
                      const ok = await appAction.run(a.id, null, () => admin.reviewApplication(a.id, true, hotelId))
                      if (ok) properties.reload()
                    }} onEdit={() => approve(a)} />
                    <button type="button" disabled={appAction.busyId === a.id} className={DANGER} onClick={() => reject(a)}>{t('Từ chối', 'Reject')}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </ListState>
      </Panel>

      <Panel title={t('Khách sạn đối tác', 'Partner hotels')} count={properties.count}
        actions={<button type="button" onClick={addProperty} className={BUTTON}>+ {t('Thêm khách sạn', 'Add hotel')}</button>}>
        <ActionError error={propAction.error} />
        <ListState list={properties} t={t} empty={t('Chưa có khách sạn đối tác nào.', 'No partner hotels yet.')}>
          <ServiceList items={properties.rows} t={t} placeholder={t('Tìm khách sạn, mã hoặc email', 'Find hotel, ID or email')}
            fields={p => [p.name, p.hotel_place_id, ...p.managers.map(m => m.email)]}
            statuses={[
              { id: 'live', label: t('Đang bán', 'Live'), matches: p => p.active && p.inventory_enabled },
              { id: 'setup', label: t('Đang hoàn thiện', 'Setting up'), matches: p => p.active && !p.inventory_enabled },
              { id: 'locked', label: t('Bị khoá', 'Suspended'), matches: p => !p.active },
            ]}>
            {p => (
              <li key={p.id} className={serviceRow}>
                <div className="min-w-0 text-sm">
                  <div className={serviceTitle}>{p.name}{p.awaiting > 0 && <span className="ml-2 rounded-full bg-lantern/20 px-2 py-0.5 text-xs font-semibold text-lantern">{t(`${p.awaiting} chờ xác nhận`, `${p.awaiting} to confirm`)}</span>}</div>
                  <div className="mt-1 text-sm text-ink-muted">{p.hotel_place_id} · {t(`${p.bookings} đơn`, `${p.bookings} bookings`)}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-xs font-semibold">
                    {!p.active ? <span className="rounded-full bg-chili/15 px-2 py-0.5 text-chili">{t('Bị khoá', 'Suspended')}</span>
                      : p.inventory_enabled ? <span className="rounded-full bg-herb/15 px-2 py-0.5 text-herb">{t('Đang bán', 'Live')}</span>
                      : <span className="rounded-full bg-lantern/20 px-2 py-0.5 text-lantern">{t('Đang hoàn thiện', 'Setting up')} {p.readiness ? `${Object.values(p.readiness).filter(Boolean).length}/6` : ''}</span>}
                    {p.self_listed && <span className="rounded-full bg-paper-2 px-2 py-0.5 text-ink-muted">{t('Tự khai báo', 'Self-listed')}</span>}
                    {!p.has_payout && <span className="rounded-full bg-paper-2 px-2 py-0.5 text-ink-muted">{t('Chưa có TK nhận tiền', 'No payout account')}</span>}
                  </div>
                  {!p.active && p.suspension_note && <div className="text-2xs text-chili">{t('Lý do khoá', 'Reason')}: {p.suspension_note}</div>}
                  <div className="mt-3 grid gap-2 md:grid-cols-2">
                    {p.managers.length === 0 && <span className="text-2xs text-chili">{t('Chưa có người quản lý', 'No manager yet')}</span>}
                    {p.managers.map((m) => (
                      <span key={m.user_id} className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-line bg-surface py-1.5 pl-3 pr-1">
                        <span className="min-w-0 font-semibold [overflow-wrap:anywhere]"><span className="block">{m.email}</span><span className="mt-1 block w-fit rounded-full bg-herb/10 px-2 py-1 text-xs font-semibold text-herb">{m.role === 'owner' ? t('chủ', 'owner') : t('nhân viên', 'staff')}</span></span>
                        <button type="button" aria-label={t(`Gỡ ${m.email}`, `Remove ${m.email}`)} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-chili/10 hover:text-chili" disabled={propAction.busyId === p.id}
                          onClick={() => propAction.run(p.id, t(`Gỡ ${m.email} khỏi ${p.name}?`, `Remove ${m.email} from ${p.name}?`), () => admin.setPropertyManager(p.id, m.email, 'none'))}><X size={18} /></button>
                      </span>
                    ))}
                  </div>
                </div>
                <div className={serviceActions}>
                  <button type="button" disabled={propAction.busyId === p.id} className={BUTTON} onClick={() => addManager(p)}>+ {t('Người quản lý', 'Manager')}</button>
                  {p.active
                    ? <button type="button" disabled={propAction.busyId === p.id} className={DANGER} onClick={() => suspend(p)}>{t('Khoá', 'Suspend')}</button>
                    : <button type="button" disabled={propAction.busyId === p.id} className={BUTTON} onClick={() => propAction.run(p.id, t(`Mở lại ${p.name}?`, `Restore ${p.name}?`), () => admin.setPropertyActive(p.id, true))}>{t('Mở lại', 'Restore')}</button>}
                </div>
              </li>
            )}
          </ServiceList>
        </ListState>
      </Panel>
      {dialog}
    </div>
  )
}

/** The partner side of the overview: who is live, what is waiting, what is owed. */
function PartnerOverview({ t, onOpen }) {
  const [d, setD] = useState(null)
  useEffect(() => { admin.getPartnerOverview().then(setD).catch(() => setD(false)) }, [])
  if (d === null) return <Spinner label={t('Đang tải số liệu đối tác…', 'Loading partner figures…')} />
  if (!d || Array.isArray(d)) return <p role="status" className="text-sm text-ink-muted">{t('Chưa tải được số liệu đối tác.', 'Partner figures unavailable.')}</p>
  const cards = [
    { label: t('Cơ sở đang bán', 'Properties live'), value: d.properties_live, note: t(`${d.properties_setup ?? '—'} đang hoàn thiện · ${d.properties_suspended ?? '—'} bị khoá`, `${d.properties_setup ?? '—'} setting up · ${d.properties_suspended ?? '—'} suspended`), tab: 'partners' },
    { label: t('Đơn đã trả chờ khách sạn xác nhận', 'Paid, awaiting hotel'), value: d.stays_to_confirm, tab: 'bookings', alert: d.stays_to_confirm > 0 },
    { label: t('Phải trả đối tác (chưa đối soát)', 'Owed to partners (unsettled)'), value: d.payout_due == null ? '—' : formatVnd(d.payout_due), tab: 'settlements', alert: d.payout_due > 0 },
    { label: t('Hoa hồng tour chưa thu', 'Tour commission due'), value: d.commission_due == null ? '—' : formatVnd(d.commission_due), note: t(`${d.settlements_pending ?? '—'} kỳ đối soát đang chờ`, `${d.settlements_pending ?? '—'} settlements pending`), tab: 'settlements' },
    { label: t('Đơn vị tour', 'Tour operators'), value: d.operators, note: t(`${d.operators_pending ?? '—'} chờ duyệt`, `${d.operators_pending ?? '—'} pending`), tab: 'tour-partners', alert: d.operators_pending > 0 },
    { label: t('Tour đang mở bán', 'Tours published'), value: d.tours_published, note: t(`${d.tour_requests ?? '—'} yêu cầu giữ chỗ chờ xác nhận`, `${d.tour_requests ?? '—'} seat requests waiting`), tab: 'tour-partners' },
  ]
  return (
    <div>
      <h2 className="mb-3 font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{t('Đối tác', 'Partners')}</h2>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {cards.map((card) => (
          <button key={card.label} type="button" onClick={() => onOpen(card.tab)}
            className={`flex min-w-0 flex-col rounded-2xl border bg-surface p-3 text-left transition-colors hover:border-chili sm:p-4 ${card.tab === 'settlements' ? 'col-span-2 sm:col-span-1' : ''} ${card.alert ? 'border-chili/50' : 'border-line'}`}>
            <div className="text-sm font-semibold text-ink-muted">{card.label}</div>
            <div className={`mt-1.5 max-w-full text-lg font-bold tabular-nums sm:text-xl xl:text-2xl ${card.alert ? 'text-chili' : ''}`}>{typeof card.value === 'number' ? card.value.toLocaleString('vi-VN') : card.value ?? '—'}</div>
            {card.note && <div className="mt-1 text-xs text-ink-muted">{card.note}</div>}
          </button>
        ))}
      </div>
    </div>
  )
}

const todayVn = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10)

/**
 * Settlements: what FoodTrip owes each property for finished stays (less
 * commission) and what each tour operator owes in commission — settled to
 * today in one click, then marked paid with the bank reference.
 */
function SettlementsTab({ t }) {
  const [candidates, setCandidates] = useState(null)
  const loadCandidates = useCallback(() => { admin.getSettlementCandidates().then(setCandidates).catch(() => setCandidates(false)) }, [])
  useEffect(loadCandidates, [loadCandidates])
  const loadSettlements = useCallback(() => admin.listSettlements(), [])
  const settlements = usePagedList(loadSettlements)
  const action = useAction(settlements, t)
  const [dialog, ask] = useInputDialog(t)

  async function settle(kind, id, name) {
    const ok = await action.run(id, t(`Lập đối soát cho ${name} đến hôm nay?`, `Settle ${name} up to today?`), () => admin.createSettlement(kind, id, todayVn()))
    if (ok) loadCandidates()
  }
  async function markPaid(s) {
    const reference = await ask({
      title: Number(s.net) >= 0 ? t('Xác nhận đã chuyển cho đối tác', 'Record payment to partner') : t('Xác nhận đã thu từ đối tác', 'Record receipt from partner'),
      body: `${s.property?.name ?? s.operator?.name ?? ''} · ${formatVnd(Math.abs(Number(s.net)))}. ${t('Chỉ nhập mã giao dịch sau khi đã kiểm tra tiền chuyển thành công.', 'Enter the transfer reference only after verifying the payment.')}`,
      label: t('Mã giao dịch', 'Reference'), placeholder: 'VCB FT2610…', confirmLabel: t('Xác nhận', 'Confirm'), minLength: 3,
    })
    if (reference != null) action.run(s.id, null, () => admin.markSettlementPaid(s.id, reference))
  }
  const exportCsv = () => admin.downloadCsv(`doi-soat-${todayVn()}.csv`,
    settlements.rows.map((s) => ({ ...s, partner: s.property?.name ?? s.operator?.name ?? '' })),
    ['kind', 'partner', 'period_end', 'item_count', 'gross', 'commission_pct', 'commission', 'net', 'status', 'reference', 'paid_at', 'created_at'])

  return (
    <div className="space-y-4">
      <nav aria-label={t('Quản lý dòng tiền', 'Settlement navigation')} className="flex flex-wrap gap-2">
        {[
          ['refunds', t('Hoàn tiền', 'Refunds')],
          ['stay', t('Khách sạn', 'Hotels')],
          ['tour', t('Tour', 'Tours')],
          ['history', t('Các kỳ đối soát', 'Settlement history')],
        ].map(([id, label]) => <a key={id} href={`#finance-${id}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-semibold text-herb hover:border-herb">{label}</a>)}
        <Link to="/admin?tab=bus#bus-finance" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-herb"><Bus />{t('Vé xe', 'Bus tickets')}</Link>
      </nav>
      <div id="finance-refunds" className="scroll-mt-20"><RefundsPanel t={t} /></div>
      <ActionError error={action.error} />
      {candidates === false && <div role="alert" className="rounded-xl bg-surface p-4 text-chili">
        {t('Không tải được danh sách chờ đối soát.', 'Could not load pending settlements.')}
        <button type="button" className={BUTTON} onClick={loadCandidates}>{t('Thử lại', 'Retry')}</button>
      </div>}
      {candidates === null && <Spinner label={t('Đang tải đối soát…', 'Loading settlements…')} />}
      {candidates && ['stay', 'tour'].map(kind => {
        const stay = kind === 'stay'
        const rows = (stay ? candidates.stays : candidates.tours) ?? []
        return <div id={`finance-${kind}`} key={kind} className="scroll-mt-20">
          <Panel title={stay ? t('Chờ đối soát · Khách sạn', 'Pending · Hotels') : t('Chờ đối soát · Tour', 'Pending · Tours')} count={rows.length}>
            {!rows.length && <p className="text-sm text-ink-muted">{t('Không có đơn chờ đối soát.', 'No bookings awaiting settlement.')}</p>}
            <ul className="grid gap-3">
              {rows.map(c => {
                const id = stay ? c.property_id : c.operator_id
                const net = c.net ?? -c.commission
                return <li key={id} className={financeRow}>
                  <h3 className="text-base font-bold">{c.name} <span className="text-sm font-normal text-ink-muted">· {c.count} {t('đơn', 'bookings')}</span></h3>
                  <MoneyFields items={[
                    [t('Giá trị đơn', 'Gross'), formatVnd(c.gross)],
                    [t('Thu qua FoodTrip', 'Collected online'), formatVnd(c.paid ?? (stay ? c.gross : 0))],
                    [`${t('Hoa hồng', 'Commission')} (${Number(c.pct)}%)`, formatVnd(c.commission)],
                  ]} />
                  {Number(net) > 0 && <BankLine account={c.bank?.account_number && [c.bank.bank_name, c.bank.account_number, c.bank.account_holder].join(' · ')}
                    missing={t('Đối tác chưa khai báo tài khoản nhận tiền.', 'The partner has no payout account.')} />}
                  <div className={financeFooter}>
                    <Balance net={net} money={formatVnd} t={t} />
                    <button type="button" disabled={action.busyId === id} onClick={() => settle(kind, id, c.name)} className={financeButton}>{t('Lập đối soát', 'Settle')}</button>
                  </div>
                </li>
              })}
            </ul>
          </Panel>
        </div>
      })}
      <div id="finance-history" className="scroll-mt-20">
        <Panel title={t('Các kỳ đối soát', 'Settlements')} count={settlements.count}
          actions={settlements.rows.length > 0 && <button type="button" onClick={exportCsv} className={BUTTON}><DownloadSimple size={16} />{t('Xuất danh sách CSV', 'Export list as CSV')}</button>}>
          <ListState list={settlements} paginated={false} t={t} empty={t('Chưa có kỳ đối soát nào.', 'No settlements yet.')}>
            <p className="mb-3 text-xs text-ink-muted">{t('Tìm trong tối đa 200 kỳ gần nhất. CSV gồm toàn bộ kỳ đã tải.', 'Search the latest 200 periods. CSV includes all loaded periods.')}</p>
            <ServiceList items={settlements.rows} t={t} placeholder={t('Tìm đối tác, mã giao dịch', 'Find partner or reference')}
              fields={s => [s.property?.name, s.operator?.name, s.reference]}
              statuses={[
                { id: 'pending', label: t('Chờ thanh toán', 'Pending'), matches: s => s.status === 'pending' },
                { id: 'paid', label: t('Hoàn tất', 'Completed'), matches: s => s.status === 'paid' },
              ]}>
              {s => <li key={s.id} className={financeRow}>
                <h3 className="text-base font-bold">{s.property?.name ?? s.operator?.name}</h3>
                <p className="text-ink-muted">{s.kind === 'stay' ? t('Khách sạn', 'Hotel') : 'Tour'} · {t('Đến', 'Until')} {formatDate(s.period_end, false)}</p>
                <MoneyFields items={[
                  [t('Số đơn', 'Bookings'), s.item_count],
                  [t('Giá trị đơn', 'Gross'), formatVnd(s.gross)],
                  [`${t('Hoa hồng', 'Commission')} (${Number(s.commission_pct)}%)`, formatVnd(s.commission)],
                ]} />
                {s.reference && <p className="mt-3 text-ink-muted">{s.reference} · {formatDate(s.paid_at)}</p>}
                <div className={financeFooter}>
                  <Balance net={s.net} money={formatVnd} t={t} />
                  {s.status === 'pending'
                    ? <button type="button" disabled={action.busyId === s.id} onClick={() => markPaid(s)} className={financeButton}><Check size={16} />{Number(s.net) >= 0 ? t('Xác nhận đã chuyển', 'Record payment') : t('Xác nhận đã thu', 'Record receipt')}</button>
                    : <span className="rounded-full bg-herb/10 px-3 py-1 font-semibold text-herb">{t('Hoàn tất', 'Done')}</span>}
                </div>
              </li>}
            </ServiceList>
          </ListState>
        </Panel>
      </div>
      {dialog}
    </div>
  )
}

/** Every tour on FoodTrip: who runs it, how it is doing; a published one can be hidden with a reason. */
/**
 * Approved tour operators and their teams, as for partner hotels: add or
 * remove people (an operator always keeps an owner), suspend or restore.
 */
function AdminTourOperators({ t }) {
  const load = useCallback(() => admin.listTourOperators(), [])
  const operators = usePagedList(load)
  const action = useAction(operators, t)
  const [dialog, ask] = useInputDialog(t)
  const roleName = (role) => ({ owner: t('chủ', 'owner'), manager: t('quản lý', 'manager'), guide: t('hướng dẫn viên', 'guide') })[role] ?? role

  async function addMember(o) {
    const answer = await ask({
      title: t(`Thêm người vào ${o.name}`, `Add someone to ${o.name}`),
      body: t('Người này phải đã có tài khoản FoodTrip. Nếu họ đã ở trong đơn vị, vai trò sẽ được đổi. Chủ và quản lý thấy tên, số điện thoại khách; hướng dẫn viên chỉ thấy đoàn được phân công.', "They need a FoodTrip account. If they are already in the operator, their role changes. Owners and managers see guests' names and phones; guides only see the groups they lead."),
      label: 'Email', placeholder: 'chu.tour@gmail.com', minLength: 5, confirmLabel: t('Thêm', 'Add'),
      choiceLabel: t('Vai trò', 'Role'),
      choices: [{ value: 'owner', label: roleName('owner') }, { value: 'manager', label: roleName('manager') }, { value: 'guide', label: roleName('guide') }],
    })
    if (answer) action.run(o.id, null, () => admin.setTourMember(o.id, answer.text, answer.choice))
  }
  async function suspend(o) {
    const note = await ask({
      title: t(`Khoá ${o.name}`, `Suspend ${o.name}`),
      body: t('Mọi tour đang bán của đơn vị bị ẩn ngay và không nhận yêu cầu mới; các đơn đã có vẫn phải được phục vụ. Chủ và quản lý sẽ thấy lý do này. Khi mở lại, các tour bị ẩn được công bố lại nếu vẫn đủ thông tin.', "All the operator's live tours are hidden at once and take no new requests; existing bookings must still be served. Owners and managers will see this reason. On restore, the hidden tours are published again if still complete."),
      label: t('Lý do', 'Reason'), confirmLabel: t('Khoá đơn vị', 'Suspend'), minLength: 3, danger: true,
    })
    if (note != null) action.run(o.id, null, () => admin.setTourOperatorActive(o.id, false, note))
  }
  function restore(o) {
    action.run(o.id, t(`Mở lại ${o.name}? Các tour bị ẩn khi khoá sẽ được công bố lại nếu vẫn đủ thông tin.`, `Restore ${o.name}? Tours hidden by the suspension are published again if still complete.`),
      () => admin.setTourOperatorActive(o.id, true))
  }
  function remove(o, m) {
    const guideNote = m.role === 'guide' ? t(' Các chuyến họ đang dẫn sẽ cần phân công lại.', ' Departures they lead will need a new guide.') : ''
    action.run(o.id, t(`Gỡ ${m.email} khỏi ${o.name}?`, `Remove ${m.email} from ${o.name}?`) + guideNote, () => admin.setTourMember(o.id, m.email, 'none'))
  }

  return (
    <Panel title={t('Đơn vị tour & nhân sự', 'Tour operators & teams')} count={operators.count}>
      <ActionError error={action.error} />
      <ListState list={operators} t={t} empty={t('Chưa có đơn vị tour nào được duyệt.', 'No approved tour operators yet.')}>
        <ul className="space-y-3">
          {operators.rows.map((o) => {
            const approved = o.status === 'approved'
            const suspended = Boolean(o.suspended_at)
            const owners = o.members.filter((m) => m.role === 'owner').length
            const busy = action.busyId === o.id
            return (
              <li key={o.id} className="rounded-xl border border-line bg-paper/50 p-3 sm:p-4">
                <div className="min-w-0 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-base font-bold">{o.name}{o.requests > 0 && <span className="rounded-full bg-lantern/20 px-2 py-0.5 text-xs font-semibold text-lantern">{t(`${o.requests} yêu cầu chờ`, `${o.requests} waiting`)}</span>}</div>
                  <div className="mt-1 text-sm text-ink-muted">{o.contact} · {t(`${o.tours} tour · ${o.published} đang bán`, `${o.tours} tours · ${o.published} live`)}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                    {!approved ? <span className="rounded-full bg-paper-2 px-2 py-0.5 text-ink-muted">{t('Đã từ chối', 'Rejected')}</span>
                      : suspended ? <span className="rounded-full bg-chili/15 px-2 py-0.5 text-chili">{t('Bị khoá', 'Suspended')} · {formatDate(o.suspended_at)}</span>
                      : <span className="rounded-full bg-herb/15 px-2 py-0.5 text-herb">{t('Đang hoạt động', 'Active')}</span>}
                  </div>
                  {suspended && o.suspension_note && <div className="text-2xs text-chili">{t('Lý do khoá', 'Reason')}: {o.suspension_note}</div>}
                  {approved && (
                    <div className="mt-3 grid gap-2 md:grid-cols-2">
                      {owners === 0 && <span className="text-2xs text-chili">{t('Chưa có chủ đơn vị', 'No owner yet')}</span>}
                      {o.members.map((m) => (
                        <span key={m.user_id} className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-line bg-surface py-1.5 pl-3 pr-1">
                          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]"><span className="block">{m.email}</span><span className="mt-1 block w-fit rounded-full bg-herb/10 px-2 py-1 text-xs font-semibold text-herb">{roleName(m.role)}</span></span>
                          {!(m.role === 'owner' && owners <= 1) && (
                            <button type="button" aria-label={t(`Gỡ ${m.email}`, `Remove ${m.email}`)} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-chili/10 hover:text-chili" disabled={busy} onClick={() => remove(o, m)}><X size={18} /></button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {approved && (
                  <div className="mt-3 flex flex-wrap justify-end gap-2 [&_button]:min-h-11">
                    <button type="button" disabled={busy} className={BUTTON} onClick={() => addMember(o)}>+ {t('Thành viên', 'Member')}</button>
                    {suspended
                      ? <button type="button" disabled={busy} className={BUTTON} onClick={() => restore(o)}>{t('Mở lại', 'Restore')}</button>
                      : <button type="button" disabled={busy} className={DANGER} onClick={() => suspend(o)}>{t('Khoá', 'Suspend')}</button>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </ListState>
      {dialog}
    </Panel>
  )
}

function AdminTours({ t }) {
  const {lang}=useLanguage()
  const loadTours = useCallback(() => admin.listAllTours(), [])
  const tours = usePagedList(loadTours)
  const action = useAction(tours, t)
  const [dialog, ask] = useInputDialog(t)
  async function hide(tour) {
    const note = await ask({ title: t(`Ẩn tour "${tour.title}"`, `Hide "${tour.title}"`), body: t('Tour không nhận yêu cầu mới; các đơn đã có vẫn giữ nguyên. Lý do được ghi vào nhật ký.', 'The tour takes no new requests; existing bookings stay. The reason goes to the activity log.'), label: t('Lý do', 'Reason'), confirmLabel: t('Ẩn tour', 'Hide tour'), minLength: 3, danger: true })
    if (note != null) action.run(tour.id, null, () => admin.hideTour(tour.id, note))
  }
  return (
    <Panel title={t('Tất cả tour', 'All tours')} count={tours.count}>
      <ActionError error={action.error} />
      <ListState list={tours} t={t} empty={t('Chưa có tour nào.', 'No tours yet.')}>
        <ServiceList items={tours.rows} t={t} placeholder={t('Tìm tour, điểm đến, đơn vị', 'Find tour, destination or operator')}
          fields={tour => [tour.title, tour.operator, tour.destination]}
          statuses={[
            { id: 'live', label: t('Đang bán', 'Live'), matches: tour => tour.published },
            { id: 'hidden', label: t('Chưa mở bán', 'Not live'), matches: tour => !tour.published },
            { id: 'waiting', label: t('Có yêu cầu chờ', 'Waiting requests'), matches: tour => tour.requests > 0 },
          ]}>
          {tour => (
            <li key={tour.id} className={serviceRow}>
              <div className="flex min-w-0 items-center gap-3 text-sm">
                {tour.cover_url ? <img src={tour.cover_url} alt="" referrerPolicy="no-referrer" className="h-16 w-16 shrink-0 rounded-xl sm:w-24 object-cover" /> : <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-herb/10 text-herb sm:w-24"><Compass size={28} weight="duotone" /></span>}
                <div className="min-w-0">
                  <div className="text-base font-bold">{tour.title}</div>
                  <div className="mt-1 text-sm text-ink-muted">{tour.operator} · {tour.destination} · {t(`${tour.departures} chuyến sắp tới · ${tour.seats} khách · ${tour.requests} yêu cầu chờ`, `${tour.departures} upcoming · ${tour.seats} guests · ${tour.requests} waiting`)}</div>
                </div>
              </div>
              <div className={serviceActions}>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tour.published ? 'bg-herb/15 text-herb' : 'bg-paper-2 text-ink-muted'}`}>{tour.published ? t('Đang bán', 'Published') : t('Nháp / đã ẩn', 'Draft / hidden')}</span>
                {tour.published && <button type="button" disabled={action.busyId === tour.id} onClick={() => hide(tour)} className={DANGER}>{t('Ẩn tour', 'Hide')}</button>}
              </div>
              <div className="w-full"><TourAutoSchedule tourId={tour.id} lang={lang} /></div>
            </li>
          )}
        </ServiceList>
      </ListState>
      {dialog}
    </Panel>
  )
}

/**
 * Refunds owed to guests — a hotel rejected a paid booking, or the guest
 * cancelled within the policy — oldest first, with where to send the money.
 * Marking one done records the bank reference and tells the guest.
 */
function RefundsPanel({ t }) {
  const loadRefunds = useCallback(() => admin.listRefunds(), [])
  const {data,error:readError,refresh}=useBusResource(loadRefunds,10000)
  const refunds={rows:data?.rows??[],count:data?.count??0,status:data?'ready':readError?'error':'loading',reload:refresh}
  const action = useAction(refunds, t)
  const [dialog, ask] = useInputDialog(t)
  const confirming=useRef(false)
  async function complete(b) {
    if(confirming.current)return
    confirming.current=true
    try {
    const reference = await ask({ title: t(`Đã hoàn ${formatVnd(b.refund_amount)} cho ${b.guest_name}`, `Refunded ${formatVnd(b.refund_amount)} to ${b.guest_name}`), body: t('Nhập mã giao dịch chuyển khoản hoàn tiền.', 'Enter the refund transfer reference.'), label: t('Mã giao dịch', 'Reference'), placeholder: 'VCB HT…', confirmLabel: t('Xác nhận đã hoàn', 'Confirm refund'), minLength: 3 })
    if(reference!=null)await action.run(b.id,null,async()=>{try{await admin.completeRefund(b.id,reference,b.kind,b.refund_token)}catch(e){refresh();throw e}})
    }finally{confirming.current=false}
  }
  return (
    <Panel title={t('Cần hoàn tiền cho khách', 'Refunds owed to guests')} count={refunds.count}>
      <ActionError error={action.error} />
      {readError && data && <p role="alert" className="mb-3 text-chili">{t('Chưa cập nhật được danh sách hoàn tiền.','Could not refresh refunds.')} <button onClick={refresh} className="underline">{t('Thử lại','Retry')}</button></p>}
      <ListState list={refunds} paginated={false} t={t} empty={t('Không có khoản hoàn tiền nào đang chờ.', 'No refunds waiting.')}>
        <p className="mb-3 text-sm text-ink-muted">{t('Chỉ ghi nhận sau khi đã chuyển tiền cho khách. Nút xác nhận không thực hiện chuyển khoản.', 'Record a refund only after sending the money. Confirmation does not transfer funds.')}</p>
        <ServiceList items={refunds.rows} t={t} placeholder={t('Tìm khách, dịch vụ, mã thanh toán', 'Find guest, service or payment code')}
          fields={b => [b.guest_name, b.hotel_name, b.payment_code, b.guest_phone]}
          statuses={[
            { id: 'ready', label: t('Có tài khoản', 'Account provided'), matches: b => !!b.refund_account },
            { id: 'missing', label: t('Thiếu tài khoản', 'Account missing'), matches: b => !b.refund_account },
          ]}>
          {b => <li key={b.kind + b.id} className={financeRow}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold">{b.guest_name}</h3>
              <span className="rounded-full bg-herb/10 px-3 py-1 text-xs font-semibold text-herb">{b.kind === 'flight' ? t('Máy bay','Flight') : b.kind === 'tour' ? 'Tour' : t('Khách sạn', 'Hotel')}</span>
            </div>
            <p className="mt-1">{[b.hotel_name, b.payment_code, b.cancelled_at && formatDate(b.cancelled_at)].filter(Boolean).join(' · ')}</p>
            <p className="mt-1 text-ink-muted">{b.fulfillment_status === 'rejected' ? t('Khách sạn từ chối', 'Hotel rejected') : b.kind === 'stay' ? t('Khách huỷ', 'Guest cancelled') : ''} {b.hotel_note || b.cancel_reason}</p>
            <BankLine account={b.refund_account && [b.refund_bank, b.refund_account, b.refund_holder].join(' · ')}
              missing={t('Thiếu tài khoản nhận hoàn. Liên hệ khách', 'Missing refund account. Contact guest') + ' ' + (b.guest_phone || b.guest_email || '')} />
            <div className={financeFooter}>
              <div>
                <p className="text-xs text-ink-muted">{b.kind === 'stay' ? t('Đã trả', 'Paid') : t('Giá trị đơn', 'Order total')} · {formatVnd(b.total_price)}</p>
                <p className="font-semibold text-chili">{t('Cần hoàn', 'Refund due')} · <strong className="text-lg tabular-nums">{formatVnd(b.refund_amount)}</strong></p>
              </div>
              <button type="button" disabled={Boolean(readError) || action.busyId === b.id || !b.refund_account} onClick={() => complete(b)} className={financeButton}><Check size={16} />{t('Đã hoàn', 'Refunded')}</button>
            </div>
          </li>}
        </ServiceList>
      </ListState>
      {dialog}
    </Panel>
  )
}
