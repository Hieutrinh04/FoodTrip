import test from 'node:test'
import assert from 'node:assert/strict'
import { allowedRedirect, isZaloEmail, zaloEmail, zaloSignIn } from '../supabase/functions/_shared/zaloAuth.js'
import { pkceChallenge, takeZaloVerifier, zaloAuthorizeUrl } from '../src/lib/zaloLogin.js'
import { contactEmail, hasPassword, isZaloAccount } from '../src/lib/profile.js'

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) } }
const VERIFIER = 'a'.repeat(64)
const SITE = 'https://foodtrip.shop'
const REDIRECT = 'https://foodtrip.shop/auth/zalo'

function fakeZalo({ token = { access_token: 'tok' }, profile = { id: '123456', name: 'Lan', picture: { data: { url: 'https://s.zalo.me/a.jpg' } } } } = {}) {
  const calls = []
  return { calls, fetch: async (url, init) => { calls.push({ url, init }); return { json: async () => (String(url).includes('access_token') ? token : profile) } } }
}

function fakeAdmin({ existing } = {}) {
  const users = new Map(existing ? [[existing.email, existing]] : [])
  return {
    users,
    auth: { admin: {
      createUser: async ({ email, app_metadata, user_metadata }) => {
        if (users.has(email)) return { error: { message: 'A user with this email address has already been registered' } }
        users.set(email, { email, app_metadata, user_metadata }); return { data: { user: users.get(email) }, error: null }
      },
      generateLink: async ({ email }) => ({ data: { user: users.get(email), properties: { hashed_token: 'hash-' + email } }, error: null }),
    } },
  }
}

test('placeholder address is stable, secret-keyed and on a never-mailed domain', async () => {
  const a = await zaloEmail('123456', 's1')
  assert.equal(a, await zaloEmail('123456', 's1'))
  assert.notEqual(a, await zaloEmail('123456', 's2'))
  assert.ok(isZaloEmail(a) && a.endsWith('.invalid'))
})

test('only the site callback may receive the code', () => {
  assert.ok(allowedRedirect(REDIRECT, SITE))
  assert.ok(allowedRedirect('http://localhost:5173/auth/zalo', SITE))
  assert.equal(allowedRedirect('https://evil.example/auth/zalo', SITE), false)
  assert.equal(allowedRedirect('https://foodtrip.shop/auth/zalo?x=1', SITE), false)
  assert.equal(allowedRedirect('https://foodtrip.shop/account', SITE), false)
})

test('new Zalo user gets an account and a one-time token hash', async () => {
  const zalo = fakeZalo(); const admin = fakeAdmin()
  const r = await zaloSignIn({ code: 'c', verifier: VERIFIER, redirectUri: REDIRECT }, { fetch: zalo.fetch, admin, appId: '111', secret: 's', siteUrl: SITE })
  assert.equal(r.status, 200)
  assert.match(r.body.tokenHash, /^hash-/)
  const user = admin.users.get(r.body.email)
  assert.equal(user.app_metadata.zalo_id, '123456')
  assert.equal(user.user_metadata.full_name, 'Lan')
  assert.equal(zalo.calls[0].init.headers.secret_key, 's')
  assert.equal(new URLSearchParams(zalo.calls[0].init.body).get('code_verifier'), VERIFIER)
  // Second sign-in reuses the same account.
  const again = await zaloSignIn({ code: 'c2', verifier: VERIFIER, redirectUri: REDIRECT }, { fetch: fakeZalo().fetch, admin, appId: '111', secret: 's', siteUrl: SITE })
  assert.equal(again.status, 200); assert.equal(again.body.email, r.body.email); assert.equal(admin.users.size, 1)
})

test('an account that was not made for this Zalo id is never signed into', async () => {
  const email = await zaloEmail('123456', 's')
  const admin = fakeAdmin({ existing: { email, app_metadata: {}, user_metadata: {} } })
  const r = await zaloSignIn({ code: 'c', verifier: VERIFIER, redirectUri: REDIRECT }, { fetch: fakeZalo().fetch, admin, appId: '111', secret: 's', siteUrl: SITE })
  assert.equal(r.status, 409)
  assert.equal(r.body.tokenHash, undefined)
})

test('rejected code, bad input and missing secrets fail closed', async () => {
  const deps = { admin: fakeAdmin(), appId: '111', secret: 's', siteUrl: SITE }
  assert.equal((await zaloSignIn({ code: 'c', verifier: VERIFIER, redirectUri: REDIRECT }, { ...deps, fetch: fakeZalo({ token: { error: -14002 } }).fetch })).status, 401)
  assert.equal((await zaloSignIn({ code: 'c', verifier: VERIFIER, redirectUri: REDIRECT }, { ...deps, fetch: fakeZalo({ profile: { error: 452 } }).fetch })).status, 401)
  assert.equal((await zaloSignIn({ code: 'c', verifier: 'short', redirectUri: REDIRECT }, { ...deps, fetch: fakeZalo().fetch })).status, 400)
  assert.equal((await zaloSignIn({ code: 'c', verifier: VERIFIER, redirectUri: REDIRECT }, { ...deps, secret: '', fetch: fakeZalo().fetch })).status, 503)
})

test('browser flow: S256 challenge, state checked once, expires', async () => {
  // RFC 7636 appendix B example.
  assert.equal(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  const session = memory(); const local = memory()
  const url = new URL(await zaloAuthorizeUrl({ appId: '111', origin: SITE, returnTo: '/plan', storage: session, local, now: 1000 }))
  assert.equal(url.origin + url.pathname, 'https://oauth.zaloapp.com/v4/permission')
  assert.equal(url.searchParams.get('redirect_uri'), REDIRECT)
  const state = url.searchParams.get('state')
  assert.equal(takeZaloVerifier(session, 'wrong', 2000), null)
  await zaloAuthorizeUrl({ appId: '111', origin: SITE, returnTo: '/plan', storage: session, local, now: 1000 })
  const state2 = JSON.parse(session.getItem('foodtrip:zalo-pkce:v1')).state
  assert.notEqual(state, state2)
  assert.match(takeZaloVerifier(session, state2, 2000), /^[A-Za-z0-9_-]{64}$/)
  assert.equal(takeZaloVerifier(session, state2, 2000), null)
  await zaloAuthorizeUrl({ appId: '111', origin: SITE, returnTo: '/plan', storage: session, local, now: 0 })
  assert.equal(takeZaloVerifier(session, JSON.parse(session.getItem('foodtrip:zalo-pkce:v1')).state, 11 * 60 * 1000), null)
})

test('Zalo accounts show no placeholder email and have no password', () => {
  const zaloUser = { email: 'zabc@zalo.foodtrip.invalid', identities: [{ provider: 'email' }] }
  assert.ok(isZaloAccount(zaloUser))
  assert.equal(contactEmail(zaloUser), '')
  assert.equal(hasPassword(zaloUser), false)
  assert.equal(hasPassword({ email: 'a@b.vn', identities: [{ provider: 'email' }] }), true)
  assert.equal(contactEmail({ email: 'a@b.vn' }), 'a@b.vn')
})
