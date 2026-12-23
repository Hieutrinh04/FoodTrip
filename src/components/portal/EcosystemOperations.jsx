import { ArrowRight, ArrowsClockwise, Clock, ClipboardText, Receipt, ArrowUUpLeft, WarningCircle, Wallet } from '@phosphor-icons/react'
import TripOrderOperations from './TripOrderOperations.jsx'
import {Link} from 'react-router-dom'
import {useBusResource} from '../../hooks/useBusResource.js'
import {supabase} from '../../lib/supabaseClient.js'

async function loadOperations(){
  const {data,error}=await supabase.rpc('admin_ecosystem_operations')
  if(error)throw error
  return data
}
export default function EcosystemOperations({lang='vi'}){
  const {data,error,refresh}=useBusResource(loadOperations,60000)
  const t=(vi,en)=>lang==='vi'?vi:en
  const money=n=>Number(n??0).toLocaleString('vi-VN')+'đ'
  const totals=data?.totals,finance=data?.finance
  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold sm:text-2xl">{t('Vận hành & tài chính chung','Operations & finance')}</h2>
        {data && <p className="mt-1 text-xs text-ink-muted">{t('Cập nhật lúc','Updated at')} {new Date(data.checked_at).toLocaleString(lang==='vi'?'vi-VN':'en-GB',{timeZone:'Asia/Ho_Chi_Minh'})} · UTC+7</p>}
      </div>
      <button onClick={refresh} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold hover:border-herb">
        <ArrowsClockwise size={18} />{t('Cập nhật','Refresh')}
      </button>
    </div>
    {error&&<p role="alert">{t('Chưa cập nhật được dữ liệu. Số liệu cũ, nếu có, được giữ lại.','Could not refresh data. Last known figures are retained.')} <button onClick={refresh} className="text-chili underline">{t('Thử lại','Retry')}</button></p>}
    {!data&&!error&&<p role="status">{t('Đang tổng hợp…','Loading…')}</p>}
    {data&&<>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          ['confirmations', t('Chờ xác nhận','Awaiting confirmation'), Clock],
          ['transfers', t('Giao dịch cần xem','Transfers to review'), Receipt],
          ['refunds', t('Chờ hoàn tiền','Refunds pending'), ArrowUUpLeft],
          ['aged_refunds', t('Khoản hoàn chờ hơn 48h','Refunds waiting over 48h'), WarningCircle],
        ].map(([key,label,Icon]) => {
          const urgent = totals[key] > 0 && (key === 'aged_refunds' || key === 'transfers')
          return <div key={key} className={`rounded-2xl border bg-surface p-3 sm:p-4 ${urgent ? 'border-chili/40' : 'border-line'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`grid size-10 place-items-center rounded-xl ${urgent ? 'bg-chili/10 text-chili' : 'bg-herb/10 text-herb'}`}><Icon size={22} weight="duotone" /></span>
              <strong className={`text-2xl tabular-nums ${urgent ? 'text-chili' : ''}`}>{totals[key]}</strong>
            </div>
            <p className="mt-3 text-sm font-semibold">{label}</p>
          </div>
        })}
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-6"><h3 className="flex items-center gap-2 text-lg font-bold"><ClipboardText weight="duotone" size={24} className="text-herb" />{t('Việc cần xử lý','Work queue')}</h3><p className="mt-2 text-sm text-ink-muted">{t('Ưu tiên khoản hoàn chờ hơn 48 giờ, sau đó giao dịch bất thường. Mốc 48 giờ là nhắc việc nội bộ, không phải cam kết thời hạn hoàn tiền. Xử lý tại màn hình dịch vụ gốc để kiểm tra lại trạng thái và quyền.','Refunds waiting over 48 hours appear first, then transfer exceptions. The 48-hour marker is an internal reminder, not a refund deadline. Open the source service to recheck state and permissions.')}</p>
        {data.tasks.length===0&&<p className="mt-4">{t('Hiện không có việc chờ xử lý.','No pending tasks.')}</p>}
        <ul className="mt-4 space-y-3">{data.tasks.map(row=><li key={row.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="break-words font-bold">{({confirm:t('Xác nhận đơn','Confirm booking'),refund:t('Hoàn tiền','Refund'),transfer:t('Kiểm tra giao dịch','Review transfer')})[row.kind]} · {row.title}</p><p className="mt-1 break-words text-sm text-ink-muted">{row.code??row.id} · {money(row.amount)}</p><p className="mt-1 text-xs text-ink-muted">{row.since?new Date(row.since).toLocaleString(lang==='vi'?'vi-VN':'en-GB',{timeZone:'Asia/Ho_Chi_Minh'})+' · UTC+7':t('Chưa có mốc bắt đầu chờ','Waiting start time unavailable')}{row.needs_account&&t(' · Thiếu tài khoản nhận hoàn',' · Refund account missing')}</p></div><Link to={row.href} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-chili px-4 text-sm font-semibold text-chili-ink">{t('Mở xử lý','Open')}<ArrowRight /></Link></li>)}</ul>
        {totals.total>data.tasks.length&&<p className="mt-4 text-sm">{t(`Hiển thị ${data.tasks.length}/${totals.total} việc. Xem thêm trong từng mục dịch vụ.`,`Showing ${data.tasks.length}/${totals.total} tasks. See each service for more.`)}</p>}
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <h3 className="flex items-center gap-2 text-lg font-bold"><Wallet weight="duotone" size={24} className="text-herb" />{t('Tiền thu, hoàn và công nợ','Receipts, refunds and partner balances')}</h3>
        <p className="mt-2 text-sm text-ink-muted">{t("Số liệu toàn thời gian. Tiền vào lấy giao dịch SePay đã lưu, loại chuyển sai tài khoản và tiền mô phỏng; không cộng giá niêm yết. QR mô phỏng thu tiền thật vẫn được tính. Đây không phải số dư ngân hàng, doanh thu hay lợi nhuận. Thanh toán trực tiếp cho đối tác không nằm trong tiền SePay.","All-time figures. Receipts use stored SePay transfers, excluding wrong-account and simulated funds, without catalogue prices. Real-money simulated QR payments are included. This is not a bank balance, revenue or profit. Direct partner payments are excluded from SePay receipts.")}</p>
        <dl className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{[
          ['received',t('Tiền vào SePay đã ghi nhận','Recorded SePay receipts')],['exception_receipts',t('Trong đó: tiền cần rà soát','Including receipts requiring review')],
          ['refunded',t('Hoàn tiền đã ghi nhận','Recorded refunds')],['refund_pending',t('Tiền đang chờ hoàn','Refunds payable')],
          ['payout_pending',t('Phải trả đối tác · đã lập kỳ','Partner payable · batched')],['receivable_pending',t('Phải thu đối tác · đã lập kỳ','Partner receivable · batched')],
          ['eligible_payable',t('Đủ điều kiện trả · chưa lập kỳ','Eligible payable · unbatched')],['eligible_receivable',t('Đủ điều kiện thu · chưa lập kỳ','Eligible receivable · unbatched')],
          ['payout_recorded',t('Đã ghi nhận trả đối tác','Recorded partner payouts')],['commission_recorded',t('Hoa hồng trên kỳ đối soát','Commission on settlement batches')],['eligible_commission',t('Hoa hồng dự kiến · chưa lập kỳ','Eligible commission · unbatched')],
        ].map(([key,label])=><div key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper/70 p-3 sm:flex-col sm:items-start"><dt className="text-sm text-ink-muted">{label}</dt><dd className="break-words text-base font-bold tabular-nums text-herb sm:text-lg">{money(finance[key])}</dd></div>)}</dl>
        <p className="mt-4 text-xs text-ink-muted">{t("Hoàn/trả tiền là trạng thái quản trị đã ghi nhận, chưa phải xác nhận giao dịch ra từ ngân hàng. Phải trả và phải thu trình bày riêng, chưa bù trừ. Mỗi lượt xe chỉ cộng một lần; không cộng lại tổng đơn khứ hồi. Máy bay chưa có công nợ hãng hàng không.","Refunds/payouts reflect recorded admin actions, not bank-confirmed outgoing transfers. Payables and receivables are separate and not offset. Bus legs are counted once, without adding the round-trip header. Flights do not create airline liabilities.")}</p>
      </div>
    </>}
    <TripOrderOperations />
  </section>
}
