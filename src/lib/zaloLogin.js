// Browser half of Zalo sign-in (see supabase/functions/_shared/zaloAuth.js).
import { rememberAuthReturn } from './authEmail.js'

export const ZALO_CALLBACK_PATH = '/auth/zalo'
const PKCE_KEY = 'foodtrip:zalo-pkce:v1'
const PKCE_TTL = 10 * 60 * 1000

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function randomVerifier(cryptoImpl = globalThis.crypto) {
  return base64url(cryptoImpl.getRandomValues(new Uint8Array(48)))
}

export async function pkceChallenge(verifier, cryptoImpl = globalThis.crypto) {
  const digest = await cryptoImpl.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest))
}

export const zaloRedirect = (origin) => new URL(ZALO_CALLBACK_PATH, origin).href

/** The Zalo app id, or null while the project has no Zalo secrets. */
export async function zaloAppId({ url, anonKey }, fetchImpl = fetch) {
  if (!url || !anonKey) return null
  try {
    const res = await fetchImpl(`${url.replace(/\/$/, '')}/functions/v1/zalo-auth`, { headers: { apikey: anonKey } })
    if (!res.ok) return null
    const body = await res.json()
    return /^\d{5,30}$/.test(body?.appId ?? '') ? body.appId : null
  } catch { return null }
}

/** Address of Zalo's permission page; stores the verifier and state for the callback. */
export async function zaloAuthorizeUrl({ appId, origin, returnTo, storage, local = storage, cryptoImpl = globalThis.crypto, now = Date.now() }) {
  const verifier = randomVerifier(cryptoImpl)
  const state = randomVerifier(cryptoImpl).slice(0, 32)
  storage.setItem(PKCE_KEY, JSON.stringify({ verifier, state, at: now }))
  rememberAuthReturn(local, returnTo)
  const url = new URL('https://oauth.zaloapp.com/v4/permission')
  url.search = new URLSearchParams({ app_id: appId, redirect_uri: zaloRedirect(origin), code_challenge: await pkceChallenge(verifier, cryptoImpl), state }).toString()
  return url.href
}

/** The verifier for a callback, once; null if the state does not match or is stale. */
export function takeZaloVerifier(storage, state, now = Date.now()) {
  try {
    const saved = JSON.parse(storage.getItem(PKCE_KEY) ?? 'null')
    storage.removeItem(PKCE_KEY)
    if (!saved || typeof state !== 'string' || saved.state !== state || !(now - saved.at >= 0 && now - saved.at < PKCE_TTL)) return null
    return saved.verifier
  } catch { return null }
}
