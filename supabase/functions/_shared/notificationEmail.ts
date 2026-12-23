import { tripReceiptMessage, type TripReceipt } from './tripReceipt.ts'

type Notice = {id:string;user_id:string;kind:string;title:string;body:string;link:string|null;created_at:string;email_claim_token:string}
type Payload = {from:string;to:string;subject:string;html:string;text:string}
type Config = {key:string;from:string;site:string}
type FlightContext={reference:string;passenger_count:number;status:string;payment_status:string;total_price:number;refund_amount:number;hold_until?:string;payment_mode?:string;transfer_total?:number;refund_status?:string;legs:{origin:string;destination:string;departs_at:string;arrives_at:string;number:string;seats:string[]}[]}
type Queue = {
  claim:()=>Promise<Notice[]>;
  recipient:(id:string)=>Promise<{email?:string;verified:boolean}>;
  prepare:(n:Notice,payload:Payload)=>Promise<{skipped?:string;payload?:Payload}>;
  finish:(n:Notice,status:string,error?:string,providerId?:string)=>Promise<boolean>;
  flightContext?:(n:Notice)=>Promise<{skipped?:string;context?:FlightContext}>;
  tripReceipt?:(n:Notice)=>Promise<TripReceipt>;
}
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const reserved=(host:string)=>/(^|\.)(localhost|test|invalid|example|local)$/.test(host)||host==='example.com'||host==='example.org'||host==='example.net'
export function notificationEmailConfig(config:Config) {
  const missing:string[]=[]
  if(!config.key.trim())missing.push('RESEND_API_KEY')
  const address=config.from.match(/<([^<>]+)>\s*$/)?.[1]??config.from
  const host=address.split('@')[1]?.toLowerCase()??''
  if(!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(address)||reserved(host)||host==='resend.dev'||/[\r\n]/.test(config.from))missing.push('EMAIL_FROM')
  try{
    const site=new URL(config.site)
    if(site.protocol!=='https:'||site.username||site.password||site.search||site.hash||site.pathname!=='/'||!site.hostname.includes('.')||reserved(site.hostname)||/^(\d+\.){3}\d+$/.test(site.hostname))throw new Error('invalid-site')
  }catch{missing.push('SITE_URL')}
  return missing
}
export function notificationEmailPayload(n:Notice,to:string,config:Config,flight?:FlightContext):Payload {
  const root=new URL(config.site)
  let link:string|null=null
  if(n.link?.startsWith('/')&&!n.link.startsWith('//')){
    const target=new URL(n.link,root)
    if(target.origin===root.origin)link=target.href
  }
  const at=new Date(n.created_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false})
  const isFlight=n.kind.startsWith('flight_demo.')
  const title=isFlight&&!n.title.startsWith('[DEMO]')?'[DEMO] '+n.title:n.title
  const bank=flight?.payment_mode==='bank_demo'
  const disclaimer=isFlight?bank?'VÉ MÁY BAY DEMO · Không phải vé hàng không thật. Mức thanh toán thử 1/1.000 vẫn là chuyển khoản tiền thật. Chỉ dùng QR và số tiền trên vé còn hạn.':'VÉ MÁY BAY DEMO · Email thử nghiệm, không phải vé hàng không thật. Không chuyển khoản hoặc quét QR để thanh toán vé này.':''
  const money=(v:number)=>Number(v).toLocaleString('vi-VN')+(bank?'đ':'đ Demo')
  const date=(v:string)=>new Date(v).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false})
  const state=flight?flight.refund_status==='pending'?'Đang chờ hoàn tiền':({held:'Đang giữ chỗ',confirmed:'Đã xác nhận Demo',cancelled:flight.payment_status==='refunded'?bank?'Đã huỷ và ghi nhận hoàn tiền':'Đã huỷ và hoàn tiền Demo':'Đã huỷ',expired:'Hết hạn giữ chỗ'}[flight.status]??'Mở vé để xem'):''
  const details=flight?[`Mã vé: ${flight.reference}`,`Trạng thái khi chuẩn bị email: ${state}`,`${flight.passenger_count} hành khách · Tổng ${money(flight.total_price)}`,
    ...flight.legs.map((leg,i)=>`${i===0?'Lượt đi':'Lượt về'}: ${leg.origin} → ${leg.destination}\n${leg.number} · ${date(leg.departs_at)} → ${date(leg.arrives_at)} (giờ Việt Nam)\nGhế theo thứ tự hành khách: ${leg.seats.join(', ')}`),
    ...(bank?[`Mức thanh toán thử: ${money(flight.transfer_total??0)}`]:[]),
    ...(flight.refund_amount>0?[`${flight.refund_status==='pending'?'Chờ hoàn':'Đã hoàn'}: ${money(flight.refund_amount)}`]:[])].join('\n\n'):''
  const note=`Sự kiện lúc ${at} (giờ Việt Nam). ${isFlight?'Mở vé Demo để xem trạng thái hiện tại.':'Mở đơn trên FoodTrip để xem trạng thái hiện tại trước khi thanh toán hoặc xử lý hoàn tiền.'}`
  const action=isFlight?'Xem vé Demo trên FoodTrip':'Xem đơn trên FoodTrip'
  const flightHtml=(disclaimer?`<p style="border:1px solid #d9ac60;background:#fff5de;padding:12px;border-radius:10px;font-size:14px;line-height:1.5"><strong>${escapeHtml(disclaimer)}</strong></p>`:'')+(details?`<p style="font-size:14px;line-height:1.6;white-space:pre-line;background:#f4ede1;padding:12px;border-radius:10px">${escapeHtml(details)}</p>`:'')
  return {from:config.from,to,subject:title,
    text:`${title}\n\n${disclaimer?disclaimer+'\n\n':''}${n.body}\n\n${details?details+'\n\n':''}${note}${link?'\n\n'+link:''}`,
    html:`<!doctype html><html lang="vi"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"></head><body style="margin:0;background:#f4ede1;font-family:Arial,sans-serif;color:#2a2018"><div style="max-width:560px;margin:auto;padding:24px 16px"><div style="font-size:22px;font-weight:bold;color:#b83915;margin-bottom:16px">FoodTrip</div><div style="background:#fffdf8;border-radius:14px;padding:22px;overflow-wrap:anywhere"><h1 style="font-size:20px;line-height:1.4;margin:0 0 12px">${escapeHtml(title)}</h1>${flightHtml}<p style="font-size:16px;line-height:1.6;white-space:pre-line">${escapeHtml(n.body)}</p><p style="font-size:13px;line-height:1.5;color:#65584b">${escapeHtml(note)}</p>${link?`<a href="${escapeHtml(link)}" style="display:inline-block;background:#b83915;color:white;padding:14px 20px;text-decoration:none;border-radius:24px;font-weight:bold">${action}</a><p style="font-size:12px;line-height:1.5;word-break:break-all">Nếu nút không mở được: <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`:''}</div><p style="font-size:12px;line-height:1.5;color:#65584b">Thông báo này cũng có trong chuông FoodTrip. FoodTrip không yêu cầu bạn cung cấp mật khẩu hoặc mã OTP qua email.</p></div></body></html>`}
}

