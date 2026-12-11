import { useBusResource } from '../../hooks/useBusResource.js'
import { useCallback, useRef, useState } from 'react'
import { Check, X } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { SimulationBadge } from '../bus/BusSimulationNotice.jsx'
import { BusApplicationDetails } from '../bus/BusPartnerApplication.jsx'
import Spinner from '../ui/Spinner.jsx'
import { useToast } from '../ui/Toast.jsx'
import { useInputDialog } from '../ui/useInputDialog.jsx'
import { BUTTON } from '../ui/buttonStyles.js'
import {
  adminBusOperators, adminBusRefunds, adminBusRoundtripRefunds, adminCompleteBusRoundtripRefund, adminBusSettlementCandidates, adminBusSettlements, adminCompleteBusRefund,
  adminCreateBusSettlement, adminMarkBusSettlementPaid, adminSetBusOperator, busDate, busError, busMoney, busTime, refreshSimulatedBuses,
} from '../../lib/bus.js'

const STATUS = { pending: ['Chờ duyệt', 'Pending'], approved: ['Đã duyệt', 'Approved'], rejected: ['Từ chối', 'Rejected'], suspended: ['Tạm khoá', 'Suspended'] }
const card = 'rounded-2xl border border-line bg-surface p-5'
const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)

/** Bus operators for an admin: approve or suspend them, settle their tickets, and pay refunds owed to travellers. */
export default function AdminBus({ t, lang }) {
  const toast = useToast()
  const [dialog, ask] = useInputDialog(t)
  const [refreshing, setRefreshing] = useState(false)
  const [applicationId, setApplicationId] = useState(null)
  const refunding = useRef(false)
  const fetchData = useCallback(async () => {
    const [operators,candidates,settlements,refunds,roundtripRefunds] = await Promise.all([adminBusOperators(),adminBusSettlementCandidates(),adminBusSettlements(),adminBusRefunds(),adminBusRoundtripRefunds()])
    return {operators,candidates,settlements,refunds,roundtripRefunds}
  },[])
  const {data,error,refresh:load} = useBusResource(fetchData,10000)
  const loadError = error ? busError(error,lang) : null
  async function run(fn) { try { await fn(); await load() } catch (error) { toast.error(busError(error, lang)); load() } }
  async function refreshSimulation() {
    setRefreshing(true)
    try {
      const result = await refreshSimulatedBuses()
      toast.success(t(`Đã cập nhật ${result.operators} nhà xe, ${result.routes} tuyến, ${result.upcoming} chuyến giả lập.`, `Updated ${result.operators} operators, ${result.routes} routes and ${result.upcoming} simulated departures.`))
      load()
    } catch (error) { toast.error(busError(error, lang)) }
    finally { setRefreshing(false) }
  }

  async function review(o, status) {
    const note = status === 'approved' ? '' : await ask({ title: t('Lý do (gửi cho nhà xe)', 'Reason (sent to the operator)'), minLength: 3 })
    if (note === null) return
    run(() => adminSetBusOperator(o.id, status, note ?? ''))
  }
  async function commission(o) {
    const value = await ask({ title: t('Hoa hồng (%)', 'Commission (%)'), initial: String(o.commission_pct) })
    if (value === null) return
    run(() => adminSetBusOperator(o.id, o.status, o.review_note ?? '', Number(value)))
  }
  async function paid(s) {
    const ref = await ask({ title: t('Mã giao dịch chuyển khoản', 'Transfer reference'), minLength: 3 })
    if (ref) run(() => adminMarkBusSettlementPaid(s.id, ref))
  }
  async function refunded(k) {
    if (refunding.current) return
    refunding.current=true
    try {
      const ref=await ask({ title:t(`Đã hoàn ${busMoney(k.refund_amount)}? Nhập mã giao dịch`, `Refunded ${busMoney(k.refund_amount)}? Enter the reference`), minLength:3 })
      if(ref) await run(()=>(k.grouped ? adminCompleteBusRoundtripRefund : adminCompleteBusRefund)(k.id,ref,k.refund_token))
    } finally {refunding.current=false}
  }

  if (loadError && !data) return <div role="alert" className={card}><p>{loadError}</p><button type="button" onClick={load} className={`${BUTTON} mt-3`}>{t('Thử lại', 'Retry')}</button></div>
  if (!data) return <Spinner label="…" />
  const L = (pair) => pair?.[lang === 'vi' ? 0 : 1]
  return (
    <div className="space-y-6">
      {loadError && <div role="alert" className={card}><p>{loadError}</p><button type="button" onClick={load} className={BUTTON}>{t('Thử lại','Retry')}</button></div>}
      <section className={`${card} border-lantern/40`}>
        <h2 className="text-xl font-bold">{t('Hệ sinh thái nhà xe giả lập FoodTrip', 'FoodTrip simulated bus ecosystem')}</h2>
        <p className="mt-2 text-sm text-ink-muted">{t('Lịch chạy được tự bổ sung hằng ngày cho 30 ngày tới. Vé lưu trong database, không thu tiền thật và không tham gia đối soát. Tạm khoá nhà xe hoặc ngừng xuất bản tuyến để dừng nhận vé thử.', 'Departures are replenished daily for the next 30 days. Tickets persist in the database, with no real payments or settlements. Suspend an operator or unpublish a route to stop test bookings.')}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" disabled={refreshing} onClick={refreshSimulation} className={BUTTON}>{refreshing ? '…' : t('Bổ sung lịch chạy giả lập', 'Refresh simulated departures')}</button>
          <Link to="/partner/bus" className={BUTTON}>{t('Quản lý xe, tuyến và lịch chạy', 'Manage coaches, routes and schedules')}</Link>
          <Link to="/bus" className={BUTTON}>{t('Thử đặt vé', 'Try booking')}</Link>
        </div>
      </section>
      <section className={card}>
        <h2 className="mb-3 text-xl font-bold">{t('Nhà xe', 'Bus operators')}</h2>
        {data.operators.length === 0 ? <p className="text-ink-muted">{t('Chưa có hồ sơ nhà xe.', 'No operators yet.')}</p> : (
          <ul className="grid gap-3">
            {data.operators.map((o) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-line pt-3">
                <div>
                  <p className="font-bold">{o.name} <span className="font-utility text-2xs font-semibold text-ink-muted">· {L(STATUS[o.status])}</span></p>
                  {o.is_simulated && <SimulationBadge lang={lang} />}
                  <p className="text-sm text-ink-muted">{o.is_simulated ? t('Do FoodTrip quản lý · Không có xe đón khách', 'Managed by FoodTrip · No passenger transport') : <>{o.applicant_email} · {o.phone} · {o.address}{o.license_no ? ` · GP ${o.license_no}` : ''}</>}</p>
                  <p className="text-sm text-ink-muted">{t('Hoa hồng', 'Commission')} {o.commission_pct}% · {o.routes} {t('tuyến', 'routes')} · {o.upcoming} {t('chuyến sắp chạy', 'upcoming')}{o.review_note ? ` · ${o.review_note}` : ''}</p>
                  {!o.is_simulated && <><button type="button" className="mt-2 text-sm text-chili underline" onClick={() => setApplicationId(applicationId === o.id ? null : o.id)}>{applicationId === o.id ? t('Đóng hồ sơ', 'Close application') : t('Xem hồ sơ & lịch sử xét duyệt', 'View application & review history')}</button>{applicationId === o.id && <BusApplicationDetails key={o.id + o.status} operatorId={o.id} lang={lang} />}</>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {o.status !== 'approved' && <button type="button" className={BUTTON} onClick={() => review(o, 'approved')}><Check size={14} /> {o.status === 'suspended' ? t('Mở lại', 'Restore') : t('Duyệt', 'Approve')}</button>}
                  {o.status === 'pending' && <button type="button" className={BUTTON} onClick={() => review(o, 'rejected')}><X size={14} /> {t('Từ chối', 'Reject')}</button>}
                  {o.status === 'approved' && <button type="button" className={BUTTON} onClick={() => review(o, 'suspended')}>{t('Tạm khoá', 'Suspend')}</button>}
                  {!o.is_simulated && <button type="button" className={BUTTON} onClick={() => commission(o)}>{t('Hoa hồng', 'Commission')}</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-3 text-xl font-bold">{t('Đối soát vé xe', 'Bus settlements')}</h2>
        {data.candidates.length === 0 && <p className="text-ink-muted">{t('Không có vé chờ đối soát.', 'Nothing to settle.')}</p>}
        <ul className="grid gap-2">
          {data.candidates.map((c) => (
            <li key={c.operator_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-2 text-sm">
              <span><b>{c.name}</b> · {c.count} {t('vé', 'tickets')} · {busMoney(c.gross)} · {t('đã thu', 'collected')} {busMoney(c.paid)} · {t('hoa hồng', 'commission')} {busMoney(c.commission)} · <b>{c.net >= 0 ? t(`trả nhà xe ${busMoney(c.net)}`, `pay ${busMoney(c.net)}`) : t(`nhà xe nợ ${busMoney(-c.net)}`, `owes ${busMoney(-c.net)}`)}</b></span>
              <button type="button" className={BUTTON} onClick={() => run(() => adminCreateBusSettlement(c.operator_id, today()))}>{t('Chốt kỳ', 'Create settlement')}</button>
            </li>
          ))}
        </ul>
        {data.settlements.length > 0 && (
          <ul className="mt-4 grid gap-2">
            {data.settlements.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-2 text-sm">
                <span><b>{s.operator_name}</b> · {t('đến', 'until')} {s.period_end} · {s.item_count} {t('vé', 'tickets')} · {busMoney(s.net)}{s.bank?.account_number ? ` · ${s.bank.bank_name} ${s.bank.account_number} ${s.bank.account_holder}` : ''}</span>
                {s.status === 'pending' ? <button type="button" className={BUTTON} onClick={() => paid(s)}>{t('Đã thanh toán', 'Mark paid')}</button> : <span className="text-ink-muted">{t('Đã thanh toán', 'Paid')} · {s.reference}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-3 text-xl font-bold">{t('Hoàn tiền vé xe', 'Bus refunds')}</h2>
        {data.roundtripRefunds.map(k => <div key={k.id} className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3 text-sm"><span><b>{busMoney(k.refund_amount)}</b> · {t('Khứ hồi', 'Round trip')} · {k.passenger_name} · {k.payment_code} · {k.account_ready ? `${k.bank} ${k.account} ${k.holder}` : t('Cần cập nhật tài khoản hoàn chung', 'Common refund account needed')}</span><button type="button" className={BUTTON} disabled={Boolean(loadError) || !k.account_ready} onClick={() => refunded({ ...k, grouped:true })}>{t('Đã hoàn cả đơn', 'Order refunded')}</button></div>)}
        {data.refunds.length === 0 && data.roundtripRefunds.length === 0 ? <p className="text-ink-muted">{t('Không có vé chờ hoàn.', 'No refunds owed.')}</p> : (
          <ul className="grid gap-2">
            {data.refunds.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-2 text-sm">
                <span><b>{busMoney(k.refund_amount)}</b> · {k.passenger_name} · {k.payment_code} · {k.trip.route.from_name} → {k.trip.route.to_name} {busTime(k.trip.departs_at, lang)} {busDate(k.trip.departs_at, lang)} · {k.account ? `${k.bank} ${k.account} ${k.holder}` : t('chưa có tài khoản', 'no account yet')}</span>
                <button type="button" className={BUTTON} disabled={Boolean(loadError) || !k.account} onClick={() => refunded(k)}>{t('Đã hoàn', 'Refunded')}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {dialog}
    </div>
  )
}
