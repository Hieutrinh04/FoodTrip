import test from 'node:test'
import assert from 'node:assert/strict'
import { voiceTicket, validVoice, renderVoice } from '../supabase/functions/walk-guide/voice.js'
import { GuideVoice } from '../src/lib/guideVoice.js'

test('voice tickets cover the exact response, expire and cannot be reused for other text',async()=>{
  const text='Mình cùng ra bến nhé!'
  const voice={text,...await voiceTicket('secret',text,1000)}
  assert.equal(await validVoice('secret',voice,2000),true)
  assert.equal(await validVoice('secret',{...voice,text:'Khác'},2000),false)
  assert.equal(await validVoice('secret',{...voice,expires:900000},2000),false)
  assert.equal(await validVoice('secret',voice,601000),false)
  assert.equal(await validVoice('wrong',voice,2000),false)
})

test('voice returns playable mono PCM and rejects partial generations',async()=>{
  const chunk={inlineData:{mimeType:'audio/L16;codec=pcm;rate=24000',data:Buffer.alloc(4800).toString('base64')}}
  const make=finishReason=>renderVoice('An','fixture',undefined,async()=>Response.json({
    candidates:[{finishReason,content:{parts:[chunk]}}]
  }))
  const audio=Buffer.from(await make('STOP'))
  assert.equal(audio.toString('ascii',0,4),'RIFF')
  assert.equal(audio.readUInt32LE(24),24000)
  assert.equal(audio.readUInt32LE(40),4800)
  assert.equal(await make('MAX_TOKENS'),null)
})

test('autoplay denied can retry from memory and late audio cannot interrupt a new turn',async(t)=>{
  let resolve, calls=0
  t.mock.method(globalThis,'fetch',async()=>{
    calls++
    if(calls===2) await new Promise(done=>{resolve=done})
    return new Response('fixture',{headers:{'Content-Type':'audio/wav'}})
  })
  const voice=new GuideVoice({url:'https://example.invalid',anonKey:'fixture'})
  const states=[], notify=s=>states.push(s)
  const reply={text:'Một'}
  voice.audio={pause(){},removeAttribute(){},play(){throw new DOMException('blocked','NotAllowedError')}}
  await voice.play(reply,notify)
  assert.equal(states.at(-1),'blocked')
  voice.audio.play=async()=>voice.audio.onplaying()
  await voice.play(reply,notify)
  assert.equal(states.at(-1),'playing')
  assert.equal(calls,1)
  const pending=voice.play({text:'Hai'},notify)
  voice.clear()
  resolve()
  await pending
  assert.equal(voice.src,null)
  assert.equal(states.at(-1),'loading')
})
