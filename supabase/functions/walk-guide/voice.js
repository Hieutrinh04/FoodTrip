import { wav } from './wav.js'
export { wav }
import { GEMINI_BASE, geminiKeys } from '../_shared/assistant/providers.js'

const utf8 = new TextEncoder()
async function signature(secret, text, expires) {
  const key = await crypto.subtle.importKey('raw', utf8.encode(secret), {name:'HMAC', hash:'SHA-256'}, false, ['sign'])
  const bytes = await crypto.subtle.sign('HMAC', key, utf8.encode(JSON.stringify(['walk-vi-v1', expires, text])))
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

// Only synthesize replies issued by An. No text or credentials in URLs.
export async function voiceTicket(secret, text, now=Date.now()) {
  const expires = now + 600000
  return { expires, mac:await signature(secret, text, expires) }
}

export async function validVoice(secret, voice, now=Date.now()) {
  if (!secret || typeof voice?.text !== 'string' || !voice.text.trim() || voice.text.length>1000 ||
      !Number.isSafeInteger(voice.expires) || voice.expires<=now || typeof voice.mac!=='string') return false
  const expected = await signature(secret, voice.text, voice.expires)
  if (expected.length!==voice.mac.length) return false
  let diff=0
  for(let i=0;i<expected.length;i++) diff|=expected.charCodeAt(i)^voice.mac.charCodeAt(i)
  return diff===0
}

export async function renderVoice(text, keys, model='gemini-2.5-flash-preview-tts', fetcher=fetch) {
  const signal=AbortSignal.timeout(22000)
  for (const key of geminiKeys(keys)) {
    try {
      const res=await fetcher(GEMINI_BASE+'/'+encodeURIComponent(model)+':generateContent',{
        method:'POST', signal,
        headers:{'content-type':'application/json','x-goog-api-key':key},
        body:JSON.stringify({
          contents:[{parts:[{text:'Đọc nguyên văn lời hướng dẫn sau bằng tiếng Việt, giọng ấm áp và thân thiện như đang dẫn khách đi tham quan. Tốc độ vừa phải, ngắt nghỉ tự nhiên. Chỉ đọc phần sau dấu hai chấm:\n'+text}]}],
          generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:'Kore'}}}},
        }),
      })
      if (!res.ok) {
        console.warn('Guide voice unavailable',model,res.status)
        await res.body?.cancel()
        if ([401,403,429,500,503].includes(res.status)) continue
        return null
      }
      const candidate=(await res.json()).candidates?.[0]
      const audio=candidate?.content?.parts?.find(p=>p.inlineData)?.inlineData
      if(candidate?.finishReason!=='STOP'||!audio?.mimeType?.startsWith('audio/L16')||typeof audio.data!=='string'||audio.data.length>6000000) return null
      const raw=atob(audio.data)
      if(raw.length<4800||raw.length%2) return null
      const pcm=new Uint8Array(raw.length)
      for(let i=0;i<raw.length;i++) pcm[i]=raw.charCodeAt(i)
      return wav(pcm)
    } catch {return null}
  }
  return null
}
