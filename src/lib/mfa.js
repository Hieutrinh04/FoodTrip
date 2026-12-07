import { supabase } from './supabaseClient.js'

// Two-step sign-in with an authenticator app (TOTP: Google Authenticator,
// Microsoft Authenticator, 1Password…), through Supabase Auth. The server
// enforces it for administrators (public.is_admin() wants aal2 once a factor is
// verified); for everyone else it is an opt-in extra lock on the account.

/** { current: 'aal1'|'aal2', next } — next is aal2 when a verified factor still waits for its code. */
export async function assuranceLevel() {
  if (!supabase) return { current: null, next: null }
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) throw error
  return { current: data.currentLevel, next: data.nextLevel }
}

/** Verified TOTP factors of the signed-in account. */
export async function totpFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) throw error
  return (data?.totp ?? []).filter((f) => f.status === 'verified')
}

/** Starts enrolment: { id, qr (SVG data URL), secret }. Unfinished earlier attempts are cleared first. */
export async function startTotpEnrolment() {
  const { data: list } = await supabase.auth.mfa.listFactors()
  for (const f of list?.all ?? []) if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `FoodTrip ${new Date().toISOString().slice(0, 10)}` })
  if (error) throw error
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
}

/** Checks a 6-digit code against a factor; on success the session becomes aal2. */
export async function verifyTotp(factorId, code) {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: String(code).replace(/\s+/g, '') })
  if (error) throw error
}

export async function removeFactor(factorId) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId })
  if (error) throw error
}

/** Signs this account out on every device and browser. */
export async function signOutEverywhere() {
  const { error } = await supabase.auth.signOut({ scope: 'global' })
  if (error) throw error
}

/** A 6-digit code, spaces allowed while typing. */
export const isTotpCode = (value) => /^\d{6}$/.test(String(value ?? '').replace(/\s+/g, ''))
