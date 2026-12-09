import { clampVolume, soundMix } from './walkEnvironment.js'

/** Locally synthesised ambience. Nothing downloads or plays before the sound button is pressed. */
export class WalkAudio {
  constructor(context) {
    this.context = context
    this.master = context.createGain(); this.master.gain.value = 0
    this.filter = context.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 18000
    this.master.connect(this.filter); this.filter.connect(context.destination)
    this.layers = {}; this.sources = new Set(); this.nextCall = 0; this.closed = false
    this.noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate)
    const samples = this.noise.getChannelData(0)
    let seed = 19
    for (let i = 0; i < samples.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; samples[i] = seed / 2147483648 - 1 }
    for (const [name, type, frequency, q] of [['wind', 'lowpass', 400, 0.5], ['water', 'bandpass', 900, 0.65], ['city', 'lowpass', 180, 0.7], ['rain', 'highpass', 1800, 0.5]]) {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain()
      source.buffer = this.noise; source.loop = true; filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0
      source.connect(filter); filter.connect(gain); gain.connect(this.master); source.start(0, Object.keys(this.layers).length * 0.73)
      this.layers[name] = { source, filter, gain }
    }
  }

  async start() { if (!this.closed) await this.context.resume() }
  async pause() { if (!this.closed && this.context.state !== 'closed') { this.stopVoices(); await this.context.suspend() } }

  stopVoices() {
    for (const source of [...this.sources]) {
      source.stop(); source.onended?.(); source.onended = null
    }
    this.sources.clear()
  }

  update({ id, weather, night, sheltered, volume }) {
    if (this.closed || this.context.state !== 'running') return
    const t = this.context.currentTime, mix = soundMix(id, weather, night, sheltered)
    this.master.gain.setTargetAtTime(clampVolume(volume), t, 0.2)
    this.filter.frequency.setTargetAtTime(sheltered ? 2700 : 18000, t, 0.4)
    for (const [name, layer] of Object.entries(this.layers)) layer.gain.gain.setTargetAtTime(mix[name] * (1 + Math.sin(t * 0.45) * 0.1), t, 0.7)
    if (t > this.nextCall) {
      this.nextCall = t + (night ? 2.5 : 5) + Math.random() * 4
      if (mix.birds) for (let i = 0; i < 3; i++) this.tone(2100 + i * 350, 3400 - i * 120, 0.14, 0.035, i * 0.22, 'sine')
      if (mix.insects) for (let i = 0; i < 4; i++) this.tone(3800, 3900, 0.055, 0.016, i * 0.13, 'sine')
    }
  }

  voice(source, duration, level, delay = 0, frequency) {
    if (this.closed || this.context.state !== 'running') return
    const c = this.context, t = c.currentTime + delay, gain = c.createGain(), filter = c.createBiquadFilter()
    filter.type = 'lowpass'; filter.frequency.value = frequency ?? 9000
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    source.connect(filter); filter.connect(gain); gain.connect(this.master)
    this.sources.add(source)
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); this.sources.delete(source) }
    source.start(t); source.stop(t + duration + 0.02)
  }

  tone(from, to, duration, level, delay = 0, type = 'sine') {
    if (this.closed || this.context.state !== 'running') return
    const source = this.context.createOscillator(), t = this.context.currentTime + delay
    source.type = type; source.frequency.setValueAtTime(from, t); source.frequency.exponentialRampToValueAtTime(to, t + duration)
    this.voice(source, duration, level, delay)
  }

  rustle(duration, level, frequency, delay = 0) {
    if (this.closed || this.context.state !== 'running') return
    const source = this.context.createBufferSource(); source.buffer = this.noise
    this.voice(source, duration, level, delay, frequency)
  }

  step(surface, running = false) {
    this.rustle(surface === 'grass' ? 0.13 : 0.075, running ? 0.16 : 0.11, surface === 'grass' ? 1400 : surface === 'wood' ? 650 : 2300)
    this.tone(surface === 'wood' ? 170 : 115, 65, 0.09, running ? 0.08 : 0.05)
  }

  activity(kind, distance = 0) {
    if (distance > 20) return
    const v = 1 / (1 + distance * distance * 0.08)
    if (kind === 'drum') for (let i = 0; i < 3; i++) { this.tone(125, 48, 0.55, 0.22 * v, i * 0.42); this.rustle(0.09, 0.1 * v, 1500, i * 0.42) }
    if (kind === 'flute') [523.25, 659.25, 783.99, 659.25].forEach((note, i) => this.tone(note, note * 0.997, 0.48, 0.065 * v, i * 0.48))
    if (kind === 'lantern') this.tone(480, 140, 0.18, 0.045 * v, 0.8)
    if (kind === 'fire') this.rustle(1.8, 0.17 * v, 1600)
    if (kind === 'photo') this.rustle(0.06, 0.11 * v, 4500)
  }

  async dispose() {
    if (this.closed) return
    this.closed = true
    try {
      for (const { source, filter, gain } of Object.values(this.layers)) { source.stop(); source.disconnect(); filter.disconnect(); gain.disconnect() }
      this.stopVoices(); this.master.disconnect(); this.filter.disconnect()
    } finally {
      this.sources.clear()
      if (this.context.state !== 'closed') await this.context.close()
    }
  }
}
