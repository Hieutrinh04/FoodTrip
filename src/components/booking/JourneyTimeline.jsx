import { ServiceIcon } from './BookingList.jsx'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowsClockwise, CalendarBlank, CaretDown,
  CaretRight, CheckCircle, Clock, Warning,
} from '@phosphor-icons/react'
import { useBusResource } from '../../hooks/useBusResource.js'
import { supabase } from '../../lib/supabaseClient.js'
import { journeyWarnings, journeyDay, JOURNEY_TIME_ZONE } from '../../lib/journeyTimeline.js'

async function loadJourney() {
  const { data, error } = await supabase.rpc('my_journey_timeline')
  if (error) throw error
  return data
}

const services = {
  hotel: ['Khách sạn', 'Hotel'],
  tour: ['Tour', 'Tour'],
  bus: ['Xe khách', 'Bus'],
  flight: ['Máy bay', 'Flight'],
}

function Advisories({ warnings, byId, startLabel, t }) {
  const [open, setOpen] = useState(false)
  if (!warnings.length) return null
  const groups = [
    ['overlap', t('Có thể trùng lịch', 'Possible overlap')],
    ['transfer', t('Chuyển tiếp dưới 90 phút', 'Transfer under 90 min')],
  ].map(([kind, label]) => ({ label, items: warnings.filter(w => w.kind === kind) }))
    .filter(group => group.items.length)

  return <div role="note" className="col-span-full min-w-0 md:col-start-2">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
      className="flex min-h-11 items-center gap-2 rounded-xl bg-lantern/10 px-3 py-2 text-left text-sm font-semibold hover:bg-lantern/20 md:min-h-8 md:py-1">
      <Warning size={17} weight="fill" className="shrink-0 text-lantern" />
      {groups.map(g => g.label + ' (' + g.items.length + ')').join(' · ')}
      <CaretDown className={open ? 'shrink-0 rotate-180' : 'shrink-0'} />
    </button>
    {open && <div className="mt-2 space-y-2 rounded-xl bg-lantern/10 p-3 text-sm">
      {groups.map(({ label, items }) => <div key={label}>
        <strong>{label}</strong>
        <ul>{items.map(w => {
          const other = byId.get(w.id)
          return <li key={w.id} className="mt-1 flex flex-wrap gap-x-3">
            <span className="tabular-nums text-ink-muted">{startLabel(other)}</span>
            <Link className="break-words text-chili underline underline-offset-2" to={other.href}>{other.title}</Link>
          </li>
        })}</ul>
      </div>)}
    </div>}
  </div>
}

