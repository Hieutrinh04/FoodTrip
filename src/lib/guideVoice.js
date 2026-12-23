// Keep one audio element unlocked by the submit gesture and only the last
// response in memory. A failed autoplay can be retried without another API call.
export class GuideVoice {
  constructor(config) {
    this.config = config
  }
  unlock() {
    try {
      const audio = this.audio ??= new Audio()
      if (!this.unlocked) {
        audio.src = '/audio/walk-vi/ready-v1.mp3'
        audio.play().then(()=>{ this.unlocked=true }).catch(()=>{})
      }
    } catch { /* A manual play gesture may still work. */ }
  }
  stop() {
    this.controller?.abort()
    this.controller = null
    if (this.audio) {
      this.audio.onended = this.audio.onerror = this.audio.onplaying = null
      this.audio.pause()
    }
  }
  clear() {
    this.stop()
    if (this.src) URL.revokeObjectURL(this.src)
    this.src = this.reply = null
    this.audio?.removeAttribute('src')
  }
  async play(reply, notify) {
    if (this.controller) this.stop()
    if (this.reply && this.reply !== reply) this.clear()
    const controller = this.controller = new AbortController()
    const current = ()=>controller===this.controller
    const finish = status=>{
      if (!current()) return
      this.stop()
      notify(status)
    }
    let timer
    try {
      const audio = this.audio ??= new Audio()
      if (!this.src) {
        notify('loading')
        timer=setTimeout(()=>finish('error'),28000)
        const res=await fetch(this.config.url+'/functions/v1/walk-guide',{
          method:'POST', signal:controller.signal,
          headers:{apikey:this.config.anonKey,'content-type':'application/json'},
          body:JSON.stringify({voice:reply}),
        })
        if (!res.ok || !res.headers.get('content-type')?.startsWith('audio/wav')) throw new Error('voice')
        const blob=await res.blob()
        if (!current()) return
        this.src=URL.createObjectURL(blob)
        this.reply=reply
      }
      audio.onended=()=>finish('idle')
      audio.onerror=()=>finish('error')
      audio.onplaying=()=>{if(current())notify('playing')}
      audio.src=this.src
      await audio.play()
    } catch (error) {
      finish(error?.name==='NotAllowedError'?'blocked':'error')
    } finally { clearTimeout(timer) }
  }
}
