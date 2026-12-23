// Account email actions only use Supabase Auth; no SMTP/server credential belongs here.
const RETURN_KEY = 'foodtrip:auth-return:v1'
const RETURN_TTL = 24 * 60 * 60 * 1000
export const CONFIRM_PATH = '/auth/confirm'
/** Where Google / Facebook send the browser back after sign-in. */
export const OAUTH_CALLBACK_PATH = '/auth/callback'

export function safeAuthReturn(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\s]/.test(value) || [...value].some((char) => char.charCodeAt(0) < 32)) return '/account'
  try {
    const url = new URL(value, 'https://foodtrip.invalid')
    if (url.origin !== 'https://foodtrip.invalid' || [CONFIRM_PATH, OAUTH_CALLBACK_PATH, '/auth/zalo', '/forgot-password', '/reset-password'].includes(url.pathname)) return '/account'
    // Hashes may contain auth tokens. Only keep the intended page and search.
    return url.pathname + url.search
  } catch { return '/account' }
}

export function rememberAuthReturn(storage, path, now = Date.now()) {
  try { storage?.setItem(RETURN_KEY, JSON.stringify({ path: safeAuthReturn(path), at: now })) } catch { /* Confirmation still works without storage. */ }
}

export function consumeAuthReturn(storage, now = Date.now()) {
  try {
    const value = JSON.parse(storage?.getItem(RETURN_KEY) ?? 'null')
    storage?.removeItem(RETURN_KEY)
    if (!value || !Number.isFinite(value.at) || now < value.at || now - value.at > RETURN_TTL) return '/account'
    return safeAuthReturn(value.path)
  } catch { return '/account' }
}

export function confirmationRedirect(origin) {
  const url = new URL(origin)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) throw new Error('invalid-origin')
  return new URL(CONFIRM_PATH, url.origin).href
}

/** The OAuth callback address for this site (same origin rules as the confirmation link). */
export function oauthRedirect(origin) {
  return new URL(OAUTH_CALLBACK_PATH, new URL(confirmationRedirect(origin)).origin).href
}

/** Which social sign-ins the Supabase project has turned on: { google, facebook }. */
export async function enabledProviders(supabaseUrl, anonKey, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/settings`, { headers: { apikey: anonKey } })
    if (!res.ok) return { google: false, facebook: false, known: false }
    const settings = await res.json()
    return { google: settings.external?.google === true, facebook: settings.external?.facebook === true, known: true }
  } catch {
    return { google: false, facebook: false, known: false }
  }
}

/**
 * Starts a Google / Facebook sign-in: remembers the page to come back to,
 * then hands the browser to the provider. Returns { error } only when it
 * could not start (provider off, no backend).
 */
export async function signInWithProvider(auth, provider, { origin, returnTo, storage }) {
  if (!auth) return { error: 'no-supabase' }
  rememberAuthReturn(storage, returnTo)
  const options = { redirectTo: oauthRedirect(origin) }
  if (provider === 'google') options.queryParams = { prompt: 'select_account' }
  if (provider === 'facebook') options.scopes = 'email public_profile'
  const { error } = await auth.signInWithOAuth({ provider, options })
  return { error: error?.code || error?.message || null }
}

const authError = (error) => error?.code || error?.message || null

export async function registerWithEmail(auth, { email, password, displayName = '', origin, returnTo, storage }) {
  if (!auth) return { error: 'no-supabase' }
  const options = { emailRedirectTo: confirmationRedirect(origin) }
  const name = displayName.trim()
  if (name) options.data = { full_name: name.slice(0, 60) }
  const { data, error } = await auth.signUp({ email: email.trim(), password, options })
  if (!error && !data?.session) rememberAuthReturn(storage, returnTo)
  return { error: authError(error), signedIn: Boolean(data?.session) }
}

export async function resendConfirmation(auth, { email, origin, returnTo, storage }) {
  if (!auth) return { error: 'no-supabase' }
  const { error } = await auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: confirmationRedirect(origin) } })
  if (!error) rememberAuthReturn(storage, returnTo)
  return { error: authError(error) }
}
