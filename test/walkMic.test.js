import test from 'node:test'
import assert from 'node:assert/strict'
import {detectPause, recordingWav, listenToGuest} from '../src/lib/guideMic.js'
import {transcribe,validRecording} from '../supabase/functions/walk-guide/listen.js'

test('mono audio from common device rates has a valid bounded recording',()=>{
  for(const rate of [16000,44100,48000]){
    const bytes=recordingWav([new Float32Array(rate).fill(.4)],rate)
    assert.ok(validRecording(bytes))
    assert.equal(bytes.length,32044)
    assert.equal(new DataView(bytes.buffer).getInt16(44,true),13107)
    bytes[24]=0
    assert.equal(validRecording(bytes),false)
  }
  assert.equal(recordingWav([new Float32Array(21*16000)],16000).length,640044)
  assert.equal(validRecording(new Uint8Array(640045)),false)
})
test('a short pause does not interrupt the guest, a longer pause ends the turn',()=>{
  const state={duration:0,quiet:0,voiced:0}
  const chunk=(seconds,amp=0)=>detectPause(state,new Float32Array(16000*seconds).fill(amp),16000)
  assert.equal(chunk(.5,.04),false)
  assert.equal(chunk(.8),false)
  assert.equal(chunk(.6,.1),false)
  assert.equal(chunk(1.5),true)
})
test('recognition redacts contacts and refuses invalid or silent input',async()=>{
  const run=text=>transcribe(recordingWav([new Float32Array(16000)],16000),'test',undefined,async()=>Response.json({
    candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]
  }))
  assert.equal(await run('Hà Nội, 0901234567'), 'Hà Nội, [phone]')
  assert.equal(await run('[silence]'),'')
  assert.equal(await transcribe(new Uint8Array(25),'test'),null)
})
test('cancel during permission prompt stops a late grant without processing audio',async t=>{
  let grant,stopped=false
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  const context=class {resume(){return Promise.resolve()} close(){return Promise.resolve()}}
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:()=>new Promise(resolve=>{grant=resolve})}}})
  globalThis.window={isSecureContext:true,AudioContext:context}
  t.after(()=>{delete globalThis.window;delete globalThis.navigator;if(original)Object.defineProperty(globalThis,'navigator',original)})
  const turn=listenToGuest({},assert.fail,assert.fail,assert.fail)
  await Promise.resolve()
  turn.cancel()
  grant({getTracks:()=>[{stop(){stopped=true}}]})
  await Promise.resolve()
  assert.ok(stopped)
})
