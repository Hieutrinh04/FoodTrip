import { ServiceIcon } from '../components/booking/BookingList.jsx'
import { ArrowLeft, CaretRight, ShoppingBag, Receipt, PencilSimple, Trash, UserCircle } from '@phosphor-icons/react'
import { personalPage, PersonalHeader } from '../components/account/PersonalPage.jsx'
import PaymentItineraryGate from '../components/checkout/PaymentItineraryGate.jsx'
import {usePaymentItinerary} from '../hooks/usePaymentItinerary.js'
import {displaySummary, serviceDisplayName} from '../lib/serviceDisplayName.js'
import BookingProgress from '../components/booking/BookingProgress.jsx'
import {tripHoldLeft,tripServiceLabel,tripOrderLabel} from '../lib/tripOrderView.js'
import {useCallback,useEffect,useRef,useState} from 'react'
import {Link,useNavigate,useParams} from 'react-router-dom'
import {useTripCart} from '../components/checkout/tripCartStore.js'
import {useLanguage} from '../i18n/LanguageContext.jsx'
import {useAuth} from '../auth/AuthContext.jsx'
import {useSessionDraftState,useDraftRequestKey} from '../hooks/useSessionDraftState.js'
import {useBusResource} from '../hooks/useBusResource.js'
import {tripOrderRpc,tripOrderError,tripMoney} from '../lib/tripOrders.js'
import {supabase} from '../lib/supabaseClient.js'
import {flightSeatLabel} from '../lib/flights.js'
import {profileOf} from '../lib/profile.js'

