type Notice = {id:string;user_id:string;kind:string;title:string;body:string;link:string|null;created_at:string;email_claim_token:string}
type Payload = {from:string;to:string;subject:string;html:string;text:string}
type Config = {key:string;from:string;site:string}
type Queue = {
  claim:()=>Promise<Notice[]>;
  recipient:(id:string)=>Promise<{email?:string;verified:boolean}>;
  prepare:(n:Notice,payload:Payload)=>Promise<{skipped?:string;payload?:Payload}>;
  finish:(n:Notice,status:string,error?:string,providerId?:string)=>Promise<boolean>;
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
export function notificationEmailPayload(n:Notice,to:string,config:Config):Payload {
  const root=new URL(config.site)
  let link:string|null=null
  if(n.link?.startsWith('/')&&!n.link.startsWith('//')){
    const target=new URL(n.link,root)
    if(target.origin===root.origin)link=target.href
  }
  const at=new Date(n.created_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false})
  const note=`Sự kiện lúc ${at} (giờ Việt Nam). Mở đơn trên FoodTrip để xem trạng thái hiện tại trước khi thanh toán hoặc xử lý hoàn tiền.`
  return {from:config.from,to,subject:n.title,
    text:`${n.title}\n\n${n.body}\n\n${note}${link?'\n\n'+link:''}`,
    html:`<!doctype html><html lang="vi"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"></head><body style="margin:0;background:#f4ede1;font-family:Arial,sans-serif;color:#2a2018"><div style="max-width:560px;margin:auto;padding:24px 16px"><div style="font-size:22px;font-weight:bold;color:#b83915;margin-bottom:16px">FoodTrip</div><div style="background:#fffdf8;border-radius:14px;padding:22px;overflow-wrap:anywhere"><h1 style="font-size:20px;line-height:1.4;margin:0 0 12px">${escapeHtml(n.title)}</h1><p style="font-size:16px;line-height:1.6;white-space:pre-line">${escapeHtml(n.body)}</p><p style="font-size:13px;line-height:1.5;color:#65584b">${escapeHtml(note)}</p>${link?`<a href="${escapeHtml(link)}" style="display:inline-block;background:#b83915;color:white;padding:14px 20px;text-decoration:none;border-radius:24px;font-weight:bold">Xem đơn trên FoodTrip</a><p style="font-size:12px;line-height:1.5;word-break:break-all">Nếu nút không mở được: <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`:''}</div><p style="font-size:12px;line-height:1.5;color:#65584b">Thông báo này cũng có trong chuông FoodTrip. FoodTrip không yêu cầu bạn cung cấp mật khẩu hoặc mã OTP qua email.</p></div></body></html>`}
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
    const prepared=await queue.prepare(n,notificationEmailPayload(n,to,config))
    if(prepared.skipped){skipped++;continue}
    if(!prepared.payload)throw new Error('email-payload-unavailable')
    if(prepared.payload.to!==to){await finish(n,'failed','recipient-changed');failed++;continue}
    let providerId:string|undefined,errorCode:string|undefined,terminal=false
    await pause()
    try{
      const response=await fetcher('https://api.resend.com/emails',{method:'POST',
        headers:{authorization:`Bearer ${config.key}`,'content-type':'application/json','Idempotency-Key':`foodtrip-notification/${n.id}`},
        body:JSON.stringify(prepared.payload),signal:AbortSignal.timeout(8000)})
      if(!response.ok){errorCode=`provider-http-${response.status}`;terminal=response.status<500&&![408,409,425,429].includes(response.status)}
      else {const data=await response.json();if(typeof data.id!=='string'||!data.id)throw new Error('missing-provider-id');providerId=data.id}
    }catch{errorCode='provider-response-unknown'}
    await finish(n,providerId?'sent':terminal?'failed':'pending',errorCode,providerId)
    if(providerId)accepted++;else failed++
  }
  return {status:'ok',accepted,failed,skipped}
}
