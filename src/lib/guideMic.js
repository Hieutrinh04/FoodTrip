import { wav } from '../../supabase/functions/walk-guide/wav.js'

export function recordingWav(chunks, rate) {
  const total = chunks.reduce((n,c)=>n+c.length,0)
  const samples = new Float32Array(total)
  let offset=0
  for (const c of chunks) { samples.set(c,offset); offset+=c.length }
  const ratio=rate/16000
  const count=Math.min(320000,Math.floor(total/ratio))
  const pcm=new Uint8Array(count*2)
  const view=new DataView(pcm.buffer)
  for(let i=0;i<count;i++) {
    const start=Math.floor(i*ratio), end=Math.max(start+1,Math.floor((i+1)*ratio))
    let sum=0
    for(let j=start;j<end;j++) sum+=samples[j]
    view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,sum/(end-start)))*32767),true)
  }
  return wav(pcm,16000)
}

export function detectPause(state, samples, rate) {
  let energy=0
  for(const sample of samples) energy+=sample*sample
  const dt=samples.length/rate
  state.duration+=dt
  if(Math.sqrt(energy/samples.length)>.012) {
    state.voiced+=dt
    state.quiet=0
  } else state.quiet+=dt
  return state.duration>=20 || (state.voiced>=.15 ? state.quiet>=1.4 : state.duration>=7)
}

// One user gesture, one turn. Closing while permission is pending must also
// release a later grant, without capturing or sending another turn.
export function listenToGuest(config, onState, onText, onError) {
  const controller=new AbortController(), chunks=[]
  const state={duration:0,voiced:0,quiet:0}
  let context,stream,node,timer,closed=false,submitted=false
  function release() {
    clearTimeout(timer)
    if (node?.port) { node.port.onmessage=null; node.port.close() }
    else if (node) node.onaudioprocess=null
    node?.disconnect()
    stream?.getTracks().forEach(t=>t.stop())
    if(context && context.state!=='closed') context.close().catch(()=>{})
    context=stream=node=null
  }
  function cancel() {
    closed=true
    controller.abort()
    release()
    chunks.length=0
  }
  function fail(message) {
    if(closed)return
    cancel()
    onError(message)
  }
  async function send() {
    if(closed || submitted || !context) return
    submitted=true
    const rate=context.sampleRate
    release()
    if(state.duration<.3 || state.voiced<.08) return fail('An chưa nghe rõ. Bạn thử nói gần micro hơn nhé.')
    onState('transcribing')
    timer=setTimeout(()=>fail('Nhận diện quá lâu. Hãy thử nói lại.'),20000)
    try {
      const body=recordingWav(chunks,rate)
      chunks.length=0
      const res=await fetch(config.url+'/functions/v1/walk-guide',{
        method:'POST',headers:{apikey:config.anonKey,'Content-Type':'audio/wav'},body,signal:controller.signal,
      })
      if(!res.ok) return fail(res.status===429?'Bạn chờ một chút rồi thử lại nhé.':'Chưa nhận diện được giọng nói. Vui lòng thử lại.')
      const data=await res.json()
      if(closed) return
      if(!data.text?.trim()) return fail('An chưa nghe rõ. Bạn nói lại nhé.')
      clearTimeout(timer)
      closed=true
      onText(data.text.trim())
    } catch { fail('Không kết nối được dịch vụ nhận diện. Kiểm tra mạng rồi thử lại.') }
  }
  function receive(samples) {
    if(closed || submitted)return
    chunks.push(samples)
    if(detectPause(state,samples,context.sampleRate)) void send()
  }
  async function start() {
    try {
      const Context=window.AudioContext || window.webkitAudioContext
      if(!window.isSecureContext) return fail('Micro cần HTTPS hoặc localhost.')
      if(!navigator.mediaDevices?.getUserMedia || !Context) return fail('Trình duyệt này chưa hỗ trợ thu âm.')
      context=new Context()
      const resume=context.resume().catch(()=>{})
      const granted=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
      if(closed){granted.getTracks().forEach(t=>t.stop());return}
      stream=granted
      stream.getAudioTracks()[0].onended=()=>{if(!submitted)fail('Micro đã ngắt kết nối.')}
      timer=setTimeout(()=>fail('Không mở được micro. Hãy thử lại.'),8000)
      await resume
      if(closed)return
      const source=context.createMediaStreamSource(stream)
      if(context.audioWorklet && window.AudioWorkletNode) {
        try {
          await context.audioWorklet.addModule('/audio/an-recorder.js')
          if(closed)return
          node=new AudioWorkletNode(context,'an-recorder')
          node.port.onmessage=e=>receive(e.data)
        } catch { if(closed)return }
      }
      if(!node) {
        node=context.createScriptProcessor(2048,1,1)
        node.onaudioprocess=e=>receive(e.inputBuffer.getChannelData(0).slice())
      }
      const mute=context.createGain()
      mute.gain.value=0
      source.connect(node).connect(mute).connect(context.destination)
      clearTimeout(timer)
      timer=setTimeout(send,20000)
      onState('listening')
    } catch(error) {
      fail(error.name==='NotAllowedError'?'Hãy cho phép dùng micro trong cài đặt trang rồi thử lại.':'Không mở được micro. Kiểm tra thiết bị rồi thử lại.')
    }
  }
  // Let the caller store the cancel handle even if capability checks fail.
  queueMicrotask(()=>{if(!closed)void start()})
  return {cancel,send}
}
