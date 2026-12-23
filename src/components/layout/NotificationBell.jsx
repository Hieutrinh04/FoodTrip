import {serviceDisplayName} from '../../lib/serviceDisplayName.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ServiceIcon } from '../booking/BookingList.jsx'
import { Bell, Checks, X, CaretRight } from '@phosphor-icons/react'
import { listNotifications, markNotificationsRead, timeAgo } from '../../lib/notifications.js'
import { useAccess } from '../../auth/AccessContext.jsx'
import { useBusResource } from '../../hooks/useBusResource.js'

const ICON_BUTTON = 'ft-control ft-hint rounded-full aria-expanded:bg-paper'
const TOUR_STAGE={
  requested:['Chờ xác nhận','Awaiting confirmation'],confirmed:['Đã xác nhận chỗ','Seats confirmed'],
  paid:['Đã thanh toán','Paid'],cancelled:['Đã huỷ','Cancelled'],cancelled_by_guest:['Đã huỷ','Cancelled'],
  refund_pending:['Chờ hoàn tiền','Refund pending'],refund_account:['Đã lưu tài khoản hoàn','Refund account saved'],
  refunded:['Đã hoàn tiền','Refunded'],completed:['Đã hoàn thành','Completed'],
}
const FLIGHT_STAGE={refund_pending:['Chờ hoàn tiền','Refund pending'],held:['Đang giữ ghế','Seats held'],paid:["Đã thanh toán mô phỏng","simulated paid"],cancelled:['Đã huỷ','Cancelled'],refunded:["Đã hoàn tiền mô phỏng","simulated refunded"],expired:['Hết hạn giữ ghế','Hold expired']}

/**
 * The signed-in user's notifications: bookings paid, confirmed or cancelled,
 * tour requests, partner reviews, payouts, refunds. Refreshed every 30 seconds
 * (10 while open) and on focus/reconnect; opening one follows its booking link.
 */
