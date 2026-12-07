import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PASSWORD_MIN, passwordChecks, passwordProblem, passwordStrength } from '../src/lib/passwordPolicy.js'
import { passwordError } from '../src/lib/profile.js'

test('a password needs 8 characters, a letter and a digit', () => {
  assert.equal(PASSWORD_MIN, 8)
  assert.equal(passwordProblem('abc123'), 'length')
  assert.equal(passwordProblem('12345679'), 'letter')
  assert.equal(passwordProblem('banhmiphuong'), 'digit')
  assert.equal(passwordProblem('banhmi2026'), null)
  assert.equal(passwordProblem('Phở bò 2026'), null, 'Vietnamese letters count as letters')
})

test('common passwords and the email name are refused', () => {
  assert.equal(passwordProblem('Password123'), 'common')
  assert.equal(passwordProblem('foodtrip123'), 'common')
  assert.equal(passwordProblem('aaaaaaaa1'), null)
  assert.equal(passwordProblem('11111111'), 'letter')
  assert.equal(passwordProblem('minhhieu2026', { email: 'minhhieu@example.com' }), 'email')
  assert.equal(passwordProblem('banhmi2026', { email: 'minhhieu@example.com' }), null)
})

test('strength grows with length, mixed case and symbols; broken rules stay weak', () => {
  assert.equal(passwordStrength(''), 0)
  assert.equal(passwordStrength('abc'), 0)
  assert.equal(passwordStrength('password123'), 1)
  assert.equal(passwordStrength('banhmi2026'), 1)
  assert.ok(passwordStrength('BanhMi-Phuong-2026') >= 3)
  assert.ok(passwordStrength('BanhMi-Phuong-2026') > passwordStrength('banhmi2026'))
  assert.equal(passwordChecks('x').length, 5)
})

test('the account form uses the same rule', () => {
  assert.equal(passwordError('banhmi2026', 'banhmi2026'), null)
  assert.equal(passwordError('secret1', 'secret1'), 'password')
  assert.equal(passwordError('banhmi2026', 'banhmi2027'), 'confirm')
})
