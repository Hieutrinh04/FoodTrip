export function narrationVoices(voices,lang='vi') {
  const locale=lang==='en'?'en':'vi'
  return voices.filter(voice=>{
    const tag=voice.lang?.trim().replaceAll('_','-').toLowerCase()
    return tag===locale||tag?.startsWith(`${locale}-`)
  })
}

export function narrationVoice(voices, lang, preferred = '') {
  const matching = narrationVoices(voices,lang)
  return matching.find((v) => v.voiceURI === preferred) ?? matching.find((v) => v.default) ?? matching[0]
}

/** Owns only the utterances it started. Tokens prevent cancelled callbacks
 * from starting the next paragraph after a stop, route change or unmount. */
export class TourNarrator {
  constructor(synth, Utterance, onChange = () => {}) {
    this.synth = synth; this.Utterance = Utterance; this.onChange = onChange
    this.token = 0; this.issued = false; this.current = false
    this.state = { status: 'idle', index: 0, total: 0 }
  }
  emit(status, error = null) {
    this.state = { status, index: this.index ?? 0, total: this.chunks?.length ?? 0, error }
    this.onChange(this.state)
  }
  play(chunks, options = {}) {
    this.stop(false)
    this.chunks = chunks.filter((s) => typeof s === 'string' && s.trim()); this.index = 0; this.options = options
    if (!this.chunks.length) return false
    this.voice=narrationVoice(this.synth.getVoices?.()??[],options.lang,options.voiceURI)
    if(!this.voice){this.emit('error','missing-voice');return false}
    try { if (this.synth.paused) this.synth.resume(); this.speakNext(); return true }
    catch { this.stop(false); this.emit('error', 'unavailable'); return false }
  }
  speakNext() {
    const token = this.token, utterance = new this.Utterance(this.chunks[this.index])
    utterance.lang = this.options.lang === 'en' ? 'en-US' : 'vi-VN'
    utterance.rate = Math.max(0.75, Math.min(1.25, this.options.rate ?? 1)); utterance.volume = 0.85
    utterance.voice = this.voice
    utterance.onstart = () => { if (token === this.token && this.state.status !== 'paused') this.emit('playing') }
    utterance.onend = () => {
      if (token !== this.token) return
      this.current = false; this.index++
      if (this.index >= this.chunks.length) { this.issued = false; this.emit('done'); return }
      if (this.state.status === 'paused') { this.emit('paused'); return }
      try { this.speakNext() } catch { this.stop(false); this.emit('error', 'unavailable') }
    }
    utterance.onerror = (event) => {
      if (token !== this.token) return
      this.stop(false); this.emit('error', event.error ?? 'unavailable')
    }
    this.current = this.issued = true; this.emit('playing'); this.synth.speak(utterance)
  }
  pause() {
    if (this.state.status !== 'playing') return
    this.synth.pause(); this.emit('paused')
  }
  resume() {
    if (this.state.status !== 'paused') return
    try { this.synth.resume(); if (this.current) this.emit('playing'); else this.speakNext() }
    catch { this.stop(false); this.emit('error', 'unavailable') }
  }
  stop(notify = true) {
    this.token++
    if (this.issued) this.synth.cancel()
    this.issued = this.current = false; this.chunks = []; this.index = 0
    if (notify) this.emit('idle')
  }
}
