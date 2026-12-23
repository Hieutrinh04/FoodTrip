import {serviceDisplayName} from '../lib/serviceDisplayName.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { useBusResource } from '../hooks/useBusResource.js'
import { busTicketCopy } from '../lib/busTicketCopy.js'
import { BankFields, HoldPayment } from './BusTicket.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import BusSimulationNotice from '../components/bus/BusSimulationNotice.jsx'
import BusDemoTransferNotice from '../components/bus/BusDemoTransferNotice.jsx'
import { TICKET_STATUS, busDate, busTime, busMoney, busError, getBusRoundtrip, getBusRoundtripPayment, confirmSimulatedRoundtrip, busRoundtripQuote, cancelBusRoundtrip, setBusRoundtripRefundAccount } from '../lib/bus.js'

export default function BusRoundtripTicket() {
  const { orderId } = useParams(), { user } = useAuth()
  return <Order key={`${user?.id}:${orderId}`} id={orderId} />
}
function Order({ id }) {
  const { lang } = useLanguage(), t = (vi,en) => lang === 'vi' ? vi : en
  const c = { ...busTicketCopy[lang], payTitle:t('Một mã QR cho cả hai lượt','One QR for both legs') }
  const fetchOrder = useCallback(() => getBusRoundtrip(id),[id])
  const [pollMs,setPollMs] = useState(4000)
  const { data:g, error, refresh, commit } = useBusResource(fetchOrder,pollMs)
  useEffect(()=>{setPollMs(!g || g.status==='held' ? 4000 : ['confirmed','partial'].includes(g.status) || g.payment_status==='refund_pending' ? 10000 : 0)},[g])
  const [busy,setBusy] = useState(false), [failure,setFailure] = useState(null), [open,setOpen] = useState(false)
  const [editRefund,setEditRefund] = useState(false)
  const [form,setForm] = useState({ reason:'',bank:'',account:'',holder:'' })
  const locked = useRef(false)
  async function run(action) {
    if (locked.current) return
    locked.current=true; setBusy(true); setFailure(null)
    try { commit(await action()); setOpen(false);setEditRefund(false) }
    catch(e) { setFailure(busError(e,lang)); refresh() }
    finally { locked.current=false; setBusy(false) }
  }
  return <div className="service-page max-w-[920px]">
    <Link to="/bookings#bus" className="font-semibold text-chili">← {c.back}</Link>
    <h1 className="mt-5 text-3xl font-bold">{t('Vé xe khứ hồi','Round-trip bus tickets')}</h1>
    {error && <p role="alert" className="mt-4">{c.loadError} <button onClick={refresh} className="text-chili underline">{c.retry}</button></p>}
    {!g && !error && <Spinner label="…" />}
    {g && <>
      {g.is_simulated && <BusSimulationNotice lang={lang} />}
      <BusDemoTransferNotice ticket={g} lang={lang} />
      <div data-testid="bus-roundtrip-order" className="mt-5 rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{t('Mã đơn chung','Order reference')}: <span className="font-utility">{g.payment_code}</span></p><span>{TICKET_STATUS[g.status]?.[lang] ?? g.status}</span></div>
        <p className="mt-2 text-sm text-ink-muted">{t('Một lần thanh toán xác nhận cả hai lượt. Khi huỷ, tiền hoàn được tính riêng theo điều kiện từng chuyến và gộp vào một yêu cầu hoàn.','One payment confirms both legs. Cancellation refunds follow each departure’s policy and are combined into one request.')}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">{g.tickets.map((k,i) => <article key={k.id} className="min-w-0 rounded-xl border border-line p-4" aria-label={i===0?t('Vé lượt đi','Outbound ticket'):t('Vé lượt về','Return ticket')}>
          <h2 className="font-bold">{i===0?t('Lượt đi','Outbound'):t('Lượt về','Return')} · {k.trip.route.from_name} → {k.trip.route.to_name}</h2>
          <p className="mt-2">{busDate(k.trip.departs_at,lang)} · {busTime(k.trip.departs_at,lang)} → {busTime(k.trip.arrives_at,lang)}</p>
          <p className="text-sm text-ink-muted">{serviceDisplayName(k.trip.operator.name,lang)} · {serviceDisplayName(k.trip.vehicle.name,lang)}</p>
          <p className="mt-2 font-semibold">{c.seats}: {k.seats.join(', ')} · {busMoney(k.total_price)}</p>
          <p className="text-sm">{k.passenger_name} · {k.phone}</p>
          <p className="mt-2 text-sm">{c.pickup}: {serviceDisplayName(k.trip.route.pickup,lang)}<br />{c.dropoff}: {serviceDisplayName(k.trip.route.dropoff,lang)}</p>
          <p className="mt-2 text-sm font-semibold">{TICKET_STATUS[k.status]?.[lang]}{k.payment_status==='paid' ? ` · ${t('Đã thanh toán','Paid')}` : k.payment_status==='refunded' ? ` · ${c.refunded(busMoney(k.refund_amount))}` : k.payment_status==='refund_pending' ? ` · ${c.refundPending(busMoney(k.refund_amount))}` : ''}</p>
        </article>)}</div>
        <p className="mt-4 flex flex-wrap justify-between gap-2 border-t border-line pt-4 text-xl font-bold"><span>{t('Tổng hai lượt','Both legs total')}</span><span className="text-chili">{busMoney(g.total_price)}</span></p>
        {g.payment_status==='paid' && <p role="status" className="mt-3 font-semibold text-herb">{g.is_simulated ? t('Đã xác nhận thanh toán giả lập cho hai lượt','Simulated payment confirmed for both legs') : t('Đã thanh toán chung cho hai lượt','Both legs paid together')}</p>}
        {g.payment_status==='refund_pending' && <p role="status" className="mt-3">{c.refundPending(busMoney(g.tickets.filter(k=>k.payment_status==='refund_pending').reduce((n,k)=>n+Number(k.refund_amount),0)))}</p>}
        {g.tickets.some(k=>k.payment_status==='refunded') && <p role="status" className="mt-3">{c.refunded(busMoney(g.tickets.filter(k=>k.payment_status==='refunded').reduce((n,k)=>n+Number(k.refund_amount),0)))}</p>}
        {g.status==='partial' && <p role="status" className="mt-3 text-sm">{t('Một lượt đã thay đổi. Xem trạng thái từng vé; không chuyển tiền cho đơn này.','One leg changed. Review each ticket; do not transfer money for this order.')}</p>}
      </div>
      {failure && <p role="alert" className="mt-4 text-chili">{failure}</p>}
      {!error && g.status==='held' && (g.is_simulated ? <button disabled={busy || Date.parse(g.hold_until)<=Date.now()} onClick={()=>run(()=>confirmSimulatedRoundtrip(g.id))} className="mt-5 min-h-11 rounded-full bg-chili px-5 py-3 font-semibold text-chili-ink disabled:opacity-50">{t('Xác nhận thanh toán giả lập hai lượt','Confirm simulated payment for both legs')}</button> : <HoldPayment ticket={g} c={c} onExpired={refresh} paymentLoader={getBusRoundtripPayment} />)}
      {g.payment_status==='refund_pending' && (!g.refund_account_set || editRefund) && <form className="mt-5 rounded-xl border border-line p-5" onSubmit={e=>{e.preventDefault();run(()=>setBusRoundtripRefundAccount(g.id,form))}}><h2 className="mb-3 font-bold">{c.needAccount}</h2><BankFields form={form} setForm={setForm} c={c} /><button disabled={busy} className="mt-4 min-h-11 rounded-full bg-chili px-5 py-2 font-semibold text-chili-ink">{c.save}</button></form>}
      {g.payment_status==='refund_pending' && g.refund_account_set && !editRefund && <button type="button" disabled={busy} onClick={()=>setEditRefund(true)} className="mt-4 min-h-11 rounded-full border border-line px-5 py-2 font-semibold">{t('Thay đổi tài khoản nhận hoàn','Change refund account')}</button>}
      {g.tickets.some(k=>['held','confirmed'].includes(k.status) && Date.parse(k.trip.departs_at)>Date.now()) && (!open ? <button disabled={busy} onClick={()=>setOpen(true)} className="mt-5 min-h-11 rounded-full border border-line-strong px-5 py-2.5 font-semibold">{t('Huỷ đơn khứ hồi','Cancel round-trip order')}</button> : <CancelForm key={g.tickets.map(k=>`${k.status}:${k.payment_status}`).join(':')} g={g} c={c} t={t} busy={busy} form={form} setForm={setForm} run={run} close={()=>setOpen(false)} />)}
      {['expired','cancelled'].includes(g.status) && <Link to="/tickets?type=bus" className="mt-5 inline-flex min-h-11 items-center font-semibold text-chili underline">{t('Tìm chuyến khác','Find another departure')}</Link>}
    </>}
  </div>
}
function CancelForm({ g,c,t,busy,form,setForm,run,close }) {
  const loader = useCallback(()=>busRoundtripQuote(g.id),[g.id])
  const { data:quote,error,refresh } = useBusResource(loader,10000)
  return <form className="mt-5 rounded-2xl border border-chili/30 bg-surface p-5" onSubmit={e=>{e.preventDefault(); if(quote?.cancellable && !error) run(async()=>{try { return await cancelBusRoundtrip(g.id,form,quote.quote_token) } catch(e) { refresh(); throw e }})}}>
    <h2 className="font-bold">{t('Huỷ các lượt còn đủ điều kiện?','Cancel eligible legs?')}</h2>
    {error && <p role="alert">{c.quoteError} <button type="button" onClick={refresh} className="underline">{c.retry}</button></p>}
    {!quote && !error && <Spinner label="…" />}
    {quote && <p className="my-3 text-sm">{!quote.cancellable ? quote.reason==='payment-in-progress'?t(busError({message:quote.reason},'vi'),busError({message:quote.reason},'en')):c.cannotCancel : `${t('Số lượt có thể huỷ','Eligible legs')}: ${quote.ticket_ids.length}. ${g.is_simulated ? t('Hoàn tiền giả lập tự động, không có giao dịch ngân hàng.','Eligible simulated refunds are automatic; no bank transfer.') : `${t('Tổng tiền hoàn','Total refund')}: ${busMoney(quote.refund)}. ${t('Lượt đã khởi hành hoặc lên xe sẽ được giữ nguyên.','Departed or boarded legs remain unchanged.')}`}`}</p>}
    <label className="mt-3 block text-sm">{c.reason}<input maxLength={500} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})} className="mt-1 block min-h-11 w-full rounded-xl border border-line bg-paper px-3" /></label>
    {quote?.refund>0 && !g.is_simulated && <div className="mt-3"><BankFields form={form} setForm={setForm} c={c} /></div>}
    <div className="mt-4 flex flex-wrap gap-3"><button disabled={busy || !quote?.cancellable || !!error} className="min-h-11 rounded-full bg-chili px-5 py-2 font-semibold text-chili-ink disabled:opacity-50">{c.confirmCancel}</button><button type="button" disabled={busy} onClick={close} className="min-h-11 rounded-full border border-line px-5 py-2">{c.keep}</button></div>
  </form>
}
