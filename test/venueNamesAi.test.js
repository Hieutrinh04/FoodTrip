import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aiVenueNames, readVenueNames } from '../supabase/functions/_shared/venueNamesAi.js'

const caption = 'Ghé Quán Ốc Đào ở Quận 1 ăn ốc hương rang muối, ngon quên lối về #saigonfood'
const gemini = (obj) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(obj) }] } }] }) })

test('a name is kept only when it is written in the video\'s own text', () => {
  const out = readVenueNames(JSON.stringify({ venues: [
    { name: 'Quán Ốc Đào', city: 'Quận 1' },
    { name: 'Ốc Oanh Vĩnh Khánh', city: 'Quận 4' }, // invented: not in the caption
    { name: 'phở', city: null }, // a dish, one word
    { name: 'quan oc dao', city: null }, // the same venue again
  ] }), caption)
  assert.deepEqual(out, [{ name: 'Quán Ốc Đào', city: 'Quận 1' }])
})

test('an invented city is dropped, the name stays', () => {
  assert.deepEqual(readVenueNames('{"venues":[{"name":"Quán Ốc Đào","city":"Hà Nội"}]}', caption), [{ name: 'Quán Ốc Đào', city: null }])
  assert.deepEqual(readVenueNames('not json', caption), [])
  assert.deepEqual(readVenueNames('{"venues":"x"}', caption), [])
})

test('Gemini is asked in JSON mode with the text as data; nothing is sent without a key', async () => {
  let body
  const out = await aiVenueNames([caption, '', null], { geminiKey: 'g', fetcher: async (url, options) => {
    body = JSON.parse(options.body)
    return gemini({ venues: [{ name: 'Quán Ốc Đào', city: 'Quận 1' }] })
  } })
  assert.equal(body.generationConfig.responseMimeType, 'application/json')
  assert.match(body.systemInstruction.parts[0].text, /exactly as they are written/)
  assert.match(body.contents[0].parts[0].text, /Quán Ốc Đào/)
  assert.deepEqual(out, [{ name: 'Quán Ốc Đào', city: 'Quận 1' }])
  assert.deepEqual(await aiVenueNames([caption], { fetcher: () => { throw new Error('must not call') } }), [])
})
