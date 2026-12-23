import { MAX_AUDIO, transcribe, validRecording } from './listen.js'
import { voiceTicket, validVoice, renderVoice } from './voice.js'
import { corsHeaders, handleOptions, jsonResponse } from '../_shared/cors.ts'
import { guideAnswer, guideRequest } from './guide.js'

// Publishable keys are not JWTs. Validate against this project's public keys.
const publicKeys = new Set([Deno.env.get('SUPABASE_ANON_KEY'),
  ...Object.values(JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}'))])
const counts = new Map<string, number>()
let minute = 0

Deno.serve(async req => {
  const preflight = handleOptions(req)
  if (preflight) return preflight
  const fail = (status:number) => jsonResponse({ reply:null }, {status})
  if (req.method !== 'POST') return fail(405)
  const key = req.headers.get('apikey')
  if (!key || !publicKeys.has(key)) return fail(401)
  const recording = req.headers.get('content-type')?.split(';')[0] === 'audio/wav'
  const length = Number(req.headers.get('content-length'))
  if (length > (recording ? MAX_AUDIO : 24000) || (recording && !length)) return fail(413)
  const now = Math.floor(Date.now()/60000)
  if (minute !== now) { minute = now; counts.clear() }
  const client = req.headers.get('x-forwarded-for')?.split(',')[0] || 'guest'
  const count = counts.get(client) || 0
  if (count >= 15 || counts.size >= 2000) return fail(429)
  counts.set(client, count+1)
  if (recording) {
    const bytes = new Uint8Array(await req.arrayBuffer())
    if (!validRecording(bytes)) return fail(400)
    const text = await transcribe(bytes, Deno.env.get('GEMINI_API_KEY'), Deno.env.get('GUIDE_STT_MODEL'))
    if (text==null) return fail(503)
    return jsonResponse({text}, {headers:{'Cache-Control':'no-store'}})
  }
  const body = await req.json().catch(()=>null)
  const secret = Deno.env.get('GUIDE_VOICE_SECRET') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (body?.voice) {
    if (!await validVoice(secret,body.voice)) return fail(403)
    const audio=await renderVoice(body.voice.text,Deno.env.get('GEMINI_API_KEY'),Deno.env.get('GUIDE_VOICE_MODEL'))
    return audio ? new Response(audio,{headers:{...corsHeaders,'Content-Type':'audio/wav','Cache-Control':'no-store'}}) : fail(503)
  }
  const prompt = guideRequest(body)
  if (!prompt) return fail(400)
  const reply = await guideAnswer(prompt, {
    geminiKey:Deno.env.get('GEMINI_API_KEY'), geminiModel:Deno.env.get('GEMINI_MODEL'),
    deepseekKey:Deno.env.get('DEEPSEEK_API_KEY'), deepseekModel:Deno.env.get('DEEPSEEK_MODEL'),
  })
  if (!reply) return fail(503)
  const ticket = secret && body.lang!=='en' ? await voiceTicket(secret,reply) : undefined
  return jsonResponse({reply,ticket})
})