/** Freeze provider payloads and keys so interrupted acknowledgements are safe to retry. */
export async function deliverNotificationEmails(queue:Queue,config:Config,fetcher:typeof fetch=fetch,pause:()=>Promise<void>=()=>new Promise(resolve=>setTimeout(resolve,550))) {
  const missing=notificationEmailConfig(config)
  if(missing.length)return {status:'not-configured',missing,accepted:0,failed:0,skipped:0}
  const batch=await queue.claim()
  let accepted=0,failed=0,skipped=0
  const finish=async(n:Notice,status:string,error?:string,providerId?:string)=>{
    if(!await queue.finish(n,status,error,providerId))throw new Error('email-ack-failed')
  }
  for(const n of batch){
    let to:string
    try{
      const recipient=await queue.recipient(n.user_id)
      to=recipient.email?.trim().toLowerCase()??''
      if(!to||!recipient.verified||reserved(to.split('@')[1]??'')){
        await finish(n,'skipped','recipient-unverified-or-test');skipped++;continue
      }
    }catch(error){
      if((error as Error).message==='email-ack-failed')throw error
      await finish(n,'pending','recipient-lookup-failed');failed++;continue
    }
    let flight:FlightContext|undefined
    if(n.kind.startsWith('flight_demo.')){
      try{
        if(!queue.flightContext)throw new Error('context-unavailable')
        const result=await queue.flightContext(n)
        if(result.skipped){await finish(n,'skipped',result.skipped);skipped++;continue}
        if(!result.context)throw new Error('context-unavailable')
        flight=result.context
      }catch(error){
        if((error as Error).message==='email-ack-failed')throw error
        await finish(n,'pending','flight-context-unavailable');failed++;continue
      }
    }
    let message=n
    if(n.kind==='trip.paid'){
      try{
        if(!queue.tripReceipt)throw new Error('receipt-unavailable')
        message={...n,...tripReceiptMessage(await queue.tripReceipt(n))}
      }catch{
        await finish(n,'pending','receipt-unavailable');failed++;continue
      }
    }
    const prepared=await queue.prepare(n,notificationEmailPayload(message,to,config,flight))
    if(prepared.skipped){skipped++;continue}
    if(!prepared.payload)throw new Error('email-payload-unavailable')
    if(prepared.payload.to!==to){await finish(n,'failed','recipient-changed');failed++;continue}
    let providerId:string|undefined,errorCode:string|undefined,terminal=false
    await pause()
    try{
      const response=await fetcher('https://api.resend.com/emails',{method:'POST',
        headers:{authorization:`Bearer ${config.key.trim()}`,'content-type':'application/json','Idempotency-Key':`foodtrip-notification/${n.id}`},
        body:JSON.stringify(prepared.payload),signal:AbortSignal.timeout(8000)})
      if(!response.ok){errorCode=`provider-http-${response.status}`;terminal=response.status<500&&![408,409,425,429].includes(response.status)}
      else {const data=await response.json();if(typeof data.id!=='string'||!data.id)throw new Error('missing-provider-id');providerId=data.id}
    }catch(error){errorCode='provider-response-unknown';console.error('resend request failed',(error as Error)?.name,String((error as Error)?.message??'').slice(0,160))}
    await finish(n,providerId?'sent':terminal?'failed':'pending',errorCode,providerId)
    if(providerId)accepted++;else failed++
  }
  return {status:'ok',accepted,failed,skipped}
}
