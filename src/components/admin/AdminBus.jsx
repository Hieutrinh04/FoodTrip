import { Balance, BankLine, MoneyFields, financeRow, financeButton, financeFooter } from './Finance.jsx'
import { ServiceList, serviceRow, serviceActions, serviceTitle } from './ServiceList.jsx'
import { useBusResource } from '../../hooks/useBusResource.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bus, Check, X } from '@phosphor-icons/react'
import { Link, useLocation } from 'react-router-dom'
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
const card = 'rounded-2xl border border-line bg-surface p-4 sm:p-5'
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
  const { hash } = useLocation()
  const ready = Boolean(data)
  useEffect(() => {
    if (ready && hash === '#bus-finance') document.getElementById('bus-finance')?.scrollIntoView()
  }, [hash, ready])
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
      <section className={card}>
        <h2 className="mb-4 flex items-center gap-2 border-b border-line pb-4 text-lg font-bold">{t('Nhà xe', 'Bus operators')}<span className="rounded-full bg-herb/10 px-2.5 py-1 text-xs text-herb">{data.operators.length}</span></h2>
        {data.operators.length === 0 ? <p className="text-ink-muted">{t('Chưa có hồ sơ nhà xe.', 'No operators yet.')}</p> : (
          <ServiceList items={data.operators} t={t} placeholder={t('Tìm nhà xe, email, SĐT', 'Find operator, email or phone')}
            fields={o => [o.name, o.applicant_email, o.phone, o.address]}
            statuses={Object.entries(STATUS).map(([id, names]) => ({ id, label: L(names), matches: o => o.status === id }))}>
            {o => (
              <li key={o.id} className={serviceRow}>
                <div className="space-y-2">
                  <div className={serviceTitle}>
                    <Bus className="shrink-0 text-herb" size={22} weight="duotone" />
                    <h3>{o.name}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${o.status === 'approved' ? 'bg-herb/10 text-herb' : o.status === 'pending' ? 'bg-lantern/15 text-lantern' : 'bg-chili/10 text-chili'}`}>{L(STATUS[o.status])}</span>
                  </div>
                  {o.is_simulated && <SimulationBadge lang={lang} />}
                  <p className="text-sm text-ink-muted">{o.is_simulated ? t('Do FoodTrip quản lý · Không có xe đón khách', 'Managed by FoodTrip · No passenger transport') : <>{o.applicant_email} · {o.phone} · {o.address}{o.license_no ? ` · GP ${o.license_no}` : ''}</>}</p>
                  <p className="text-sm text-ink-muted">{t('Hoa hồng', 'Commission')} {o.commission_pct}% · {o.routes} {t('tuyến', 'routes')} · {o.upcoming} {t('chuyến sắp chạy', 'upcoming')}{o.review_note ? ` · ${o.review_note}` : ''}</p>
                  {!o.is_simulated && <><button type="button" aria-expanded={applicationId === o.id} className="min-h-11 text-left text-sm font-semibold text-chili underline" onClick={() => setApplicationId(applicationId === o.id ? null : o.id)}>{applicationId === o.id ? t('Đóng hồ sơ', 'Close application') : t('Xem hồ sơ & lịch sử xét duyệt', 'View application & review history')}</button>{applicationId === o.id && <BusApplicationDetails key={o.id + o.status} operatorId={o.id} lang={lang} />}</>}
                </div>
                <div className={serviceActions}>
                  {o.status !== 'approved' && <button type="button" className={BUTTON} onClick={() => review(o, 'approved')}><Check size={14} /> {o.status === 'suspended' ? t('Mở lại', 'Restore') : t('Duyệt', 'Approve')}</button>}
                  {o.status === 'pending' && <button type="button" className={BUTTON} onClick={() => review(o, 'rejected')}><X size={14} /> {t('Từ chối', 'Reject')}</button>}
                  {o.status === 'approved' && <button type="button" className={BUTTON} onClick={() => review(o, 'suspended')}>{t('Tạm khoá', 'Suspend')}</button>}
                  {!o.is_simulated && <button type="button" className={BUTTON} onClick={() => commission(o)}>{t('Hoa hồng', 'Commission')}</button>}
                </div>
              </li>
            )}
          </ServiceList>
        )}
      </section>

      <section id="bus-finance" className={card + ' scroll-mt-20'}>
        <h2 className="mb-4 border-b border-line pb-4 text-lg font-bold">{t('Đối soát vé xe', 'Bus settlements')}</h2>
        {data.candidates.length === 0 && <p className="text-ink-muted">{t('Không có vé chờ đối soát.', 'Nothing to settle.')}</p>}
        <ul className="grid gap-2">
          {data.candidates.map((c) => (
            <li key={c.operator_id} className={financeRow}>
              <h3 className="font-bold">{c.name} · {c.count} {t('vé', 'tickets')}</h3>
              <MoneyFields items={[
                [t('Giá trị vé', 'Ticket total'), busMoney(c.gross)],
                [t('Đã thu', 'Collected'), busMoney(c.paid)],
                [t('Hoa hồng', 'Commission'), busMoney(c.commission)],
              ]} />
              <div className={financeFooter}>
                <Balance net={c.net} t={t} money={busMoney} />
                <button type="button" disabled={Boolean(loadError)} className={financeButton} onClick={() => run(() => adminCreateBusSettlement(c.operator_id, today()))}>{t('Chốt kỳ', 'Create settlement')}</button>
              </div>
            </li>
          ))}
        </ul>
        {data.settlements.length > 0 && (
          <ul className="mt-4 grid gap-2">
            {data.settlements.map((s) => (
              <li key={s.id} className={financeRow}>
                <h3 className="font-bold">{s.operator_name}</h3>
                <p className="text-ink-muted">{t('Đến', 'Until')} {s.period_end} · {s.item_count} {t('vé', 'tickets')}</p>
                {s.bank?.account_number && <BankLine account={[s.bank.bank_name, s.bank.account_number, s.bank.account_holder].join(' · ')} />}
                <div className={financeFooter}>
                  <Balance net={s.net} t={t} money={busMoney} />
                  {s.status === 'pending' ? <button type="button" className={financeButton} disabled={Boolean(loadError)} onClick={() => paid(s)}>{s.net >= 0 ? t('Xác nhận đã chuyển', 'Record payment') : t('Xác nhận đã thu', 'Record receipt')}</button> : <span className="font-semibold text-herb">{t('Đã thanh toán', 'Paid')} · {s.reference}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-4 border-b border-line pb-4 text-lg font-bold">{t('Hoàn tiền vé xe', 'Bus refunds')}</h2>
        {!data.refunds.length && !data.roundtripRefunds.length && <p className="text-ink-muted">{t('Không có vé chờ hoàn.', 'No refunds owed.')}</p>}
        <ul className="grid gap-3">
          {[...data.roundtripRefunds.map(k => ({ ...k, grouped: true })), ...data.refunds].map(k => {
            const hasAccount = k.grouped ? k.account_ready : k.account
            return <li key={`${k.grouped ? 'round' : 'single'}-${k.id}`} className={financeRow}>
              <p className="font-bold"><strong className="text-lg tabular-nums text-chili">{busMoney(k.refund_amount)}</strong> · {k.passenger_name}</p>
              <p className="mt-1 text-ink-muted">{k.payment_code} · {k.grouped ? t('Khứ hồi', 'Round trip') : `${k.trip.route.from_name} → ${k.trip.route.to_name} · ${busTime(k.trip.departs_at, lang)} ${busDate(k.trip.departs_at, lang)}`}</p>
              <BankLine account={hasAccount && [k.bank, k.account, k.holder].join(' · ')} missing={t('Thiếu tài khoản nhận hoàn', 'Missing refund account')} />
              <div className={financeFooter}>
                <span className="text-ink-muted">{t('Xác nhận sau khi chuyển tiền.', 'Confirm after sending funds.')}</span>
                <button type="button" className={financeButton} disabled={Boolean(loadError) || !hasAccount} onClick={() => refunded(k)}>
                  {k.grouped ? t('Đã hoàn cả đơn', 'Order refunded') : t('Đã hoàn', 'Refunded')}
                </button>
              </div>
            </li>
          })}
        </ul>
      </section>
      <section className={`${card} border-lantern/40`}>
        <h2 className="text-xl font-bold">{t('Lịch chạy mô phỏng', 'Simulated departures')}</h2>
        <p className="mt-2 text-sm text-ink-muted">{t('Lịch chạy được tự bổ sung hằng ngày cho 30 ngày tới. Chuyến mô phỏng không có xe đón khách. Hãy kiểm tra số tiền trên đơn vì mã QR có thể chuyển tiền thật. Tạm khoá nhà xe hoặc ngừng xuất bản tuyến để dừng nhận vé thử.', 'Departures are replenished daily for the next 30 days. Simulated trips do not provide passenger transport. Check the order amount as QR payments can transfer real money. Suspend an operator or unpublish a route to stop test bookings.')}</p>
        <div className="mt-4 flex flex-wrap gap-3 [&_a]:min-h-11 [&_button]:min-h-11">
          <button type="button" disabled={refreshing} onClick={refreshSimulation} className={BUTTON}>{refreshing ? '…' : t('Bổ sung lịch chạy giả lập', 'Refresh simulated departures')}</button>
          <Link to="/partner/bus" className={BUTTON}>{t('Quản lý xe, tuyến và lịch chạy', 'Manage coaches, routes and schedules')}</Link>
          <Link to="/bus" className={BUTTON}>{t('Thử đặt vé', 'Try booking')}</Link>
        </div>
      </section>
      {dialog}
    </div>
  )
}
