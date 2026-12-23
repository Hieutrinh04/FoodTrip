// Zalo sign-in (OAuth v4 with PKCE). Supabase Auth has no Zalo provider, so the
// zalo-auth function exchanges the code itself, then signs the person in to a
// Supabase account tied to their Zalo id through app_metadata (which users
// cannot edit). Zalo does not share an email address, so the account gets an
// unguessable placeholder address on a .invalid domain: nothing is ever mailed
// there (notification emails skip reserved domains).

export const ZALO_TOKEN_URL = 'https://oauth.zaloapp.com/v4/access_token'
export const ZALO_PROFILE_URL = 'https://graph.zalo.me/v2.0/me?fields=id,name,picture'
export const ZALO_EMAIL_DOMAIN = 'zalo.foodtrip.invalid'

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Placeholder address for a Zalo id, keyed with the app secret so nobody can pre-register it. */
export async function zaloEmail(zaloId, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`zalo:${zaloId}`))
  return `z${hex(mac).slice(0, 24)}@${ZALO_EMAIL_DOMAIN}`
}

export const isZaloEmail = (email) => typeof email === 'string' && email.toLowerCase().endsWith(`@${ZALO_EMAIL_DOMAIN}`)

/** Only this site's own callback page may receive the code. */
export function allowedRedirect(value, siteUrl) {
  try {
    const url = new URL(value)
    if (url.pathname !== '/auth/zalo' || url.search || url.hash) return false
    if (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)) return true
    return url.protocol === 'https:' && url.origin === new URL(siteUrl).origin
  } catch { return false }
}

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/**
 * The whole exchange. deps: { fetch, admin, appId, secret, siteUrl }.
 * Returns { status, body }; body.tokenHash is a one-time magic-link hash the
 * browser trades for a session with verifyOtp.
 */
export async function zaloSignIn({ code, verifier, redirectUri }, { fetch: fetchImpl, admin, appId, secret, siteUrl }) {
  if (!appId || !secret) return { status: 503, body: { error: 'zalo-not-configured' } }
  const codeText = text(code, 2048)
  const verifierText = text(verifier, 200)
  if (!codeText || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifierText)) return { status: 400, body: { error: 'bad-request' } }
  if (!allowedRedirect(redirectUri, siteUrl)) return { status: 400, body: { error: 'bad-redirect' } }

  let token
  try {
    const res = await fetchImpl(ZALO_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', secret_key: secret },
      body: new URLSearchParams({ app_id: appId, code: codeText, code_verifier: verifierText, grant_type: 'authorization_code' }),
    })
    token = await res.json()
  } catch { return { status: 502, body: { error: 'zalo-unreachable' } } }
  if (!token?.access_token) return { status: 401, body: { error: 'zalo-code-rejected' } }

  let profile
  try {
    const res = await fetchImpl(ZALO_PROFILE_URL, { headers: { access_token: token.access_token } })
    profile = await res.json()
  } catch { return { status: 502, body: { error: 'zalo-unreachable' } } }
  const zaloId = text(profile?.id, 64)
  if (!/^\d{1,40}$/.test(zaloId) || (profile?.error && profile.error !== 0)) return { status: 401, body: { error: 'zalo-profile-failed' } }

  const email = await zaloEmail(zaloId, secret)
  const name = text(profile.name, 60)
  const avatar = text(profile.picture?.data?.url, 500)
  const created = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { zalo_id: zaloId },
    user_metadata: { full_name: name, avatar_url: avatar, sign_in_provider: 'zalo' },
  })
  if (created.error && !/already|exists|registered/i.test(created.error.message ?? created.error.code ?? '')) {
    return { status: 500, body: { error: 'account-failed' } }
  }

  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  const user = link.data?.user
  const tokenHash = link.data?.properties?.hashed_token
  if (link.error || !user || !tokenHash) return { status: 500, body: { error: 'session-failed' } }
  // The account must be the one this function made for this Zalo id.
  if (user.app_metadata?.zalo_id !== zaloId) return { status: 409, body: { error: 'account-conflict' } }
  return { status: 200, body: { tokenHash, email } }
}
