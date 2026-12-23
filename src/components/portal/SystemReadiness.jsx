import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient.js'

export default function SystemReadiness({ lang }) {
  const [result,setResult] = useState(null)
  const [status,setStatus] = useState('loading')
  const [revision,setRevision] = useState(0)
  const t = (vi,en) => lang === 'vi' ? vi : en
  useEffect(() => {
    let active = true
    setStatus('loading')
    supabase.functions.invoke('system-readiness',{body:{}}).then(({data,error}) => {
      if (!active) return
      if (error) { setResult(null); setStatus('error'); return }
      setResult(data); setStatus('ready')
    }).catch(() => { if (active) { setResult(null); setStatus('error') } })
    return () => { active = false }
  },[revision])
  if (status === 'loading') return <p role="status">{t('Đang kiểm tra hệ thống…','Checking system…')}</p>
  if (status === 'error') return <div role="alert"><p>{t('Chưa đọc được trạng thái máy chủ. Không thể kết luận đã sẵn sàng.','Could not read server diagnostics. Readiness is unknown.')}</p><button onClick={() => setRevision((n)=>n+1)} className="mt-3 text-chili underline">{t('Thử lại','Retry')}</button></div>
  const config = result.configuration
  const checks = [
    [t('Thanh toán SePay','SePay payment'),result.mock_payments || config.sepay_real,result.mock_payments ? t('Mocktest — không chuyển tiền thật.','Mock test — no real funds.') : t('Cấu hình tài khoản thật. Vẫn cần kiểm thử webhook trước khi mở bán.','Real account configured. Verify webhooks before going live.')],
    [t('Phòng chia sẻ GPS','Private GPS rooms'),result.live_rooms,t('Kiểm tra quyền từng yêu cầu; không dùng kênh vị trí công khai.','Membership checked on every request; no public location channel.')],
    [t('Email thông báo','Notification email'),config.notification_email,t('Cần RESEND_API_KEY, EMAIL_FROM và SITE_URL HTTPS. SMTP đăng nhập/khôi phục mật khẩu cấu hình riêng trong Supabase Auth.','Requires RESEND_API_KEY, EMAIL_FROM and HTTPS SITE_URL. Auth/recovery SMTP is configured separately in Supabase Auth.')],
    [t('Tác vụ định kỳ','Scheduled jobs'),config.cron_secret && result.jobs.length > 0 && result.jobs.every((j)=>j.active && j.failures===0),t('Hết hạn phòng, vé xe, vé máy bay; tạo lịch tour; nhắc lịch, gửi email và dọn dữ liệu tạm. Kiểm tra lỗi 24 giờ bên dưới.','Hotel, bus and flight hold expiry; tour schedules, reminders, email dispatch and temporary-data cleanup. Check 24-hour failures below.')],
    [t('Khách sạn đang mở bán','Bookable properties'),result.bookable_properties>0,t(`${result.bookable_properties} cơ sở đã bật kho phòng. Cần đối tác nhập phòng và giá để đặt thử.`,`${result.bookable_properties} properties with inventory enabled. Partners must enter rooms and prices for booking tests.`)],
    [t('Tour đã xuất bản','Published tours'),result.published_tours>0,t(`${result.published_tours} tour từ đối tác được duyệt.`,`${result.published_tours} tours from approved operators.`)],
    [t('Lịch khởi hành tour','Upcoming tour departures'),result.upcoming_tour_departures>0,t(`${result.upcoming_tour_departures ?? '—'} lịch trong tương lai. Còn chỗ và giá được kiểm tra lại khi đặt.`,`${result.upcoming_tour_departures ?? '—'} future departures. Capacity and price are checked again at booking.`)],
    [t('Chuyến xe sắp khởi hành','Upcoming bus trips'),result.upcoming_bus_trips>0,t(`${result.upcoming_bus_trips ?? '—'} chuyến từ ${result.bus_operators ?? '—'} nhà xe được duyệt, bao gồm đội xe giả lập.`,`${result.upcoming_bus_trips ?? '—'} trips from ${result.bus_operators ?? '—'} approved operators, including simulated fleets.`)],
  ]
  return <section className="rounded-2xl border border-line bg-surface p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t('Trạng thái hệ thống','System readiness')}</h2><button onClick={()=>setRevision((n)=>n+1)} className="rounded-full border border-line px-4 py-2 text-sm">{t('Kiểm tra lại','Refresh')}</button></div>
    <p className="mt-3 text-sm text-ink-muted">{t('Đây là kiểm tra cấu hình, không phải chứng nhận hoạt động thực tế. Không hiển thị khóa bí mật.','Configuration checks are not end-to-end certification. No secret values are displayed.')}</p>
    <div className="mt-4 rounded-xl border border-line p-4 text-sm">
      <h3 className="font-semibold">{t('Chế độ vận hành và tiền thử','Operating modes and test payments')}</h3>
      <p className="mt-2">{t("Máy bay hiện dùng chuyến bay mô phỏng, không xuất vé hàng không thật.","Flights currently use simulated inventory and do not issue airline tickets.")}</p>
      {result.payment_modes ? <>
        <p className="mt-2">{t('Khách sạn chuyển khoản mức 1/1.000: ','Hotel bank payment at 1/1,000: ')}{result.payment_modes.hotel_small_transfer?t('đang bật','enabled'):t('đang tắt','disabled')}</p>
        <p className="mt-2">{t("QR chuyển khoản cho máy bay: ","Bank QR for Flights: ")}{result.payment_modes.flight_demo_bank?t('đang bật — mức 1/1.000','enabled — at 1/1,000'):t('đang tắt','disabled')}</p>
        <p className="mt-2 text-ink-muted">{t("QR có thể chuyển tiền thật dù dịch vụ là mô phỏng. Đơn cũ giữ mức tiền đã lưu; xem số tiền trên từng đơn trước khi đối soát hoặc hoàn tiền.","QR payments can transfer real money for simulated services. Older orders retain their stored amounts; check each order before reconciliation or refunds.")}</p>
      </>:<p className="mt-2 text-ink-muted">{t('Chưa đọc được chính sách thanh toán từ máy chủ.','Payment policies are unavailable from the server.')}</p>}
    </div>
    <div className="mt-5 grid gap-4 sm:grid-cols-2">{checks.map(([title,ok,description])=><div key={title} className="rounded-xl border border-line p-4"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{title}</h3><span className={`rounded-full px-2 py-1 text-xs ${ok?'bg-herb/10 text-herb':'bg-lantern/10 text-ink-muted'}`}>{ok?t('Đã cấu hình','Configured'):t('Cần bổ sung','Needs setup')}</span></div><p className="mt-2 text-sm text-ink-muted">{description}</p></div>)}</div>
    <div className="mt-4 rounded-xl border border-line p-4 text-sm">
      <h3 className="font-semibold">{t('Email trong 7 ngày qua','Email in the last 7 days')}</h3>
      {!config.notification_email && <p className="mt-2 text-lantern">{t('Email chưa bật. Thông báo mới được giữ trong hàng đợi và vẫn xem được trong chuông.','Email is not enabled. New notifications stay queued and remain available in the bell.')}{config.email_missing?.length>0 && ` ${t('Cần cấu hình','Needs setup')}: ${config.email_missing.join(', ')}.`}</p>}
      {result.notification_emails ? <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{[['pending',t('Đang chờ','Pending')],['accepted',t('Nhà cung cấp đã nhận','Provider accepted')],['failed',t('Gửi lỗi','Failed')],['skipped',t('Đã bỏ qua','Skipped')]].map(([key,label])=><div key={key}><dt className="text-xs text-ink-muted">{label}</dt><dd className="mt-1 text-lg font-bold">{result.notification_emails[key]??0}</dd></div>)}</dl>:<p className="mt-2 text-ink-muted">{t('Chưa đọc được thống kê email.','Email statistics are unavailable.')}</p>}
      <p className="mt-3 text-xs text-ink-muted">{t('Nhà cung cấp đã nhận không đồng nghĩa email đã tới hộp thư. Email quá cũ hoặc trạng thái đã thay đổi có thể được bỏ qua để tránh chỉ dẫn sai.','Provider acceptance does not confirm inbox delivery. Expired or superseded updates may be skipped to avoid stale instructions.')}</p>
    </div>
    <ul className="mt-5 space-y-1 font-utility text-xs text-ink-muted">{result.jobs.map((job)=><li key={job.name}>{job.name}: {job.active?t('đang bật','active'):t('chưa bật','inactive')} · {t('lỗi 24 giờ qua','failures in 24h')}: {job.failures}</li>)}</ul>
    <p className="mt-4 text-xs text-ink-faint">{t('Kiểm tra lúc','Checked at')} {new Date(result.checked_at).toLocaleString(lang==='vi'?'vi-VN':'en-GB')}</p>
  </section>
}
