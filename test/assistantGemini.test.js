import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateReply } from '../supabase/functions/_shared/assistant/generate.js'
import { generatePlaceAssessment } from '../supabase/functions/_shared/assistant/placeAssessment.js'
import { DEEPSEEK_URL, GEMINI_ALIAS, GEMINI_BASE, GEMINI_DEFAULT_MODEL } from '../supabase/functions/_shared/assistant/providers.js'

const args = { message: 'Email tôi là person@example.com, giữ phòng bao lâu?', lang: 'vi', history: [], composed: { intent: 'booking_payment', reply: { text: 'Phòng được giữ 30 phút.', links: [] } } }
const gemini = (text, finishReason = 'STOP', extra = []) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason, content: { role: 'model', parts: [...extra, { text }] } }] }) })
const urlOf = (model) => `${GEMINI_BASE}/${model}:generateContent`

test('Gemini answers when its key is set: key in a header, not the URL; redacted request; system prompt separate', async () => {
  const calls = []
  const text = await generateReply(args, { geminiKey: 'g-key', fetcher: async (url, options) => {
    calls.push(url)
    assert.equal(url, urlOf(GEMINI_DEFAULT_MODEL))
    assert.doesNotMatch(url, /g-key/)
    assert.equal(options.headers['x-goog-api-key'], 'g-key')
    const body = JSON.parse(options.body)
    assert.match(body.systemInstruction.parts[0].text, /FoodTrip/)
    assert.equal(body.contents[0].role, 'user')
    assert.doesNotMatch(options.body, /person@example.com/)
    assert.ok(body.generationConfig.maxOutputTokens >= 600)
    return gemini('Mình giữ phòng cho bạn 30 phút nhé.', 'STOP', [{ text: 'suy nghĩ nội bộ', thought: true }])
  } })
  assert.equal(text, 'Mình giữ phòng cho bạn 30 phút nhé.')
  assert.deepEqual(calls, [urlOf(GEMINI_DEFAULT_MODEL)])
})

test('a retired model name falls back once to the latest alias; GEMINI_MODEL is honoured', async () => {
  const calls = []
  const text = await generateReply(args, { geminiKey: 'g', geminiModel: 'gemini-old', fetcher: async (url) => {
    calls.push(url)
    return url === urlOf('gemini-old') ? { ok: false, status: 404 } : gemini('Giữ 30 phút.')
  } })
  assert.equal(text, 'Giữ 30 phút.')
  assert.deepEqual(calls, [urlOf('gemini-old'), urlOf(GEMINI_ALIAS)])
})

test('cut-off, filtered, linked or failed Gemini output falls through to DeepSeek, then to FoodTrip\'s own answer', async () => {
  for (const bad of [gemini('Giữ 30', 'MAX_TOKENS'), gemini('', 'SAFETY'), gemini('Xem https://x.example'), { ok: false, status: 429 }]) {
    assert.equal(await generateReply(args, { geminiKey: 'g', fetcher: async () => bad }), null)
  }
  const calls = []
  const text = await generateReply(args, { geminiKey: 'g', deepseekKey: 'd', fetcher: async (url) => {
    calls.push(url)
    if (url !== DEEPSEEK_URL) return { ok: false, status: 503 }
    return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'DeepSeek: giữ 30 phút.' } }] }) }
  } })
  assert.equal(text, 'DeepSeek: giữ 30 phút.')
  assert.deepEqual(calls, [urlOf(GEMINI_DEFAULT_MODEL), DEEPSEEK_URL])
})

test('computed answers (find food, plans, costs) never go to Gemini', async () => {
  const unused = () => { throw new Error('must not call') }
  assert.equal(await generateReply({ ...args, composed: { intent: 'find_food', reply: { text: 'x' } } }, { geminiKey: 'g', fetcher: unused }), null)
})

test('the place assessment also uses Gemini', async () => {
  const place = { name: 'Phở Thìn', rating: 4.5, ratingCount: 1200, reviews: [{ rating: 5, text: 'Nước dùng đậm.' }] }
  const text = await generatePlaceAssessment(place, 'vi', { geminiKey: 'g', fetcher: async () => gemini('Tổng quan: quán được đánh giá cao.') })
  assert.equal(text, 'Tổng quan: quán được đánh giá cao.')
})

test('several keys stand in for each other: a key out of quota or revoked hands over to the next', async () => {
  const { geminiKeys } = await import('../supabase/functions/_shared/assistant/providers.js')
  assert.deepEqual(geminiKeys(' k1, k2\nk3;k2 '), ['k1', 'k2', 'k3'])
  const used = []
  const text = await generateReply(args, { geminiKey: 'k1,k2,k3', fetcher: async (url, options) => {
    used.push(options.headers['x-goog-api-key'])
    if (options.headers['x-goog-api-key'] === 'k1') return { ok: false, status: 429 }
    if (options.headers['x-goog-api-key'] === 'k2') return { ok: false, status: 403 }
    return gemini('Key thứ ba trả lời: giữ 30 phút.')
  } })
  assert.equal(text, 'Key thứ ba trả lời: giữ 30 phút.')
  assert.deepEqual(used, ['k1', 'k2', 'k3'])
})

test('a bad request is not retried with other keys (it would fail the same way)', async () => {
  const used = []
  assert.equal(await generateReply(args, { geminiKey: 'k1,k2', fetcher: async (url, options) => { used.push(options.headers['x-goog-api-key']); return { ok: false, status: 400 } } }), null)
  assert.deepEqual(used, ['k1'])
})

test('grounding: the chosen FAQ answer first, the trained retriever\'s hits, and only the intents they belong to', async () => {
  const { grounding } = await import('../supabase/functions/_shared/assistant/generate.js')
  const { INTENTS } = await import('../supabase/functions/_shared/assistant/intents.js')
  const g = grounding({ message: 'còn cái kia thì sao', question: 'đổi mật khẩu', lang: 'vi',
    composed: { intent: 'account', faq: 'account-password' }, hits: [{ id: 'account-avatar', score: 0.45 }, { id: 'refund-policy', score: 0.1 }] })
  assert.equal(g.facts[0].question, 'đổi mật khẩu')
  assert.ok(g.facts.some((f) => f.question === 'đổi ảnh đại diện'))
  assert.ok(!g.facts.some((f) => /hoàn/.test(f.question)), 'weak retriever hits are left out')
  assert.ok(g.facts.length <= 4)
  assert.deepEqual(g.knowledge.map((k) => k.topic), ['account'])
  assert.ok(g.knowledge.length < INTENTS.filter((i) => i.answer).length)
})

test('an invalid key (400 API_KEY_INVALID) hands over to the next key', async () => {
  const used = []
  const text = await generateReply(args, { geminiKey: 'bad,good', fetcher: async (url, options) => {
    used.push(options.headers['x-goog-api-key'])
    if (options.headers['x-goog-api-key'] === 'bad') return { ok: false, status: 400, text: async () => '{"error":{"status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}' }
    return gemini('Giữ 30 phút.')
  } })
  assert.equal(text, 'Giữ 30 phút.')
  assert.deepEqual(used, ['bad', 'good'])
})
