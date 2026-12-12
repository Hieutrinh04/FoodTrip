import { test } from 'node:test'
import assert from 'node:assert/strict'
import { combineReadings, MODEL_SURE_FROM, RULES_UNSURE_BELOW } from '../supabase/functions/_shared/assistant/combine.js'
import { ruleIntent } from '../supabase/functions/_shared/assistant/rules.js'

const slots = [{ type: 'DEST', text: 'Đà Lạt' }]

test('the rules keep the intent when they are sure, even against a sure model', () => {
  const out = combineReadings({ intent: 'booking_payment', confidence: 0.9 }, { intent: 'refund', confidence: 0.99, slots })
  assert.deepEqual(out, { intent: 'booking_payment', confidence: 0.9, source: 'rules', slots })
})

test('where the rules are unsure, a sure model decides', () => {
  const out = combineReadings({ intent: 'out_of_scope', confidence: 0.3 }, { intent: 'plan_trip', confidence: MODEL_SURE_FROM, slots })
  assert.deepEqual(out, { intent: 'plan_trip', confidence: MODEL_SURE_FROM, source: 'model', slots })
})

test('an unsure model does not replace an unsure rule', () => {
  const out = combineReadings({ intent: 'refund', confidence: RULES_UNSURE_BELOW - 0.01 }, { intent: 'plan_trip', confidence: MODEL_SURE_FROM - 0.01 })
  assert.equal(out.intent, 'refund')
  assert.equal(out.source, 'rules')
})

test('a food request stays a food request whatever the model says', () => {
  const rule = { intent: 'find_food', confidence: 0.5 }
  assert.equal(combineReadings(rule, { intent: 'website_help', confidence: 0.99 }).intent, 'find_food')
})

test('without the model (not configured, asleep or failing) the rules answer alone', () => {
  const rule = ruleIntent('hoàn tiền thế nào')
  assert.deepEqual(combineReadings(rule, null), { ...rule, source: 'rules', slots: [] })
})

test('an unsure retriever answers only when word matching is sure of the same FAQ entry', async () => {
  const { composeReply } = await import('../supabase/functions/_shared/assistant/reply.js')
  const reading = { intent: 'account', confidence: 0.95 }
  const agree = composeReply('đổi mật khẩu', reading, 'vi', { hits: [{ id: 'account-password', score: 0.4 }], threshold: 0.56 })
  assert.equal(agree.faq, 'account-password')
  const disagree = composeReply('đổi mật khẩu', reading, 'vi', { hits: [{ id: 'account-delete', score: 0.4 }], threshold: 0.56 })
  assert.equal(disagree.faq, null)
  const sure = composeReply('câu hỏi lạ', reading, 'vi', { hits: [{ id: 'account-avatar', score: 0.7 }], threshold: 0.56 })
  assert.equal(sure.faq, 'account-avatar')
})
