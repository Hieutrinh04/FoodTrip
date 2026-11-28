import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conversationTitle, storableState, worthSaving, KEEP_MESSAGES } from '../src/lib/assistantHistory.js'

test('a saved conversation leaves out the person\'s bookings, hand-offs and errors', () => {
  const messages = [
    { from: 'user', text: 'đơn của tôi' },
    { from: 'bot', account: { lines: ['FT… 1.050.000đ'] }, reply: { text: 'Đơn của bạn' } },
    { from: 'bot', handedOff: true, reply: { text: 'Đã gửi' } },
    { from: 'bot', error: true, reply: { text: 'lỗi' } },
    { from: 'bot', reply: { text: 'Giữ phòng 30 phút' } },
    { from: 'system', text: 'x' },
    null,
  ]
  const kept = storableState({ messages, trip: { cityId: 'dalat' } })
  // The answer stays; the bookings it listed do not.
  assert.deepEqual(kept.messages.map((m) => m.reply?.text ?? m.text), ['đơn của tôi', 'Đơn của bạn', 'Giữ phòng 30 phút'])
  assert.ok(kept.messages.every((m) => !('account' in m)))
  assert.ok(!JSON.stringify(kept).includes('1.050.000'))
  assert.deepEqual(kept.trip, { cityId: 'dalat' })
  assert.equal(kept.pending, null)
})

test('only the latest messages are kept', () => {
  const messages = Array.from({ length: KEEP_MESSAGES + 10 }, (_, i) => ({ from: 'user', text: `câu ${i}` }))
  const kept = storableState({ messages }).messages
  assert.equal(kept.length, KEEP_MESSAGES)
  assert.equal(kept[0].text, 'câu 10')
})

test('the title is the first question, shortened', () => {
  assert.equal(conversationTitle([{ from: 'bot', reply: {} }, { from: 'user', text: '  giữ   phòng bao lâu ' }]), 'giữ phòng bao lâu')
  const long = conversationTitle([{ from: 'user', text: 'a'.repeat(200) }])
  assert.equal(long.length, 80)
  assert.ok(long.endsWith('…'))
  assert.equal(conversationTitle([]), null)
})

test('a conversation is saved only once something was asked', () => {
  assert.equal(worthSaving([]), false)
  assert.equal(worthSaving([{ from: 'bot', reply: {} }]), false)
  assert.equal(worthSaving([{ from: 'user', text: 'xin chào' }]), true)
})
