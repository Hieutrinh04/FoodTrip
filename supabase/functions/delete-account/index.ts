import { createClient } from 'npm:@supabase/supabase-js@2'
import { handleOptions, jsonResponse } from '../_shared/cors.ts'
import { deleteAccount } from '../_shared/accountDeletion.js'

// A signed-in person deletes their own account. They must type their email to
// confirm; accounts with partner roles or payment records are refused with the
// reasons (see account_deletion_blockers in the migrations).
Deno.serve(async (req) => {
  const preflight = handleOptions(req)
  if (preflight) return preflight
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, { status: 405 })
  const url = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !service || !anon) return jsonResponse({ error: 'server-misconfigured' }, { status: 503 })
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  let body: { confirmEmail?: string } = {}
  try { body = await req.json() } catch { /* empty body: the email check fails below */ }
  const admin = createClient(url, service, { auth: { persistSession: false } })
  const asCaller = (jwt: string) => createClient(url, anon, { global: { headers: { Authorization: `Bearer ${jwt}` } }, auth: { persistSession: false } })
  const result = await deleteAccount({ token, confirmEmail: body.confirmEmail, admin, asCaller })
  return jsonResponse(result.body, { status: result.status })
})
