import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lightEffects, MOTION_KEY, effectiveMotion, nextMotionChoice, readMotionChoice, saveMotionChoice } from '../src/lib/motionPreference.js'

function memoryStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }
}

test('auto follows the device; the visitor’s on/off wins over it', () => {
  assert.equal(effectiveMotion('auto', true), 'off')
  assert.equal(effectiveMotion('auto', false), 'on')
  assert.equal(effectiveMotion('on', true), 'on', 'a machine with Windows animations off can still turn the site’s effects on')
  assert.equal(effectiveMotion('off', false), 'off')
  assert.equal(effectiveMotion(undefined, false), 'on')
})

test('the button cycles auto → on → off → auto', () => {
  assert.deepEqual([nextMotionChoice('auto'), nextMotionChoice('on'), nextMotionChoice('off'), nextMotionChoice('junk')], ['on', 'off', 'auto', 'auto'])
})

test('the choice is remembered, auto leaves nothing stored, junk reads as auto', () => {
  const s = memoryStorage()
  assert.equal(readMotionChoice(s), 'auto')
  saveMotionChoice('on', s)
  assert.equal(s.m.get(MOTION_KEY), 'on')
  assert.equal(readMotionChoice(s), 'on')
  saveMotionChoice('auto', s)
  assert.equal(s.m.has(MOTION_KEY), false)
  s.setItem(MOTION_KEY, 'sideways')
  assert.equal(readMotionChoice(s), 'auto')
  const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(readMotionChoice(broken), 'auto')
  assert.doesNotThrow(() => saveMotionChoice('on', broken))
})

test('limited hardware or data saver reduce decorative layers only', () => {
  assert.equal(lightEffects({}), false)
  assert.equal(lightEffects({ hardwareConcurrency: 8, deviceMemory: 8 }), false)
  assert.equal(lightEffects({ hardwareConcurrency: 4 }), true)
  assert.equal(lightEffects({ deviceMemory: 2 }), true)
  assert.equal(lightEffects({ connection: { saveData: true } }), true)
})
