import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateReply } from '../supabase/functions/_shared/assistant/generate.js'
import { generatePlaceAssessment } from '../supabase/functions/_shared/assistant/placeAssessment.js'
import { DEEPSEEK_URL } from '../supabase/functions/_shared/assistant/providers.js'

const args = { message: 'Email tôi là person@example.com, giữ phòng bao lâu?', lang: 'vi', history: [], composed: { intent: 'booking_payment', reply: { text: 'Phòng được giữ 30 phút.', links: [] } } }
const reply = (text, finish = 'stop') => ({ ok: true, json: async () => ({ choices: [{ finish_reason: finish, message: { role: 'assistant', content: text } }] }) })

test('the Colab-trained generator answers first; DeepSeek is not called when it succeeds', async () => {
  const urls = []
  const text = await generateReply(args, { localUrl: 'https://model.example', localToken: 't', deepseekKey: 'sk-ds', fetcher: async (url) => {
    urls.push(url)
    return { ok: true, json: async () => ({ complete: true, text: 'Phòng giữ 30 phút nhé.' }) }
  } })
  assert.equal(text, 'Phòng giữ 30 phút nhé.')
  assert.deepEqual(urls, ['https://model.example/generate'])
})

test('when the trained model fails, DeepSeek answers: thinking off, redacted request, bounded tokens', async () => {
  const calls = []
  const text = await generateReply(args, { localUrl: 'https://model.example', localToken: 't', deepseekKey: 'sk-ds', fetcher: async (url, options) => {
    calls.push(url)
    if (url !== DEEPSEEK_URL) throw new Error('model asleep')
    const body = JSON.parse(options.body)
    assert.equal(options.headers.authorization, 'Bearer sk-ds')
    assert.equal(body.model, 'deepseek-flash')
    assert.deepEqual(body.thinking, { type: 'disabled' })
    assert.equal(body.max_tokens, 600)
    assert.equal(body.messages[0].role, 'system')
    assert.doesNotMatch(options.body, /person@example.com/)
    return reply('Mình giữ phòng cho bạn 30 phút.')
  } })
  assert.equal(text, 'Mình giữ phòng cho bạn 30 phút.')
  assert.deepEqual(calls, ['https://model.example/generate', DEEPSEEK_URL])
})

test('a configured model name is used; Anthropic is tried only after DeepSeek fails', async () => {
  const calls = []
  const text = await generateReply(args, { deepseekKey: 'sk-ds', deepseekModel: 'deepseek-v4-pro', apiKey: 'sk-ant', model: 'claude-x', fetcher: async (url, options) => {
    calls.push([url, JSON.parse(options.body).model])
    if (url === DEEPSEEK_URL) return { ok: false, status: 402 }
    return { ok: true, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Giữ 30 phút.' }] }) }
  } })
  assert.equal(text, 'Giữ 30 phút.')
  assert.deepEqual(calls, [[DEEPSEEK_URL, 'deepseek-v4-pro'], ['https://api.anthropic.com/v1/messages', 'claude-x']])
})

test('cut-off, filtered, linked or failed DeepSeek output keeps FoodTrip\'s own answer', async () => {
  for (const response of [reply('Giữ 30', 'length'), reply('', 'content_filter'), reply('Xem https://x.example', 'stop'), reply('x', 'insufficient_system_resource'), { ok: false, status: 429 }]) {
    assert.equal(await generateReply(args, { deepseekKey: 'sk-ds', fetcher: async () => response }), null)
  }
  assert.equal(await generateReply(args, { deepseekKey: 'sk-ds', fetcher: async () => { throw new Error('timeout') } }), null)
})

test('nothing is sent anywhere without a key, and computed answers never go to a model', async () => {
  const unused = () => { throw new Error('must not call') }
  assert.equal(await generateReply(args, { fetcher: unused }), null)
  assert.equal(await generateReply({ ...args, composed: { intent: 'find_food', reply: { text: 'x' } } }, { deepseekKey: 'sk-ds', fetcher: unused }), null)
})

test('the place assessment also falls back to DeepSeek', async () => {
  const place = { name: 'Phở Thìn', rating: 4.5, ratingCount: 1200, reviews: [{ rating: 5, text: 'Nước dùng đậm.' }] }
  const text = await generatePlaceAssessment(place, 'vi', { deepseekKey: 'sk-ds', fetcher: async (url, options) => {
    assert.equal(url, DEEPSEEK_URL)
    assert.equal(JSON.parse(options.body).max_tokens, 900)
    return reply('Tổng quan: quán được đánh giá cao.')
  } })
  assert.equal(text, 'Tổng quan: quán được đánh giá cao.')
})
