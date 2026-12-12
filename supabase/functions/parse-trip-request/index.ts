// "Điền tự động" on the planner: a free-text trip request → planner fields.
//
// POST { text, cityCandidates?, placeCandidates? } → { cityId, destinationQuery, placeIds,
//   duration, budgetPerPerson, people, transport, prefs, source: 'model' } or { error }
//
// The browser retrieves the grounding candidates from FoodTrip's own data
// (src/lib/knowledgeBase.js). A hosted model reads the request (GEMINI_API_KEY first,
// then DEEPSEEK_API_KEY, then ANTHROPIC_API_KEY + ASSISTANT_CHAT_MODEL); every field is
// checked in _shared/tripRequestParse.js. On { error } the browser reads the request itself.

import { jsonResponse, handleOptions } from '../_shared/cors.ts'
import { parseTripRequest } from '../_shared/tripRequestParse.js'

Deno.serve(async (req) => {
  const preflight = handleOptions(req)
  if (preflight) return preflight
  if (req.method !== 'POST') return jsonResponse({ error: 'method-not-allowed' }, { status: 405 })

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return jsonResponse({ error: 'invalid-json' }, { status: 400 }) }
  const text = typeof body?.text === 'string' ? body.text : ''
  if (!text.trim() || text.length > 1000) return jsonResponse({ error: 'missing-text' }, { status: 400 })

  const parsed = await parseTripRequest(text, body.cityCandidates as [], body.placeCandidates as [], {
    geminiKey: Deno.env.get('GEMINI_API_KEY'), geminiModel: Deno.env.get('GEMINI_MODEL'),
    deepseekKey: Deno.env.get('DEEPSEEK_API_KEY'), deepseekModel: Deno.env.get('DEEPSEEK_MODEL'),
    apiKey: Deno.env.get('ANTHROPIC_API_KEY'), model: Deno.env.get('ASSISTANT_CHAT_MODEL'),
  })
  return jsonResponse(parsed)
})