export default function JourneyTimeline({ lang = 'vi' }) {
  const { data, error, refresh } = useBusResource(loadJourney, 30000)
  const t = (vi, en) => lang === 'vi' ? vi : en
  const events = data?.events ?? []
  const warnings = journeyWarnings(events)
  const byId = new Map(events.map(event => [event.id, event]))
  const days = new Map()
  for (const event of events) {
    const day = journeyDay(event.starts_at)
    if (!days.has(day)) days.set(day, [])
    days.get(day).push(event)
  }
  const formatter = options => new Intl.DateTimeFormat(t('vi-VN', 'en-GB'), {
    timeZone: JOURNEY_TIME_ZONE, ...options,
  })
  const date = formatter({ day: '2-digit', month: '2-digit', year: 'numeric' })
  const heading = formatter({ weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
  const time = formatter({ hour: '2-digit', minute: '2-digit' })
  const startLabel = e => (e.kind === 'hotel' ? '' : time.format(new Date(e.starts_at)) + ' · ') + date.format(new Date(e.starts_at))

  return <section id="journey" className="mb-4 scroll-mt-28 rounded-2xl border border-line bg-surface p-3 font-display sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold sm:text-2xl">{t('Lịch chuyến đi chung', 'Your travel timeline')}</h2>
      <button type="button" onClick={refresh} className="flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm font-semibold hover:bg-paper">
        <ArrowsClockwise size={17} /><span className="max-sm:sr-only">{t('Cập nhật', 'Refresh')}</span>
      </button>
    </div>
    <p className="mt-2 text-sm text-ink-muted">{t('Giờ Việt Nam (UTC+7). Dịch vụ tạm giữ vẫn đang chờ xác nhận.', 'Vietnam time (UTC+7). Tentative services are awaiting confirmation.')}</p>
    {error && <div role="alert" className="mt-4 text-sm text-chili">{t('Chưa cập nhật được lịch. Dữ liệu lần tải gần nhất được giữ lại. Xem từng đơn để kiểm tra.', 'Could not refresh the timeline. Last known data is kept. Check each order for details.')} <button onClick={refresh} className="underline">{t('Thử lại', 'Retry')}</button></div>}
    {!data && !error && <p role="status" className="mt-4">{t('Đang tải lịch chuyến đi…', 'Loading your journey…')}</p>}
    {data && !events.length && <p className="mt-4">{t('Chưa có dịch vụ sắp tới. Đơn đã huỷ hoặc hết hạn không nằm trong lịch này.', 'No upcoming services. Cancelled and expired orders are excluded.')}</p>}
    {[...days].map(([day, items]) => <div key={day} className="mt-5">
      <h3 className="flex items-center gap-2 rounded-xl bg-paper px-3 py-3 text-base sm:px-4">
        <CalendarBlank size={20} weight="duotone" className="text-chili" />
        <time dateTime={day}>{heading.format(new Date(items[0].starts_at))}</time>
        <span className="ml-auto text-sm font-medium text-ink-muted">{items.length} {t('mục', items.length === 1 ? 'item' : 'items')}</span>
      </h3>
      <ol className="divide-y divide-line">{items.map(e => {
        const [vi, en] = services[e.kind] ?? services.tour
        const stay = e.kind === 'hotel'
        const pending = e.state === 'tentative'
        const start = new Date(e.starts_at)
        const end = new Date(e.ends_at)
        return <li key={e.id}>
          <article className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-1 py-4 md:grid-cols-[7rem_minmax(0,1fr)_auto] md:px-4">
            <div className="flex flex-wrap items-baseline gap-x-2 max-md:max-w-36 tabular-nums md:row-span-2 md:flex-col md:self-start md:border-r md:border-line">
              <time dateTime={e.starts_at} className="text-lg font-bold">{stay ? date.format(start) : time.format(start)}</time>
              <time dateTime={e.ends_at} className="text-sm text-ink-muted">
                {stay ? '→ ' + date.format(end) : '– ' + time.format(end)}
                {!stay && journeyDay(end) !== day && <span className="block">{date.format(end)}</span>}
              </time>
            </div>
            <Link aria-label={e.title} to={e.href} className="group col-span-full flex min-w-0 items-center gap-3 hover:text-chili md:col-span-1 md:col-start-2 md:row-start-1">
              <ServiceIcon kind={e.kind} />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink-muted">
                  {t(vi, en)}{e.demo && <span className="rounded-md bg-paper px-2 text-xs">{t('Mô phỏng', 'Simulation')}</span>}
                </span>
                <span className="block break-words text-base font-bold leading-snug group-hover:underline sm:text-lg">{e.title}</span>
              </span>
              <CaretRight className="ml-auto shrink-0 text-ink-muted" />
            </Link>
            <span className={'col-start-2 row-start-1 flex items-center gap-1.5 justify-self-start rounded-full px-2.5 py-1 text-sm font-semibold md:col-start-3 md:min-w-28 md:justify-self-end md:justify-center ' + (pending ? 'bg-lantern/15 text-ink' : 'bg-herb/10 text-herb')}>
              {pending ? <Clock size={16} /> : <CheckCircle weight="fill" size={16} />}
              {pending ? t('Tạm giữ', 'Tentative') : t('Đã đặt', 'Booked')}
            </span>
            {stay && <p className="col-span-full text-sm text-ink-muted md:col-start-2">{t('Giờ nhận và trả phòng theo quy định khách sạn.', 'Check-in and check-out times depend on the hotel.')}</p>}
            <Advisories warnings={warnings.get(e.id)} byId={byId} startLabel={startLabel} t={t} />
          </article>
        </li>
      })}</ol>
    </div>)}
    {!!events.length && <p className="mt-2 border-t border-line pt-4 text-sm text-ink-muted">{t('Cảnh báo chỉ dựa trên giờ đặt dịch vụ, chưa tính quãng đường, thời gian làm thủ tục hay chênh lệch múi giờ. Chuyến bay mô phỏng không phải vé hàng không thật.', 'Warnings exclude travel distances, check-in time and time zone differences. Simulated flights are not real airline tickets.')}</p>}
    {data?.truncated && <p className="mt-4 text-sm">{t('Đang hiển thị 400 mục sắp tới gần nhất. Xem đầy đủ trong danh sách từng dịch vụ.', 'Showing the nearest 400 upcoming items. See each service list for full history.')}</p>}
  </section>
}
