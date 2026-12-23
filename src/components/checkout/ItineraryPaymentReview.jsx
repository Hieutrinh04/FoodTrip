import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import ItineraryTicket from '../ticket/ItineraryTicket.jsx'
import { useAuth } from '../../auth/AuthContext.jsx'
import { draftPrefix, sessionDrafts } from '../../lib/sessionDrafts.js'

export default function ItineraryPaymentReview({plan,required=false,confirmed=false,onConfirm,onRevoke,canEdit=true,lang='vi',children,rows=[]}){
 const {user}=useAuth(),location=useLocation(),[error,setError]=useState('')
 const t=(vi,en)=>lang==='vi'?vi:en
 const ready=!!plan||(!required&&rows.length>0)
 async function exportExcel(){
  try{
   const module=await import('../../lib/exportItinerary.js')
   if(plan)module.exportItineraryToExcel({...plan,services:rows,lang})
   else module.exportServiceItineraryToExcel(rows,lang)
  }catch{setError(t('Chưa xuất được tệp. Bạn thử lại hoặc dùng In / Lưu PDF.','Could not export. Retry or use Print / Save PDF.'))}
 }
 return <section aria-label={t('Xem lịch trình trước khi thanh toán','Review itinerary before payment')} className="my-5 min-w-0 rounded-2xl border border-line bg-surface p-3 sm:p-5">
  <h2 className="text-xl font-bold">{t('Xem lịch trình trước khi thanh toán','Review your itinerary before payment')}</h2>
  {confirmed?<div className="no-print mt-3 flex flex-wrap items-center gap-3"><p className="text-sm text-herb">{t('Bạn đã kiểm tra lịch trình. Có thể tiếp tục thanh toán bên dưới.','Itinerary reviewed. You can proceed to payment below.')}</p><button type="button" onClick={onRevoke} className="min-h-11 font-semibold text-chili underline">{t('Xem lại lịch trình','Review again')}</button></div>:<>
   <p className="mt-2 text-sm text-ink-muted">{t('Kiểm tra các ngày, địa điểm và dịch vụ. Bạn có thể xuất lịch trình để xem trước, rồi mới xác nhận thanh toán.','Check dates, places and services. Export the itinerary to review it before confirming payment.')}</p>
   {plan?<div className="mt-5"><ItineraryTicket {...plan} savedView animate="mount" editable={false}/></div>:required?<p role="status" className="mt-4 rounded-xl bg-paper-2 p-4 text-sm">{t('Lịch trình của bạn chưa tạo xong. Hoàn tất và xem lịch trình trước khi mở thanh toán. Các lựa chọn dịch vụ vẫn được giữ.','Your itinerary is not ready. Finish and review it before opening payment. Your service selections are preserved.')}</p>:null}
   <div className="mt-4">{children}</div>
   <div className="no-print mt-4 grid gap-2 sm:flex sm:flex-wrap sm:gap-3 [&>*]:justify-center [&>*]:text-sm">
    {canEdit&&<Link to="/plan" onClick={()=>sessionDrafts.write(draftPrefix(user?.id,'planner:paymentReturn'),location.pathname+location.search)} className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 py-2 font-semibold text-chili">{t(plan?'Chỉnh sửa lịch trình':'Hoàn tất lịch trình',plan?'Edit itinerary':'Finish itinerary')}</Link>}
    {ready&&<><button type="button" onClick={exportExcel} className="min-h-11 w-full rounded-full border border-line-strong px-4 py-2 text-sm font-semibold sm:w-auto">{t('Xuất lịch trình Excel','Export itinerary Excel')}</button><button type="button" onClick={()=>window.print()} className="min-h-11 w-full rounded-full border border-line-strong px-4 py-2 text-sm font-semibold sm:w-auto">{t('In / Lưu lịch trình PDF','Print / Save itinerary PDF')}</button></>}
   </div>
   {error&&<p role="alert" className="mt-2 text-sm text-chili">{error}</p>}
   <button type="button" disabled={!ready} onClick={()=>{
    const key=draftPrefix(user?.id,'planner:paymentReturn')
    if(sessionDrafts.read(key)===location.pathname+location.search)sessionDrafts.removeKeys([key])
    onConfirm()
   }} className="no-print mt-4 min-h-11 w-full sm:w-auto rounded-full bg-chili px-5 py-2.5 font-semibold text-chili-ink disabled:opacity-50">{t('Tôi đã xem lịch trình, tiếp tục','I reviewed the itinerary, continue')}</button>
  </>}
 </section>
}