export default function NotificationBell({ lang, closeMobile }) {
  const [open, setOpen] = useState(false)
  const [filter,setFilter]=useState('all')
  const [failedIds, setFailedIds] = useState(null)
  const trigger = useRef(null)
  const panel = useRef(null)
  function dismiss() {
    setOpen(false)
    trigger.current?.focus()
  }
  const marking=useRef(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  const location = useLocation()
  const t = (vi, en) => (lang === 'vi' ? vi : en)
  const access = useAccess()

  const loader=useCallback(()=>listNotifications(),[])
  const {data,error,refresh:load}=useBusResource(loader,open?10000:30000)
  const items=data??[]
  useEffect(()=>{window.addEventListener('foodtrip-notifications-changed',load);return()=>window.removeEventListener('foodtrip-notifications-changed',load)},[load])
  useEffect(() => setOpen(false), [location.pathname, location.search])
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    panel.current?.focus({preventScroll:true})
    const onKey = (e) => {
      if (e.key === 'Escape') dismiss()
      if (!['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return
      if (!panel.current || !ref.current?.contains(document.activeElement)) return
      const rows = [...panel.current.querySelectorAll('[role="menuitem"]')]
      if (!rows.length) return
      e.preventDefault()
      const index = rows.indexOf(document.activeElement)
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1
        : e.key === 'ArrowDown' ? (index + 1) % rows.length : index <= 0 ? rows.length - 1 : index - 1
      rows[next].focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const unread = items.filter((n) => !n.read_at)
  const filters = [
    ['all', t('Tất cả', 'All')], ['unread', t('Chưa đọc', 'Unread')], ['hotel', t('Khách sạn', 'Hotels')],
    ['tour', t('Tour', 'Tours')], ['bus', t('Vé xe', 'Bus')], ['flight', t('Máy bay', 'Flights')],
  ]
  const category = n => {
    const prefix = n.kind?.split('.')[0]
    return ({booking:'hotel', hotel:'hotel', flight_demo:'flight', bus:'bus', tour:'tour'})[prefix]
  }
  const visible = items.filter(n => filter === 'all' || (filter === 'unread' ? !n.read_at : category(n) === filter))
  async function markRead(ids) {
    if(marking.current)return
    marking.current=true;setFailedIds(null)
    try { await markNotificationsRead(ids); await load() } catch { setFailedIds(ids) } finally {marking.current=false}
  }
  function openItem(n) {
    if (!n.read_at) markRead([n.id])
    setOpen(false)
    // A role was granted or taken away: the menus must reflect it before the
    // link is followed, not on the next sign-in.
    if (/^(team|partner|operator)\./.test(n.kind ?? '')) access.refresh()
    if (n.link) navigate(n.link)
  }

  return (
    <div ref={ref} className="relative" onBlur={e => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
    }}>
      <button type="button" ref={trigger} onClick={() => { if (!open) { closeMobile?.(); load() } setOpen(v => !v) }} aria-haspopup="menu" aria-expanded={open}
        aria-label={unread.length ? t(`Thông báo (${unread.length} chưa đọc)`, `Notifications (${unread.length} unread)`) : t('Thông báo', 'Notifications')} data-hint={t('Thông báo','Notifications')} className={ICON_BUTTON}>
        <Bell size={20} weight={unread.length ? 'fill' : 'regular'} />
        {unread.length > 0 && <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-chili px-1 text-center font-utility text-micro font-bold leading-[18px] text-chili-ink">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
      {open && (
        <div ref={panel} tabIndex={-1} role="menu" aria-label={t('Danh sách thông báo','Notification list')}
          className="ft-popover ft-inbox overflow-y-auto outline-none">
          <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-surface py-2 pl-4 pr-2">
            <h2 className="text-lg">{t('Thông báo','Notifications')}</h2>
            {unread.length > 0 && <span className="rounded-full bg-chili/10 px-2 py-0.5 text-sm font-bold text-chili">{unread.length}</span>}
            <button type="button" onClick={dismiss} aria-label={t('Đóng thông báo','Close notifications')}
              className="ft-control ml-auto rounded-full"><X size={19} /></button>
          </div>
          <div className="px-3 pt-3">
            <div className="grid grid-cols-3 gap-1.5">
              {filters.map(([id,label]) => <button key={id} type="button" aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className="min-h-10 rounded-xl bg-paper/70 px-1 text-sm font-semibold hover:bg-paper-2 aria-pressed:bg-herb aria-pressed:text-herb-ink">
                {label}
              </button>)}
            </div>
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 text-xs text-ink-muted">
              <span>{t('30 tin gần nhất','Latest 30 notifications')}</span>
              {unread.length > 0 && <button type="button" onClick={() => markRead(unread.map(n => n.id))}
                aria-label={t('Đánh dấu đã đọc','Mark all read')}
                className="flex min-h-11 items-center gap-1 text-sm font-semibold text-chili hover:underline">
                <Checks size={18} />{t('Đánh dấu tất cả đã đọc','Mark all read')}
              </button>}
            </div>
          </div>
          {(error || failedIds) && <div role="alert" className="mx-3 mb-2 rounded-xl bg-chili/5 p-3 text-sm text-chili">
            {failedIds ? t('Chưa lưu được trạng thái đã đọc.','Could not save read status.')
              : t('Chưa cập nhật được thông báo. Đang hiển thị dữ liệu gần nhất.','Could not refresh notifications. Showing the last saved list.')}
            {' '}<button type="button" onClick={() => failedIds ? markRead(failedIds) : load()} className="underline">{t('Thử lại','Retry')}</button>
          </div>}
          <ul key={filter} className="divide-y divide-line border-t border-line">
            {!data && !error && <li role="status" className="px-4 py-8 text-center text-sm">{t('Đang tải thông báo…','Loading notifications…')}</li>}
            {data && !visible.length && <li className="grid justify-items-center gap-2 px-4 py-8 text-center text-sm text-ink-muted">
              <Bell size={28} weight="duotone" />
              {filter === 'unread' ? t('Bạn đã đọc hết thông báo.', 'You’re all caught up.') : t('Chưa có thông báo ở mục này.', 'No notifications in this view.')}
            </li>}
            {visible.map(n => {
              const kind = category(n)
              const stage = n.kind?.split('.')[1]
              const status = (kind === 'flight' ? FLIGHT_STAGE : kind === 'tour' ? TOUR_STAGE : {})[stage]?.[lang === 'vi' ? 0 : 1]
              const label = filters.find(([id]) => id === kind)?.[1] ?? 'FoodTrip'
              return <li key={n.id}>
                <button type="button" role="menuitem" onClick={() => openItem(n)}
                  className={`flex w-full scroll-mt-16 items-start gap-2.5 px-3 py-3.5 text-left hover:bg-paper ${n.read_at ? '' : 'bg-chili/5'}`}>
                  {kind ? <ServiceIcon kind={kind} /> : <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-paper"><Bell weight="duotone" size={21} /></span>}
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="flex items-center gap-2 text-xs font-semibold text-herb">
                      {!n.read_at && <span className="size-2 shrink-0 rounded-full bg-chili"><span className="sr-only">{t('Chưa đọc','Unread')}</span></span>}
                      {label}{status && ' · ' + status}
                    </span>
                    <span className="mt-1 block text-base font-bold leading-snug">{serviceDisplayName(n.title,lang)}</span>
                    {n.body && <span className="mt-1 block text-sm leading-snug text-ink-muted">{serviceDisplayName(n.body,lang)}</span>}
                    <time dateTime={n.created_at} className="mt-1.5 block text-xs text-ink-muted">{timeAgo(n.created_at,lang)}</time>
                  </span>
                  {n.link && <CaretRight size={15} className="shrink-0 self-center text-ink-muted" />}
                </button>
              </li>
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
