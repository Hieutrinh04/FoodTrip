import { createClient } from 'npm:@supabase/supabase-js@2'
import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { zaloSignIn } from '../_shared/zaloAuth.js'

// Zalo sign-in: the browser sends the code it got back from Zalo plus its PKCE
// verifier; this answers with a one-time token hash for supabase.auth.verifyOtp.
// Needs the secrets ZALO_APP_ID and ZALO_APP_SECRET (developers.zalo.me).
Deno.serve(async (req) => {
  const preflight = handleOptions(req)
  if (preflight) return preflight
  // The app id is public (it is in Zalo's sign-in address); the site asks for
  // it so the button turns on as soon as the secrets are set, with no rebuild.
  if (req.method === 'GET') {
    const appId = Deno.env.get('ZALO_APP_ID') ?? ''
    const ready = /^\d{5,30}$/.test(appId) && Boolean(Deno.env.get('ZALO_APP_SECRET'))
    return jsonResponse(ready ? { appId } : { appId: null }, { headers: { 'cache-control': 'public, max-age=300' } })
  }
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, { status: 405 })
  const url = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !service) return jsonResponse({ error: 'server-misconfigured' }, { status: 503 })
  let body: { code?: string; verifier?: string; redirectUri?: string } = {}
  try { body = await req.json() } catch { /* rejected below */ }
  const admin = createClient(url, service, { auth: { persistSession: false } })
  const result = await zaloSignIn(body, {
    fetch,
    admin,
    appId: Deno.env.get('ZALO_APP_ID') ?? '',
    secret: Deno.env.get('ZALO_APP_SECRET') ?? '',
    siteUrl: Deno.env.get('SITE_URL') || 'https://foodtrip.shop',
  })
  return jsonResponse(result.body, { status: result.status })
})
