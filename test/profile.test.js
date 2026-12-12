import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emailError, hasPassword, passwordError, profileError, profileOf, profileUpdate } from '../src/lib/profile.js'

test('the account name comes from sign-up or a Google/Facebook profile, the phone as digits', () => {
  assert.deepEqual(profileOf({ user_metadata: { full_name: '  Trịnh   Hiếu ', phone: '090 123.4567' } }), { name: 'Trịnh Hiếu', phone: '0901234567' })
  assert.deepEqual(profileOf({ user_metadata: { name: 'Google Name' } }), { name: 'Google Name', phone: '' })
  assert.deepEqual(profileOf(null), { name: '', phone: '' })
})

test('a name is required; a phone is optional but must be a Vietnamese mobile', () => {
  assert.equal(profileError({ name: 'An', phone: '' }), null)
  assert.equal(profileError({ name: 'An', phone: '+84901234567' }), null)
  assert.equal(profileError({ name: ' ', phone: '' }), 'name')
  assert.equal(profileError({ name: 'x'.repeat(61), phone: '' }), 'name')
  assert.equal(profileError({ name: 'An', phone: '12345' }), 'phone')
  assert.equal(profileError({ name: 'An', phone: '0201234567' }), 'phone')
})

test('saved details are trimmed and an emptied phone is removed', () => {
  assert.deepEqual(profileUpdate({ name: ' An  Bình ', phone: '090-123-4567' }), { full_name: 'An Bình', phone: '0901234567' })
  assert.deepEqual(profileUpdate({ name: 'An', phone: '' }), { full_name: 'An', phone: null })
})

test('a new email must be valid and different; a new password long enough and repeated', () => {
  assert.equal(emailError('new@example.test', 'old@example.test'), null)
  assert.equal(emailError('OLD@example.test', 'old@example.test'), 'same-email')
  assert.equal(emailError('not-an-email', 'old@example.test'), 'email')
  assert.equal(passwordError('secret12', 'secret12'), null)
  assert.equal(passwordError('12345', '12345'), 'password')
  assert.equal(passwordError('secret12', 'secret13'), 'confirm')
})

test('only email accounts have a FoodTrip password to change', () => {
  assert.equal(hasPassword({ identities: [{ provider: 'email' }] }), true)
  assert.equal(hasPassword({ identities: [{ provider: 'google' }], app_metadata: { provider: 'google' } }), false)
  assert.equal(hasPassword({ identities: [{ provider: 'google' }, { provider: 'email' }] }), true)
})
