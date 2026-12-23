import {useEffect,useState} from 'react'
import {cancelBankFlight,getFlightBankPayment,saveFlightRefundAccount,flightMoney} from '../../lib/flights.js'
import {BankFields,HoldPayment} from '../../pages/BusTicket.jsx'
import {busTicketCopy} from '../../lib/busTicketCopy.js'

export default function FlightBankPayment({ticket,left,serverNow,lang,busy,blocked,act,refresh}){
  const t=(vi,en)=>lang==='vi'?vi:en,c={...busTicketCopy[lang],payTitle:t('Quét mã thanh toán thử máy bay','Scan for a test flight payment')}
  const [open,setOpen]=useState(false),[form,setForm]=useState({bank:'',account:'',holder:''})
  const [reviewedToken,setReviewedToken]=useState(null)
  useEffect(()=>{if(open&&reviewedToken!==ticket.state_token)setOpen(false)},[open,reviewedToken,ticket.state_token])
  return <section className="mt-5 space-y-4">
    <aside role="note" className="rounded-2xl border border-lantern/40 bg-lantern/10 p-4 text-sm leading-relaxed"><p className="font-bold">{t('Thanh toán thử bằng tiền thật','Real-money test payment')}</p><p>{t(`Giá minh hoạ ${flightMoney(ticket.total_price)}; mức thanh toán thử chỉ ${flightMoney(ticket.transfer_total)} (1/1.000). Đây không phải vé hàng không thật.`,`Illustrative fare ${flightMoney(ticket.total_price)}; test payment only ${flightMoney(ticket.transfer_total)} (1/1,000). This is not a real airline ticket.`)}</p></aside>
    {ticket.status==='held'&&left>0&&!blocked&&<HoldPayment key={ticket.id} ticket={{...ticket,hold_until:new Date(Date.now()+left*1000).toISOString()}} c={c} onExpired={refresh} paymentLoader={getFlightBankPayment}/>}
    {ticket.payment_status==='paid'&&ticket.refund_status!=='pending'&&<p role="status" className="text-herb">{t(`Đã nhận ${flightMoney(ticket.bank_received)} chuyển khoản thật.`,`Received ${flightMoney(ticket.bank_received)} by real bank transfer.`)}</p>}
    {ticket.refund_status==='pending'&&<div className="rounded-xl border border-lantern/40 p-4"><p role="status">{t(`Đang chờ hoàn ${flightMoney(ticket.refund_amount)}. Chưa xác nhận chuyển tiền hoàn.`,`Refund of ${flightMoney(ticket.refund_amount)} pending. Refund transfer has not been confirmed.`)}</p><form className="mt-3" onSubmit={e=>{e.preventDefault();act(()=>saveFlightRefundAccount(ticket.id,form))}}><BankFields form={form} setForm={setForm} c={c}/><button disabled={busy||blocked} className="mt-3 min-h-11 rounded-full border px-4">{t('Lưu tài khoản nhận hoàn','Save refund account')}</button></form></div>}
    {ticket.refund_status==='completed'&&<p role="status" className="text-herb">{t(`Đã ghi nhận hoàn ${flightMoney(ticket.refund_amount)}.`,`Refund of ${flightMoney(ticket.refund_amount)} recorded.`)}</p>}
    {['held','confirmed'].includes(ticket.status)&&Date.parse(ticket.legs[0].departs_at)>serverNow&&!open&&<button disabled={busy||blocked} onClick={()=>{setReviewedToken(ticket.state_token);setOpen(true)}} className="min-h-11 rounded-full border px-5">{t("Huỷ vé","Cancel ticket")}</button>}
    {open&&['held','confirmed'].includes(ticket.status)&&<form className="rounded-xl border border-line p-4" onSubmit={e=>{e.preventDefault();act(()=>cancelBankFlight(ticket.id,reviewedToken,form))}}><h2 className="font-bold">{t("Huỷ toàn bộ vé mô phỏng này?","Cancel this entire simulated booking?")}</h2><p className="mt-2 text-sm">{t(`Số tiền đã nhận ${flightMoney(ticket.bank_received)}. Khoản hoàn sẽ chờ quản trị xử lý; không hoàn giả lập tự động.`,`Received ${flightMoney(ticket.bank_received)}. Any refund requires administrator processing.`)}</p>{ticket.bank_received>0&&<div className="mt-3"><BankFields form={form} setForm={setForm} c={c}/></div>}<div className="mt-4 flex flex-wrap gap-3"><button disabled={busy||blocked} className="min-h-11 rounded-full bg-chili px-5 text-chili-ink">{t("Xác nhận huỷ mô phỏng","Confirm simulated cancellation")}</button><button type="button" onClick={()=>setOpen(false)} className="min-h-11 rounded-full border px-5">{t('Giữ vé','Keep ticket')}</button></div></form>}
  </section>
}
