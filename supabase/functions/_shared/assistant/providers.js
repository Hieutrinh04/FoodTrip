// Hosted language models the assistant may fall back to when the model trained
// on Colab is not deployed or does not answer. Each call returns the reply text,
// or null on any failure, timeout, truncation or filtered output, so the caller
// keeps FoodTrip's own grounded answer.

export const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions'
// The current fast model (api-docs.deepseek.com, read 2026-11-25). Override with DEEPSEEK_MODEL.
export const DEEPSEEK_DEFAULT_MODEL = 'deepseek-flash'

/** DeepSeek's OpenAI-format chat API, with thinking off so a reply fits the chat's time budget. */
export async function deepseekText({ apiKey, model, system, user, maxTokens, timeoutMs, json = false, fetcher = fetch }) {
  if (!apiKey) return null
  try {
    const res = await fetcher(DEEPSEEK_URL, {
      method: 'POST', signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || DEEPSEEK_DEFAULT_MODEL, max_tokens: maxTokens, temperature: 0.5, stream: false,
        thinking: { type: 'disabled' },
        ...(json ? { response_format: { type: 'json_object' } } : {}),
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
    })
    if (!res.ok) return null
    const out = await res.json()
    const choice = out?.choices?.[0]
    // Anything but a natural stop (length, content_filter, insufficient_system_resource, aborted) is incomplete.
    if (choice?.finish_reason !== 'stop') return null
    const text = typeof choice.message?.content === 'string' ? choice.message.content.trim() : ''
    return text || null
  } catch { return null }
}

/** Anthropic's Messages API, kept as a further option for projects that configure it. */
export async function anthropicText({ apiKey, model, system, user, maxTokens, timeoutMs, fetcher = fetch }) {
  if (!apiKey || !model) return null
  try {
    const res = await fetcher('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
    })
    if (!res.ok) return null
    const out = await res.json()
    if (out?.stop_reason !== 'end_turn') return null
    const text = (Array.isArray(out.content) ? out.content : []).filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n').trim()
    return text || null
  } catch { return null }
}

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
// The fastest current model (Gemini models page, read 2026-11-27; thinking defaults to
// "minimal", so a reply fits the chat's time budget). Override with GEMINI_MODEL. If the
// name is retired (404), the documented "latest" alias is tried once instead.
export const GEMINI_DEFAULT_MODEL = 'gemini-3.5-flash-lite'
export const GEMINI_ALIAS = 'gemini-flash-latest'

/** GEMINI_API_KEY may hold several keys (comma or newline separated) that stand in for each other. */
export function geminiKeys(value) {
  return [...new Set(String(value ?? '').split(/[\s,;]+/).map((k) => k.trim()).filter(Boolean))].slice(0, 5)
}

// Worth another key: quota or rate limit (429), a revoked or restricted key (401/403), a busy server (5xx).
const NEXT_KEY = new Set([401, 403, 429, 500, 502, 503, 504])

/**
 * Google's Gemini generateContent API (key in a header, never in the URL). With several
 * keys, the next one is tried when one is out of quota, revoked or the server is busy,
 * all within the one time budget.
 */
export async function geminiText({ apiKey, model, system, user, maxTokens, timeoutMs, json = false, fetcher = fetch }) {
  const keys = geminiKeys(apiKey)
  if (!keys.length) return null
  const deadline = Date.now() + timeoutMs
  for (const key of keys) {
    const left = deadline - Date.now()
    if (left < 800) return null
    const result = await geminiOnce({ apiKey: key, model, system, user, maxTokens, timeoutMs: left, json, fetcher })
    if (result.text !== undefined) return result.text
    if (!NEXT_KEY.has(result.status)) return null
  }
  return null
}

async function geminiOnce({ apiKey, model, system, user, maxTokens, timeoutMs, json, fetcher }) {
  const ask = async (name) => {
    const res = await fetcher(`${GEMINI_BASE}/${encodeURIComponent(name)}:generateContent`, {
      method: 'POST', signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        // Room for any thinking tokens on top of the reply itself.
        generationConfig: { maxOutputTokens: maxTokens * 3, temperature: json ? 0 : 0.5, ...(json ? { responseMimeType: 'application/json' } : {}) },
      }),
    })
    return res
  }
  // { text } settles it (a reply, or null for an unusable one); { status } may be worth another key.
  try {
    const chosen = model || GEMINI_DEFAULT_MODEL
    let res = await ask(chosen)
    if (res.status === 404 && chosen !== GEMINI_ALIAS) res = await ask(GEMINI_ALIAS)
    if (!res.ok) {
      // A mistyped or deleted key is a 400 (API_KEY_INVALID), not a 401: worth the next key too.
      const body = res.status === 400 && typeof res.text === 'function' ? await res.text().catch(() => '') : ''
      return { status: /API_KEY_INVALID|API key not valid/i.test(body) ? 401 : res.status }
    }
    const out = await res.json()
    const candidate = out?.candidates?.[0]
    // MAX_TOKENS, SAFETY, RECITATION… are incomplete or filtered: keep FoodTrip's own answer.
    if (candidate?.finishReason !== 'STOP') return { text: null }
    const text = (Array.isArray(candidate.content?.parts) ? candidate.content.parts : [])
      .filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('').trim()
    return { text: text || null }
  } catch { return { status: 0 } }
}

/** The first configured hosted model that answers: Gemini, then DeepSeek, then Anthropic. `json: true` asks for a JSON object. */
export async function hostedText(request, { geminiKey, geminiModel, deepseekKey, deepseekModel, apiKey, model, fetcher = fetch } = {}) {
  return await geminiText({ ...request, apiKey: geminiKey, model: geminiModel, fetcher })
    ?? await deepseekText({ ...request, apiKey: deepseekKey, model: deepseekModel, fetcher })
    ?? await anthropicText({ ...request, apiKey, model, fetcher })
}
