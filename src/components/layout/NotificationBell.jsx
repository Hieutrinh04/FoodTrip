import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell } from '@phosphor-icons/react'
import { listNotifications, markNotificationsRead, timeAgo } from '../../lib/notifications.js'
import { useAccess } from '../../auth/AccessContext.jsx'
import { useBusResource } from '../../hooks/useBusResource.js'

const ICON_BUTTON = 'relative flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-line-strong transition-colors hover:border-chili hover:text-chili'
const TOUR_STAGE={
  requested:['Chờ xác nhận','Awaiting confirmation'],confirmed:['Đã xác nhận chỗ','Seats confirmed'],
  paid:['Đã thanh toán','Paid'],cancelled:['Đã huỷ','Cancelled'],cancelled_by_guest:['Đã huỷ','Cancelled'],
  refund_pending:['Chờ hoàn tiền','Refund pending'],refund_account:['Đã lưu tài khoản hoàn','Refund account saved'],
  refunded:['Đã hoàn tiền','Refunded'],completed:['Đã hoàn thành','Completed'],
}
const FLIGHT_STAGE={refund_pending:['Chờ hoàn tiền','Refund pending'],held:['Đang giữ ghế','Seats held'],paid:['Đã thanh toán Demo','Demo paid'],cancelled:['Đã huỷ','Cancelled'],refunded:['Đã hoàn tiền Demo','Demo refunded'],expired:['Hết hạn giữ ghế','Hold expired']}

/**
 * The signed-in user's notifications: bookings paid, confirmed or cancelled,
 * tour requests, partner reviews, payouts, refunds. Refreshed every 30 seconds
 * (10 while open) and on focus/reconnect; opening one follows its booking link.
 */
export default function NotificationBell({ lang }) {
  const [open, setOpen] = useState(false)
  const [filter,setFilter]=useState('all')
  const [writeError,setWriteError]=useState(false)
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
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const unread = items.filter((n) => !n.read_at)
  const visible=items.filter(n=>filter==='all'||(filter==='unread'?!n.read_at:filter==='flight'?n.kind?.startsWith('flight_demo.'):filter==='bus'?n.kind?.startsWith('bus.'):n.kind?.startsWith('tour.')))
  async function markRead(ids) {
    if(marking.current)return
    marking.current=true;setWriteError(false)
    try { await markNotificationsRead(ids); await load() } catch { setWriteError(true) } finally {marking.current=false}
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
    <div ref={ref} className="relative">
      <button type="button" onClick={() => {if(!open)load();setOpen((v) => !v)}} aria-haspopup="menu" aria-expanded={open}
        aria-label={unread.length ? t(`Thông báo (${unread.length} chưa đọc)`, `Notifications (${unread.length} unread)`) : t('Thông báo', 'Notifications')} className={ICON_BUTTON}>
        <Bell size={17} weight={unread.length ? 'fill' : 'regular'} />
        {unread.length > 0 && <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-chili px-1 text-center font-utility text-micro font-bold leading-[18px] text-chili-ink">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
      {open && (
        <div role="menu" aria-label={t('Danh sách thông báo','Notification list')} className="fixed inset-x-3 top-20 z-50 flex max-h-[calc(100dvh-100px)] flex-col overflow-hidden rounded-xl border border-line bg-surface text-ink shadow-lifted sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[360px]">
          <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
            <span className="font-utility text-sm font-bold">{t('Thông báo', 'Notifications')}</span>
            {unread.length > 0 && <button type="button" onClick={() => markRead(unread.map((n) => n.id))} className="font-utility text-2xs font-semibold text-chili hover:underline">{t('Đánh dấu đã đọc', 'Mark all read')}</button>}
          </div>
          <div className="shrink-0 border-b border-line px-3 py-2"><div className="flex flex-wrap gap-2">{[['all',t('Tất cả','All')],['bus',t('Vé xe','Bus')],['tour',t('Tour','Tours')],['flight',t('Máy bay','Flights')],['unread',t('Chưa đọc','Unread')]].map(([id,label])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)} className={`min-h-10 rounded-full px-3 text-xs font-semibold ${filter===id?'bg-ink text-paper':'bg-paper-2 text-ink'}`}>{label}</button>)}</div><p className="mt-1 text-micro text-ink-muted">{t('30 thông báo gần nhất · Mở đơn để xem trạng thái hiện tại.','Latest 30 notifications · Open the booking for its current status.')}</p></div>
          {(error||writeError) && <div role="alert" className="px-4 py-3 text-sm text-chili">{writeError?t('Chưa lưu được trạng thái đã đọc.','Could not save read status.'):t('Chưa cập nhật được thông báo. Đang hiển thị dữ liệu gần nhất.','Could not refresh notifications. Showing the last saved list.')} <button type="button" onClick={()=>{setWriteError(false);load()}} className="underline">{t('Thử lại','Retry')}</button></div>}
          <ul className="min-h-0 max-h-[420px] divide-y divide-line overflow-y-auto">
            {!data&&!error && <li role="status" className="px-4 py-8 text-center text-sm">{t('Đang tải thông báo…','Loading notifications…')}</li>}
            {data&&!visible.length && <li className="px-4 py-8 text-center text-sm text-ink-muted">{t('Chưa có thông báo ở mục này.', 'No notifications in this view.')}</li>}
            {visible.map((n) => (
              <li key={n.id}>
                <button type="button" role="menuitem" onClick={() => openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-paper-2 ${n.read_at ? '' : 'bg-chili/5'}`}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-chili'}`} />
                  <span className="min-w-0 break-words">
                    {n.kind?.startsWith('bus.') && <span className="mb-1 block font-utility text-micro font-bold text-herb">{t('Vé xe · Cập nhật từ nhà xe','Bus · Operator update')}</span>}
                    {n.kind?.startsWith('tour.') && <span className="mb-1 block font-utility text-micro font-bold text-herb">Tour · {TOUR_STAGE[n.kind.slice(5)]?.[lang==='vi'?0:1]??t('Cập nhật đơn','Booking update')}</span>}
                    {n.kind?.startsWith('flight_demo.') && <span className="mb-1 block font-utility text-micro font-bold text-herb">{t('Máy bay Demo','Demo flight')} · {FLIGHT_STAGE[n.kind.slice(12)]?.[lang==='vi'?0:1]??t('Cập nhật vé','Booking update')}</span>}
                    <span className="block text-sm font-semibold">{n.title}</span>
                    <span className="mt-0.5 block text-xs text-ink-muted">{n.body}</span>
                    <span className="mt-1 block font-utility text-micro text-ink-faint">{timeAgo(n.created_at, lang)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
