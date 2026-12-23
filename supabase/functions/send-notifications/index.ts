import { createClient } from 'npm:@supabase/supabase-js@2'
import { jsonResponse } from '../_shared/cors.ts'
import { safeEqual } from '../_shared/sepay.ts'
import { deliverNotificationEmails } from '../_shared/notificationEmail.ts'

// Invoked by ft-send-emails. Missing configuration never consumes queued mail.
Deno.serve(async(req)=>{
  if(req.method!=='POST')return jsonResponse({error:'method'},{status:405})
  const secret=Deno.env.get('CRON_SECRET')??''
  if(!secret||!safeEqual(req.headers.get('x-cron-secret')??'',secret))return jsonResponse({error:'unauthorized'},{status:401})
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
  const rpc=async(name:string,args:Record<string,unknown>)=>{const r=await admin.rpc(name,args);if(r.error)throw new Error('email-queue-unavailable');return r.data}
  try{
    const result=await deliverNotificationEmails({
      claim:()=>rpc('claim_notification_emails_v2',{p_limit:10}),
      tripReceipt:n=>rpc('notification_email_trip_receipt',{p_id:n.id,p_token:n.email_claim_token}),
      flightContext:n=>rpc('notification_email_flight_context',{p_id:n.id,p_token:n.email_claim_token}),
      recipient:async(id)=>{const {data,error}=await admin.auth.admin.getUserById(id);if(error)throw new Error('recipient-lookup-failed');return {email:data.user?.email,verified:Boolean(data.user?.email_confirmed_at)}},
      prepare:(n,payload)=>rpc('prepare_notification_email',{p_id:n.id,p_token:n.email_claim_token,p_payload:payload}),
      finish:(n,status,error,providerId)=>rpc('finish_notification_email',{p_id:n.id,p_token:n.email_claim_token,p_status:status,p_error:error??null,p_provider_id:providerId??null}),
    },{key:Deno.env.get('RESEND_API_KEY')??'',from:Deno.env.get('EMAIL_FROM')??'',site:Deno.env.get('SITE_URL')??''})
    return jsonResponse(result,{status:result.status==='not-configured'?503:200})
  }catch{return jsonResponse({error:'email-delivery-incomplete'},{status:503})}
})
