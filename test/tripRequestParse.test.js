import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseTripRequest, readTripJson, TRIP_PROMPT } from '../supabase/functions/_shared/tripRequestParse.js'
import { GEMINI_BASE, GEMINI_DEFAULT_MODEL } from '../supabase/functions/_shared/assistant/providers.js'
import { withLocalGaps } from '../src/lib/tripRequest.js'
import { parseTripRequestLocally } from '../src/lib/tripRequestLocal.js'

const cities = [{ id: 'dalat', name: 'Đà Lạt' }, { id: 'hoian', name: 'Hội An' }]
const places = [{ id: 'p1', name: 'Lẩu Gà Lá É', city: 'dalat', category: 'food' }]
const gemini = (obj, finishReason = 'STOP') => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason, content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] } }] }) })

test('Gemini reads the request in JSON mode, grounded on FoodTrip\'s own candidates, with personal data removed', async () => {
  let sent
  const out = await parseTripRequest('3 ngày ở Đà Lạt 2 người 3 triệu, gọi 0901234567', cities, places, { geminiKey: 'g', fetcher: async (url, options) => {
    sent = { url, body: JSON.parse(options.body) }
    return gemini({ cityId: 'dalat', destinationQuery: 'Đà Lạt', placeIds: [], duration: 3, budgetPerPerson: 3000000, people: 2, transport: 'bike', prefs: ['coffee'] })
  } })
  assert.equal(sent.url, `${GEMINI_BASE}/${GEMINI_DEFAULT_MODEL}:generateContent`)
  assert.equal(sent.body.generationConfig.responseMimeType, 'application/json')
  assert.equal(sent.body.generationConfig.temperature, 0)
  assert.match(sent.body.contents[0].parts[0].text, /cityCandidates: \[\{"id":"dalat"/)
  assert.doesNotMatch(sent.body.contents[0].parts[0].text, /0901234567/)
  assert.deepEqual(out, { cityId: 'dalat', destinationQuery: 'Đà Lạt', placeIds: [], duration: 3, budgetPerPerson: 3000000, people: 2, transport: 'bike', prefs: ['coffee'], source: 'model' })
})

test('the prompt keeps the planner\'s rule: a bare amount is per person, only a stated group total is divided', () => {
  assert.match(TRIP_PROMPT, /A bare amount is per person/)
  assert.match(TRIP_PROMPT, /"2 người 3 triệu" -> 3000000/)
})

test('only valid fields survive: ids we offered, numbers in range, known transports and tastes', () => {
  const out = readTripJson('```json\n{"cityId":"paris","destinationQuery":"Paris","placeIds":["p1","x"],"duration":40,"budgetPerPerson":"2000000","people":0,"transport":"rocket","prefs":["coffee","golf","coffee"]}\n```', cities, places)
  assert.deepEqual(out, { cityId: null, destinationQuery: 'Paris', placeIds: ['p1'], duration: null, budgetPerPerson: 2000000, people: null, transport: null, prefs: ['coffee'] })
  assert.equal(readTripJson('not json', cities, places), null)
  assert.equal(readTripJson('[1,2]', cities, places), null)
})

test('no model configured, or the model failing, is reported so the browser reads the request itself', async () => {
  assert.deepEqual(await parseTripRequest('3 ngày Đà Lạt', cities, places, {}), { error: 'missing-api-key' })
  assert.deepEqual(await parseTripRequest('3 ngày Đà Lạt', cities, places, { geminiKey: 'g', fetcher: async () => ({ ok: false, status: 500 }) }), { error: 'model-failed' })
  assert.deepEqual(await parseTripRequest('3 ngày Đà Lạt', cities, places, { geminiKey: 'g', fetcher: async () => gemini('{"cityId":', 'MAX_TOKENS') }), { error: 'model-failed' })
})

test('fields the model left empty are taken from the pattern reader; the model wins where both read one', () => {
  const text = 'Đi Đà Lạt 3 ngày 2 người đi xe máy thích cà phê'
  const local = parseTripRequestLocally(text)
  const merged = withLocalGaps({ cityId: 'dalat', destinationQuery: 'Đà Lạt', placeIds: [], duration: 2, budgetPerPerson: null, people: null, transport: null, prefs: [], source: 'model' }, local)
  assert.equal(merged.duration, 2, 'the model\'s value stands')
  assert.equal(merged.people, local.people)
  assert.equal(merged.transport, 'bike')
  assert.deepEqual(merged.prefs, local.prefs)
  assert.equal(merged.source, 'model')
  assert.equal(merged.empty, false)
  assert.equal(withLocalGaps({ cityId: null, destinationQuery: null, placeIds: [], prefs: [] }, parseTripRequestLocally('xin chào')).empty, true)
})