const kinds = {
 vi: { hotel:'Khách sạn', tour:'Tour', bus:'Vé xe', flight:'Vé máy bay' },
 en: { hotel:'Hotel', tour:'Tour', bus:'Bus ticket', flight:'Flight' },
}
export default function TripCheckout(){
 const {orderId}=useParams()
 return <CheckoutForOrder key={orderId??'cart'} orderId={orderId} />
}
function CheckoutForOrder({orderId}){
 const cart=useTripCart(),{user}=useAuth(),{lang}=useLanguage(),navigate=useNavigate()
 const t=(vi,en)=>lang==='vi'?vi:en
 const [contact,setContact]=useSessionDraftState('trip-cart:contact',()=>({...profileOf(user),email:user?.email??''}))
 const liveItinerary=usePaymentItinerary()
 const [paymentReviewed,setPaymentReviewed]=useState(false)
 const {pending,setPending}=cart
 const key=useDraftRequestKey('trip-cart',JSON.stringify([cart.items,contact]))
 const [cancelReview,setCancelReview]=useState(null),[paymentRevision,setPaymentRevision]=useState(0),[clock,setClock]=useState(Date.now)
 const [review,setReview]=useState(false),[busy,setBusy]=useState(false),[failure,setFailure]=useState(''),[qr,setQr]=useState(null)
 const lock=useRef(false)
 const load=useCallback(()=>orderId?tripOrderRpc('trip_order_get',{p_order:orderId}):tripOrderRpc('trip_order_list'),[orderId])
 const {data,error,refresh,commit}=useBusResource(load,orderId?5000:15000)
 const order=orderId?data:null,previous=orderId?[]:data??[]
 const waitingTours=order?.items?.filter(item=>item.kind==='tour'&&item.service?.status!=='confirmed')??[]
 const [checking,setChecking]=useState(false)
 const [checked,setChecked]=useState(false)
 const waiting=order?.state==='awaiting_confirmation'&&waitingTours.length>0
 async function checkTours(){
  setChecking(true)
  setChecked(false)
  await refresh()
  setChecking(false)
  setChecked(true)
 }
 const observed=useRef({data:null,at:Date.now()})
 if(observed.current.data!==order)observed.current={data:order,at:Date.now()}
 const holdLeft=tripHoldLeft(order,clock,observed.current.at)
 const canShowPayment=order?.state==='pending'&&!error&&holdLeft>0&&paymentReviewed&&!cancelReview
 const canCancel=order?.state==='pending'||order?.state==='awaiting_confirmation'
 const balance=Math.max(0,Number(order?.transfer_total)-Number(order?.received_amount))
 const validQr=qr?.status==='ok'&&qr.content===order?.payment_code&&balance>0&&Number(qr.amount)===balance
 const livePayment=useRef(null)
 livePayment.current={allowed:canShowPayment,state:order?.state,received:order?.received_amount,token:order?.state_token}
 useEffect(()=>{
  if(order?.state!=='pending')return undefined
  setClock(Date.now());const timer=setInterval(()=>setClock(Date.now()),1000)
  return()=>clearInterval(timer)
 },[order?.state])
 useEffect(()=>{if(['paid','cancelled'].includes(order?.state))setCancelReview(null)},[order?.state])
 const [refund,setRefund]=useSessionDraftState(`trip-order:${orderId??'cart'}:refund`,{bank:'',account:'',holder:''})
 useEffect(()=>{if(order?.refund_account)setRefund(old=>({bank:old.bank||order.refund_bank||'',account:old.account||order.refund_account||'',holder:old.holder||order.refund_holder||''}))},[order?.refund_bank,order?.refund_account,order?.refund_holder,setRefund])
 const acceptOrder=useCallback((saved)=>{
  const incoming=Date.parse(saved?.server_now),current=Date.parse(observed.current.data?.server_now)
  if(Number.isFinite(incoming)&&Number.isFinite(current)&&incoming<current){refresh();return}
  commit(saved)
 },[commit,refresh])
 useEffect(()=>{setReview(false)},[cart.items,contact])
 useEffect(()=>{
  if(!orderId||!canShowPayment){setQr(null);return}
  let active=true;const expected=livePayment.current;const controller=new AbortController();setQr(null)
  supabase.functions.invoke('sepay-create-payment',{body:{tripOrderId:orderId},signal:controller.signal,timeout:15000}).then(({data,error})=>{if(active&&livePayment.current.allowed&&livePayment.current.state===expected.state&&livePayment.current.received===expected.received&&livePayment.current.token===expected.token){setQr(error?{status:'error'}:data);if(data?.order?.id===orderId)acceptOrder(data.order)}}).catch(()=>{if(active)setQr({status:'error'})})
  return()=>{active=false;controller.abort()}
 },[orderId,order?.state,order?.received_amount,order?.state_token,canShowPayment,paymentRevision,acceptOrder])
 async function checkout(){
  if(lock.current||(!pending&&!liveItinerary.plan))return
  lock.current=true;setBusy(true);setFailure('')
  const request=pending??{p_items:cart.items.map((item,index)=>index===0&&liveItinerary.plan?{...item,itinerary:liveItinerary.plan}:item),p_contact:contact,p_key:key}
  setPending(request)
  try{
   const saved=await tripOrderRpc('trip_order_checkout',request)
   cart.completeCheckout();setReview(false);navigate('/checkout/order/'+saved.id)
  }catch(e){if(/^[0-9A-Z]{5}$/.test(e?.code??''))setPending(null);setFailure(tripOrderError(e,lang))}
  finally{lock.current=false;setBusy(false)}
 }
 async function action(name,args={}){
  if(lock.current)return;lock.current=true;setBusy(true);setFailure('')
  try{const saved=await tripOrderRpc(name,{p_order:orderId,...args});if(saved?.id===orderId)acceptOrder(saved);else refresh();return true}catch(e){setFailure(tripOrderError(e,lang));refresh();return false}finally{lock.current=false;setBusy(false)}
 }
 const sources=(order?(order.source?.length?order.source:order.items?.map(item=>({...item,summary:item.summary??item.title,total:item.total_price}))):pending?.p_items??cart.items)??[]
 const virtualOnly=order?.state==='paid'&&Number(order.transfer_total)===0
 const storedPlan=order || pending ? sources.find(item=>item.itinerary)?.itinerary : null
 const reviewRows=sources.map(item=>({title:item.title,summary:displaySummary(item,lang),total:item.total}))
 const total = cart.items.reduce((sum, item) => sum + Number(item.total), 0)
 const reviewRef = useRef(null)
 const contactRef = useRef(null)
 function editContact() {
   setReview(false)
   requestAnimationFrame(() => contactRef.current?.focus())
 }
 useEffect(() => {
   if (review && !pending) reviewRef.current?.focus()
 }, [review, pending])
 const field='mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/50 px-3 py-2 text-base font-normal'
 const button='min-h-11 rounded-full bg-chili px-5 py-2.5 font-semibold text-chili-ink disabled:opacity-50'
 return <div className={personalPage + ' [overflow-wrap:anywhere]'}>
  <Link to={orderId ? '/checkout' : '/bookings'} className="mb-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-muted hover:text-chili">
    <ArrowLeft size={16} />{orderId ? t('Giỏ & các đơn chuyến đi','Cart & my trip orders') : t('Đặt chỗ của tôi','My bookings')}
  </Link>
  <PersonalHeader icon={orderId ? Receipt : ShoppingBag} tone="chili"
    title={orderId ? t('Chi tiết đơn','Trip order details') : t('Thanh toán chung','Combined checkout')} />
  <BookingProgress stage={order?.state==='pending'||order?.state==='paid'?3:2} complete={order?.state==='paid'} lang={lang} />
  {order?.state!=='awaiting_confirmation'&&(failure||error)&&<p role="alert" className="mt-4 text-sm text-chili">{failure||tripOrderError(error,lang)}</p>}
  {!orderId&&<>
   {!cart.items.length&&!pending&&<p className="mt-6">{t('Giỏ đang trống. Thêm dịch vụ từ các màn hình chọn tour, phòng hoặc vé.','Your cart is empty. Add services from the tour, room or ticket pages.')}</p>}
   <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,36%)] lg:gap-6">
    <div className="min-w-0 space-y-3">
     {cart.items.length > 0 && <section aria-labelledby="cart-services" className="overflow-hidden rounded-2xl border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
       <h2 id="cart-services" className="text-lg font-bold">{t('Dịch vụ đã chọn','Selected services')} ({cart.items.length})</h2>
       <span className="rounded-full bg-lantern/10 px-3 py-1 text-xs font-semibold text-lantern">{pending ? t('Đang kiểm tra','Checking') : t('Chưa giữ chỗ','Not reserved')}</span>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper px-4 py-3">
       <span className="text-sm font-semibold">{t('Tổng giá dịch vụ tạm tính','Estimated catalogue total')}</span>
       <strong className="text-lg tabular-nums">{tripMoney(total)}</strong>
      </div>
      <ul className="divide-y divide-line">
       {cart.items.map(item => <li key={item.id} className="flex gap-3 px-4 pt-4 pb-2">
        <div className="hidden sm:block"><ServiceIcon kind={item.kind} /></div>
        <div className="min-w-0 flex-1">
         <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="text-sm font-semibold text-herb">{kinds[lang][item.kind]}</span>
          <span className="font-bold tabular-nums">{tripMoney(item.total)}</span>
         </div>
         <h3 className="mt-1 font-bold">{serviceDisplayName(item.title,lang)}</h3>
         <SelectionDetails item={item} lang={lang}/>
         {!pending && <div className="flex flex-wrap gap-x-5 text-sm font-semibold">
          <Link className="inline-flex min-h-11 items-center gap-1.5 text-chili hover:underline" to={item.editHref} onClick={()=>cart.startEdit(item.id)}><PencilSimple size={16}/>{t('Sửa lựa chọn','Edit selection')}</Link>
          <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-ink-muted hover:text-chili" onClick={()=>cart.remove(item.id)}><Trash size={16}/>{item.bundle ? t('Bỏ cả hai lượt','Remove both legs') : t('Xoá khỏi giỏ','Remove')}</button>
         </div>}
        </div>
       </li>)}
      </ul>
     </section>}
     {!pending && !review && <details open={!cart.items.length} className="rounded-xl border border-line bg-surface px-4">
       <summary className="min-h-11 py-3 text-sm font-semibold text-herb">{t('Thêm dịch vụ','Add services')}</summary>
       <div className="mb-3 flex flex-wrap gap-2 text-sm font-semibold [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:rounded-full [&_a]:border [&_a]:border-line-strong [&_a]:bg-surface [&_a]:px-3 [&_a:hover]:text-chili"><Link to="/plan">{t('Chọn tour & khách sạn','Tours & stays')}</Link><Link to="/tickets?type=bus">{t('Chọn vé xe','Bus tickets')}</Link><Link to="/tickets?type=flight">{t("Chọn vé máy bay","Flights")}</Link></div>
     </details>}
    </div>
    {cart.items.length>0 && !liveItinerary.plan && !pending && (
     <Link to="/plan" className={button+' text-center'}>{t('Hoàn tất lịch trình','Finish itinerary')}</Link>
    )}
    {cart.items.length>0 && liveItinerary.plan && <form onSubmit={e=>{e.preventDefault();setReview(true)}} className="min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5">
     <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><UserCircle className="text-herb" size={22} weight="duotone"/>{t('Thông tin liên hệ','Contact details')}</h2>
    {review ? <div className="space-y-1 text-sm"><p className="font-bold">{contact.name}</p><p>{contact.phone}</p>{contact.email && <p>{contact.email}</p>}</div> : <fieldset disabled={busy||!!pending} className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-1">
     <label className="text-sm">{t('Họ tên người liên hệ','Contact name')}<input ref={contactRef} autoComplete="name" required minLength={2} maxLength={150} value={contact.name} onChange={e=>setContact({...contact,name:e.target.value})} className={field}/></label>
     <label className="text-sm">{t('Điện thoại liên hệ','Contact phone')}<input autoComplete="tel" required type="tel" pattern="[+0-9 ().-]{9,30}" value={contact.phone} onChange={e=>setContact({...contact,phone:e.target.value})} className={field}/></label>
     <label className="text-sm sm:col-span-2 lg:col-span-1">Email<input type="email" autoComplete="email" maxLength={320} value={contact.email??''} onChange={e=>setContact({...contact,email:e.target.value})} className={field}/></label>
     <p className="text-sm text-ink-muted sm:col-span-2 lg:col-span-1">{t('Biên nhận thanh toán sẽ được gửi đến email đã xác minh của tài khoản FoodTrip.', 'Payment receipts go to your verified FoodTrip account email.')}</p>
    </fieldset>}
     {!review && !pending && <button className={button+' mt-4 w-full'}>{t('Kiểm tra toàn bộ đơn','Review entire order')}</button>}
     {review && !pending && <button type="button" onClick={editContact} className="mt-2 min-h-11 text-sm font-semibold text-chili underline">{t('Chỉnh sửa thông tin liên hệ','Edit contact details')}</button>}
     <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm text-ink-muted">
      <p>{t('FoodTrip kiểm tra phòng và ghế trước khi mở QR chung. Chỉ chuyển số tiền ghi trên mã QR.','FoodTrip checks rooms and seats before issuing one QR. Pay only the amount shown on it.')}</p>
      {cart.items.some(item => item.kind === 'tour') && <p>{t('Tour mô phỏng tự xác nhận khi đủ chỗ, thu tiền thật bằng 1/1.000 giá niêm yết. Tour khác cần đối tác xác nhận.','Simulated tours confirm if available and charge real money at 1/1,000 of list price. Other tours require operator approval.')}</p>}
      {cart.items.some(item => item.kind === 'hotel') && <p>{t('Khách sạn mô phỏng tự xác nhận khi nhận đủ tiền.','Simulated stays confirm after full payment.')}</p>}
     </div>
    </form>}
   </div>
   {review && !pending && liveItinerary.plan && cart.items.length>0 && <section ref={reviewRef} tabIndex={-1} aria-label={t('Xác nhận đơn chung','Confirm combined order')} className="mt-5 min-w-0 scroll-mt-24 outline-none">
     <p className="rounded-xl bg-herb/10 p-4 text-sm">{t('Xác nhận để gửi yêu cầu đặt chỗ. Bước này chưa thu tiền. Vé còn ghế được xác nhận sau khi thanh toán đủ. Đơn chỉ có vé miễn phí được xác nhận ngay.','Confirmation sends booking requests without charging you. Available tickets confirm after full payment. Free ticket orders confirm immediately.')}</p>
     <PaymentItineraryGate servicesShown rows={reviewRows} plan={storedPlan} signature={JSON.stringify(contact)}>
     <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3"><button type="button" onClick={editContact} className="min-h-11 rounded-full border border-line-strong px-4">{t('Chỉnh sửa','Edit')}</button><button type="button" disabled={busy} onClick={checkout} className={button}>{busy?t('Đang tạo đơn…','Creating…'):t('Xác nhận đặt chung','Confirm combined order')}</button></div>
     </PaymentItineraryGate>
    </section>}
   {pending&&<div role="status" className="mt-4 rounded-xl border border-lantern p-4"><p>{t('Đang kiểm tra yêu cầu đã gửi. Giữ nguyên yêu cầu để tránh tạo đơn trùng.','Recover the submitted request to avoid duplicate orders.')}</p><button type="button" disabled={busy} onClick={checkout} className={button+' mt-3'}>{t('Kiểm tra lại đơn đã gửi','Recover submitted order')}</button></div>}
   {previous.length>0&&<section className="mt-8"><h2 className="text-xl font-bold">{t('Đơn chuyến đi của tôi','My trip orders')}</h2><ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
     {previous.map(o => <li key={o.id}>
       <Link className="flex items-center gap-3 p-4 text-sm hover:bg-paper/60" to={'/checkout/order/'+o.id}>
         <Receipt size={22} weight="duotone" className="shrink-0 text-herb" />
         <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
           <span className="font-bold">{o.payment_code}</span>
           <span className="text-ink-muted">{tripOrderLabel(o,lang)}</span>
           {o.state!=='awaiting_confirmation' && <strong className="tabular-nums text-chili">{tripMoney(o.transfer_total)}</strong>}
         </span>
         <CaretRight className="shrink-0" />
       </Link>
     </li>)}
   </ul></section>}
  </>}
  {order&&<>
   <section className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5"><p className="text-sm text-ink-muted">{t('Mã đơn','Order code')}: {order.payment_code}</p><h2 className="mt-2 text-xl font-bold">{tripOrderLabel(order,lang)}</h2>
    <p className="mt-3 rounded-xl bg-herb/10 px-3 py-2.5 font-bold tabular-nums text-herb sm:text-lg">{virtualOnly?t('Không cần chuyển khoản · ','No transfer required · '):order.state==='paid'?t('Đã thanh toán chung: ','Combined payment received: '):order.state==='pending'?t('Còn cần chuyển: ','Remaining transfer: '):t('Giá trị thanh toán của đơn: ','Order payment amount: ')}{order.state==='awaiting_confirmation'?t('Tính sau khi xác nhận đủ dịch vụ','Calculated after confirmation'):tripMoney(order.state==='pending'?balance:order.transfer_total)}</p>
    <ul className="mt-4 grid gap-3 md:grid-cols-2">{order.items?.map(i=><li key={i.id} className="min-w-0 rounded-xl border border-line p-3 leading-relaxed only:col-span-full sm:p-4"><p className="mb-2 inline-flex rounded-full bg-herb/10 px-3 py-1 text-xs font-bold text-herb">{kinds[lang][i.kind]}</p><p className="font-semibold">{serviceDisplayName(i.service?.name??i.title,lang)}</p><SelectionDetails item={order.source?.[i.position]} lang={lang}/><p className="text-sm">{t('Trạng thái: ','Status: ')}{i.service?tripServiceLabel(i.kind==='hotel'&&order.state==='pending'&&i.service.status==='awaiting'&&i.service.payment_status==='pending'?'held':i.service.status,lang):t('Chưa giữ chỗ','Not held')} · {i.ref_id&&['bus','flight'].includes(i.kind)&&i.transfer_total===0?t('Vé mô phỏng · Không thu tiền','Simulated ticket · No charge'):i.service?tripServiceLabel(i.service.payment_status,lang):t('Chưa thanh toán','Unpaid')}</p><p className="mt-1 text-sm tabular">{t('Giá dịch vụ: ','Fare: ')}{tripMoney(i.total_price)}{i.transfer_total>0&&<> · {t('Thanh toán: ','Transfer: ')}{tripMoney(i.transfer_total)}</>}</p>{i.kind==='tour'&&i.transfer_total>0&&i.transfer_total<i.total_price&&<p className="mt-1 text-sm text-ink-muted">{t('Tour mô phỏng · Thanh toán bằng tiền thật ở mức 1/1.000 giá niêm yết.','Simulated tour · Real payment at 1/1,000 of the listed price.')}</p>}{Number(i.service?.refund_amount)>0&&<p className="mt-1 text-sm text-lantern">{t('Khoản hoàn dịch vụ: ','Service refund: ')}{tripMoney(i.service.refund_amount)} · {tripServiceLabel(i.service.refund_status==='completed'?'refunded':i.service.refund_status==='pending'?'refund_pending':i.service.payment_status,lang)}</p>}{i.ref_id&&<Link className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-chili underline" to={i.kind==='hotel'?'/bookings?hotelBooking='+i.ref_id+'#hotels':i.kind==='tour'?'/bookings?tourReservation='+i.ref_id+'#tours':i.kind==='bus'?'/bus/ticket/'+i.ref_id:'/flights/ticket/'+i.ref_id}>{t('Chi tiết / huỷ hoàn dịch vụ','Details / cancellation & refund')}</Link>}</li>)}</ul>
    {order.summary&&<section aria-label={t('Tổng hợp huỷ hoàn','Cancellation and refund summary')} className="mt-4 grid gap-2 rounded-xl bg-paper p-4 text-sm sm:grid-cols-3">
      <p>{t('Dịch vụ đã huỷ: ','Cancelled services: ')}{order.summary.cancelled_services}/{order.summary.services}</p>
      <p>{t('Tiền chờ hoàn: ','Refund pending: ')}{tripMoney(order.summary.refund_pending)}</p>
      <p>{t('Đã ghi nhận hoàn: ','Refund recorded: ')}{tripMoney(order.summary.refunded)}</p>
    </section>}
    {order.state==='paid' && order.saved_itinerary_id && (
      <Link className={button+' mt-4 inline-flex'} to={'/trips?open='+order.saved_itinerary_id}>
        {t('Xem lịch trình đã lưu','View saved itinerary')}
      </Link>
    )}
    {order.state==='paid'&&!virtualOnly && <p role="status" className="mt-2 break-words text-sm text-ink-muted">
      {order.receipt_email_status==='sent'
        ? t('Biên nhận đã được chuyển cho dịch vụ gửi email. Vui lòng kiểm tra hộp thư và thư rác.', 'Receipt accepted by the email provider. Check your inbox and spam folder.')
        : order.receipt_email_status==='pending'
          ? t('Biên nhận đang chờ gửi đến email tài khoản đã xác minh.', 'Receipt queued for your verified account email.')
          : t('Biên nhận chưa được gửi. Vui lòng kiểm tra email tài khoản hoặc liên hệ hỗ trợ.', 'Receipt not sent. Check your account email or contact support.')}
    </p>}
    {order.state==='awaiting_confirmation'&&<div className="mt-4 rounded-xl bg-paper-2 p-4">
     {waiting ? <>
      <p className="font-semibold">{t('Chờ nhà tour xác nhận chỗ','Waiting for tour confirmation')}</p>
      <ul className="my-2 list-inside list-disc text-sm">{waitingTours.map(item=><li key={item.id}>{item.service?.name||item.title}</li>)}</ul>
      <p className="text-sm text-ink-muted">{t('Chưa mở thanh toán. Phòng và ghế chưa được giữ. Trang tự kiểm tra mỗi 5 giây khi đang mở.','Payment is not available yet. Rooms and seats are not held. This page checks every 5 seconds while visible.')}</p>
      <button type="button" disabled={checking||busy} onClick={checkTours} className="mt-3 min-h-11 rounded-full border border-line-strong px-4 text-sm font-semibold">
       {checking?t('Đang kiểm tra…','Checking…'):t('Kiểm tra xác nhận tour','Check tour status')}
      </button>
      {checked&&!error&&<p role="status" className="mt-2 text-sm">{t('Đã kiểm tra. Vẫn đang chờ nhà tour xác nhận.','Checked. Still waiting for confirmation.')}</p>}
     </> : <>
      <p className="text-sm">{t('Nhà tour đã xác nhận. Kiểm tra và giữ các dịch vụ còn lại để tiếp tục.','Tours confirmed. Check and hold remaining services to continue.')}</p>
      <button type="button" disabled={busy||checking||!!error} onClick={()=>action('trip_order_prepare')} className={button+' mt-3'}>
       {busy?t('Đang kiểm tra chỗ…','Checking availability…'):t('Kiểm tra chỗ & mở thanh toán chung','Recheck availability & prepare payment')}
      </button>
     </>}
     {(failure||error)&&<p role="alert" className="mt-2 text-sm text-chili">{failure||tripOrderError(error,lang)}</p>}
    </div>}
    {order.state==='pending'&&!cancelReview&&<>
     <PaymentItineraryGate servicesShown={order.items?.length === reviewRows.length} rows={reviewRows} plan={storedPlan} signature={JSON.stringify([order.id,order.transfer_total])} onReady={setPaymentReviewed}><p className="mt-2 text-sm">{t('Hạn giữ chỗ: ','Hold deadline: ')}{new Date(order.hold_until).toLocaleString(lang==='vi'?'vi-VN':'en-US')} · {t('Đã nhận: ','Received: ')}{tripMoney(order.received_amount)}</p>
     {canShowPayment&&validQr?<div className="mt-4 grid items-center gap-4 rounded-2xl border border-line bg-paper p-3 sm:grid-cols-[minmax(160px,240px)_minmax(0,1fr)] sm:p-5"><img src={qr.qrUrl} alt={t('QR thanh toán chung chuyến đi','Combined trip payment QR')} className="mx-auto w-full max-w-[240px] rounded-xl"/><dl className="grid min-w-0 gap-2 break-words text-sm [&_dt]:text-ink-muted [&>div]:flex [&>div]:flex-wrap [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-x-2 [&>div]:border-b [&>div]:border-line [&>div]:pb-2"><div><dt>{t('Ngân hàng','Bank')}</dt><dd className="font-bold">{qr.bank}</dd></div><div><dt>{t('Số tài khoản','Account number')}</dt><dd className="font-bold">{qr.accountNumber}</dd></div><div><dt>{t('Chủ tài khoản','Account name')}</dt><dd>{qr.accountName}</dd></div><div><dt>{t('Còn cần chuyển','Remaining transfer')}</dt><dd className="text-xl font-bold text-chili">{tripMoney(qr.amount)}</dd></div><div><dt>{t('Nội dung chuyển khoản','Transfer reference')}</dt><dd className="font-bold">{qr.content}</dd></div></dl><p className="text-sm text-ink-muted sm:col-span-2">{t('Một lần chuyển cho toàn bộ đơn. Trang tự cập nhật theo giao dịch ngân hàng.','One transfer for the entire order. Status follows bank receipts automatically.')}</p></div>:<p className="mt-3 text-sm text-lantern">{!canShowPayment?t('Cần kiểm tra lại trạng thái hoặc thời hạn giữ chỗ trước khi chuyển tiền.','Recheck the order and hold deadline before transferring.'):qr?t('Chưa mở được QR. Hãy thử tải lại thông tin thanh toán.','QR unavailable. Retry loading payment details.'):t('Đang chuẩn bị QR…','Preparing QR…')}</p>}
     {(!canShowPayment||!validQr)&&<button type="button" disabled={busy} onClick={()=>{refresh();setPaymentRevision(v=>v+1)}} className="mt-3 min-h-11 rounded-full border border-line-strong px-4 text-sm font-semibold">{t('Cập nhật thanh toán','Refresh payment')}</button>}
     </PaymentItineraryGate>
    </>}
    {canCancel&&<button type="button" disabled={busy} onClick={()=>{setPaymentReviewed(false);setCancelReview({token:order.state_token,received:order.received_amount})}} className="mt-4 min-h-11 rounded-full border border-line-strong px-4 text-sm font-semibold">{t('Huỷ đơn chung chưa thanh toán','Cancel unpaid combined order')}</button>}
    {canCancel&&cancelReview&&<section aria-label={t('Xác nhận huỷ đơn chung','Confirm combined cancellation')} className="mt-4 rounded-xl border border-lantern p-4 text-sm">
      <p className="font-bold">{t('Huỷ các dịch vụ chưa thanh toán trong đơn này?','Cancel the unpaid services in this order?')}</p>
      <p className="mt-2">{t('Đã nhận: ','Received: ')}{tripMoney(cancelReview.received)}. {t('Nếu đã chuyển tiền, khoản chưa phân bổ sẽ cần xử lý hoàn qua tài khoản nhận hoàn.','If money arrived, unallocated funds need a refund account and operator processing.')}</p>
      {cancelReview.token!==order.state_token&&<p role="alert" className="mt-2 text-chili">{t('Đơn đã thay đổi. Đóng bước này và kiểm tra lại số tiền.','The order changed. Close this step and review the amount again.')}</p>}
      <div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={busy||!!error||!cancelReview.token||cancelReview.token!==order.state_token} onClick={async()=>{if(await action('trip_order_cancel_checked',{p_token:cancelReview.token}))setCancelReview(null)}} className={button}>{t('Xác nhận huỷ đơn chung','Confirm cancellation')}</button><button type="button" disabled={busy} onClick={()=>setCancelReview(null)} className="min-h-11 rounded-full border border-line-strong px-4">{t('Giữ đơn','Keep order')}</button></div>
    </section>}
    {['cancelled','expired','needs_changes'].includes(order.state)&&<button type="button" className="ml-3 mt-4 min-h-11 text-sm font-semibold text-chili underline" disabled={busy} onClick={async()=>{if(await action('trip_order_cancel_checked',{p_token:order.state_token})){try{cart.add(order.source.map(({itinerary: _previousPlan, ...item}) => item));navigate('/checkout')}catch(e){setFailure(e.message)}}}}>{t('Sửa lựa chọn và đặt lại','Edit selections and retry')}</button>}
   </section>
   {Number(order.refund_due)>0&&order.state!=='pending'&&<form className="mt-5 rounded-xl border border-lantern bg-surface p-5" onSubmit={e=>{e.preventDefault();action('trip_order_refund_account',{p_bank:refund.bank,p_account:refund.account,p_holder:refund.holder})}}><h2 className="font-bold">{t('Tiền chưa phân bổ cần hoàn','Unallocated money to refund')}: {tripMoney(order.refund_due)}</h2><p className="mt-2 text-sm">{t('Không dùng khoản này để xác nhận một phần dịch vụ. Cung cấp tài khoản để bộ phận vận hành hoàn tiền.','This amount does not confirm only part of the services. Supply an account for an operator refund.')}</p>{['bank','account','holder'].map((key,index)=><label key={key} className="mt-3 block text-sm">{['Ngân hàng nhận hoàn','Số tài khoản nhận hoàn','Tên chủ tài khoản'][index]}<input required maxLength={key==='account'?20:key==='bank'?100:150} value={refund[key]} pattern={key==='account'?'[0-9]{6,20}':undefined} onChange={e=>setRefund({...refund,[key]:e.target.value})} className={field}/></label>)}<button disabled={busy} className={button+' mt-3'}>{t('Lưu tài khoản hoàn tiền','Save refund account')}</button>{order.refund_account&&<p role="status" className="mt-2 text-sm text-herb">{t('Đã lưu tài khoản nhận hoàn.','Refund account saved.')} {order.refund_bank} · ****{order.refund_account.slice(-4)}</p>}</form>}
  </>}
 </div>
}

function SelectionDetails({item,lang}){
 if(!item)return null
 const a=item.args??{},vi=lang==='vi'
 const summary = displaySummary(item, lang)
 const stay = item.kind === 'hotel' && a.checkIn && a.checkOut
   ? displaySummary({kind:'hotel', summary:a.checkIn + ' → ' + a.checkOut + ' · ' + a.guests + ' khách'}, lang)
   : ''
 const room = stay && summary.endsWith(stay) ? summary.slice(0,-stay.length).replace(/ · $/, '') : summary
 const seats = a.seats?.join(', ')
 const hasSeats = seats && ['Ghế ', 'Seats ', 'Seat '].some(prefix => summary.endsWith(prefix + seats))
 return <div className="mt-1 space-y-1 break-words text-sm text-ink-muted">
  {room && <p>{room}</p>}
  {stay && <p>{stay}</p>}
  {item.kind==='tour'&&<><p>{a.adults} {vi?'người lớn':'adults'}{a.children > 0 && <> · {a.children} {vi?'trẻ em':'children'}</>}{a.infants > 0 && <> · {a.infants} {vi?'em bé':'infants'}</>}</p>{a.lodgingName&&<p>{a.lodgingName} · {a.singles??0} {vi?'phòng đơn':'single rooms'}</p>}</>}
  {item.kind==='bus' && seats && !hasSeats && <p>{vi?'Ghế: ':'Seats: '}{seats}</p>}
  {item.kind==='flight'&&<><p>{vi?"Chuyến bay mô phỏng, không phải vé hãng hàng không thật.":"simulated flight, not a real airline ticket."}</p><ul>{a.names?.map((name,index)=><li key={index}>{name} · {vi?'ghế đi':'outbound seat'} {a.outSeats?.[index]?flightSeatLabel(a.outSeats[index]):'—'}{a.back&&<> · {vi?'ghế về':'return seat'} {a.backSeats?.[index]?flightSeatLabel(a.backSeats[index]):'—'}</>}</li>)}</ul></>}
 </div>
}
