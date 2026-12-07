import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_TOASTS, pushToast, toastDuration, toastText } from '../src/lib/toasts.js'

test('toastText picks the visitor language, then Vietnamese', () => {
  assert.equal(toastText('Đã lưu'), 'Đã lưu')
  assert.equal(toastText({ vi: 'Đã lưu', en: 'Saved' }, 'en'), 'Saved')
  assert.equal(toastText({ vi: 'Đã lưu', en: 'Saved' }, 'vi'), 'Đã lưu')
  assert.equal(toastText({ vi: 'Đã lưu' }, 'en'), 'Đã lưu')
  assert.equal(toastText(null), '')
})

test('toastDuration keeps errors and long messages longer, within a cap', () => {
  assert.equal(toastDuration('success', 'ngắn'), 3500)
  assert.ok(toastDuration('error', 'ngắn') > toastDuration('success', 'ngắn'))
  assert.ok(toastDuration('success', 'x'.repeat(80)) > 3500)
  assert.equal(toastDuration('success', 'x'.repeat(1000)), 6500)
})

test('pushToast replaces the same notice and keeps only the newest few', () => {
  let list = pushToast([], { id: 1, kind: 'success', message: { vi: 'Đã lưu', en: 'Saved' } })
  list = pushToast(list, { id: 2, kind: 'success', message: 'Đã lưu' })
  assert.deepEqual(list.map((t) => t.id), [2])
  list = pushToast(list, { id: 3, kind: 'error', message: 'Đã lưu' })
  assert.deepEqual(list.map((t) => t.id), [2, 3])
  for (let id = 4; id < 10; id++) list = pushToast(list, { id, kind: 'info', message: `n${id}` })
  assert.equal(list.length, MAX_TOASTS)
  assert.deepEqual(list.map((t) => t.id), [7, 8, 9])
})
