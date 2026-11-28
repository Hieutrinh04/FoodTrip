import test from 'node:test'
import assert from 'node:assert/strict'
import { confirmationRedirect, consumeAuthReturn, registerWithEmail, rememberAuthReturn, resendConfirmation, safeAuthReturn } from '../src/lib/authEmail.js'

function storage() {
  const data = new Map()
  return { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key), data }
}

test('registration asks Supabase Auth to send its confirmation link to this app', async () => {
  const store = storage(); let payload
  const auth = { signUp: async (args) => { payload = args; return { data: { session: null }, error: null } } }
  const result = await registerWithEmail(auth, { email: ' customer@example.test ', password: 'fixture-password', displayName: ' Khách thử ', origin: 'https://foodtrip.example.test', returnTo: '/plan?city=hanoi', storage: store })
  assert.deepEqual(payload, { email: 'customer@example.test', password: 'fixture-password', options: { emailRedirectTo: 'https://foodtrip.example.test/auth/confirm', data: { full_name: 'Khách thử' } } })
  assert.deepEqual(result, { error: null, signedIn: false })
  assert.equal(consumeAuthReturn(store), '/plan?city=hanoi')
  assert.equal(consumeAuthReturn(store), '/account', 'a return page is consumed only once')
  assert.doesNotMatch(JSON.stringify([...store.data]), /fixture-password|customer@example/)
})

test('resend is a signup confirmation, keeps the same callback, and does not sign in', async () => {
  let payload
  const result = await resendConfirmation({ resend: async (args) => { payload = args; return { error: null } } }, { email: 'test@example.test', origin: 'http://localhost:5173', returnTo: '/saved', storage: storage() })
  assert.equal(result.error, null)
  assert.deepEqual(payload, { type: 'signup', email: 'test@example.test', options: { emailRedirectTo: 'http://localhost:5173/auth/confirm' } })
})

test('email errors are propagated without pretending mail was sent or storing a return page', async () => {
  const store = storage()
  const auth = { signUp: async () => ({ data: {}, error: { code: 'email_address_not_authorized', message: 'Private provider detail' } }), resend: async () => ({ error: { code: 'over_email_send_rate_limit' } }) }
  const input = { email: 'test@example.test', password: 'fixture', origin: 'https://foodtrip.example.test', storage: store }
  assert.equal((await registerWithEmail(auth, input)).error, 'email_address_not_authorized')
  assert.equal(store.data.size, 0)
  assert.equal((await resendConfirmation(auth, input)).error, 'over_email_send_rate_limit')
  assert.equal(store.data.size, 0)
  assert.equal((await registerWithEmail(null, input)).error, 'no-supabase')
})

test('return paths cannot redirect away from FoodTrip, leak URL fragments, or survive expiration', () => {
  for (const path of ['https://evil.example', '//evil.example', '/\\evil.example', '/\nevil', '/auth/confirm', '/reset-password', null]) assert.equal(safeAuthReturn(path), '/account', String(path))
  assert.equal(safeAuthReturn('/explore?city=hanoi#access_token=fixture'), '/explore?city=hanoi')
  const store = storage()
  rememberAuthReturn(store, '/saved', 1000)
  assert.equal(consumeAuthReturn(store, 1000 + 25 * 60 * 60 * 1000), '/account')
  rememberAuthReturn(store, '/saved', 1000)
  assert.equal(consumeAuthReturn(store, 999), '/account')
  assert.throws(() => confirmationRedirect('http://unsecured.example.test'), /invalid-origin/)
  assert.throws(() => confirmationRedirect('javascript:alert(1)'), /invalid-origin/)
  assert.doesNotThrow(() => rememberAuthReturn({ setItem() { throw new Error('storage denied') } }, '/saved'))
})

test('social sign-in: callback address, return page, provider options and switches', async () => {
  const { oauthRedirect, signInWithProvider, enabledProviders, safeAuthReturn, consumeAuthReturn } = await import('../src/lib/authEmail.js')
  assert.equal(oauthRedirect('http://localhost:5173'), 'http://localhost:5173/auth/callback')
  assert.equal(oauthRedirect('https://foodtrip.example'), 'https://foodtrip.example/auth/callback')
  assert.throws(() => oauthRedirect('http://evil.example'), /invalid-origin/)
  assert.equal(safeAuthReturn('/auth/callback'), '/account', 'never come back to the callback itself')

  const store = new Map()
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) ?? null, removeItem: (k) => store.delete(k) }
  let call
  const auth = { signInWithOAuth: async (args) => { call = args; return { error: null } } }
  assert.deepEqual(await signInWithProvider(auth, 'google', { origin: 'http://localhost:5173', returnTo: '/tour/abc?x=1', storage }), { error: null })
  assert.equal(call.provider, 'google')
  assert.equal(call.options.redirectTo, 'http://localhost:5173/auth/callback')
  assert.equal(call.options.queryParams.prompt, 'select_account')
  assert.equal(consumeAuthReturn(storage), '/tour/abc?x=1', 'comes back to the page it started from')
  await signInWithProvider(auth, 'facebook', { origin: 'http://localhost:5173', returnTo: '/', storage })
  assert.match(call.options.scopes, /email/)
  const off = { signInWithOAuth: async () => ({ error: { message: 'Unsupported provider: provider is not enabled' } }) }
  assert.match((await signInWithProvider(off, 'facebook', { origin: 'http://localhost:5173', returnTo: '/', storage })).error, /not enabled/)

  const settings = (body, ok = true) => async () => ({ ok, json: async () => body })
  assert.deepEqual(await enabledProviders('https://x.supabase.co/', 'k', settings({ external: { google: true, facebook: false } })), { google: true, facebook: false, known: true })
  assert.deepEqual(await enabledProviders('https://x.supabase.co', 'k', settings({}, false)), { google: false, facebook: false, known: false })
  assert.deepEqual(await enabledProviders('https://x.supabase.co', 'k', async () => { throw new Error('offline') }), { google: false, facebook: false, known: false })
})
