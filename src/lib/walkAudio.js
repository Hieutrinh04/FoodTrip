import { DRUM_HITS, LANTERN_RELEASE, LANTERN_DROP } from './walkAnimation.js'
import { clampVolume, soundMix } from './walkEnvironment.js'

/** Locally synthesised ambience. Nothing downloads or plays before the sound button is pressed. */
export class WalkAudio {
  constructor(context) {
    this.context = context
    this.master = context.createGain(); this.master.gain.value = 0
    this.filter = context.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 18000
    this.master.connect(this.filter); this.filter.connect(context.destination)
    this.layers = {}; this.sources = new Set(); this.nextCall = 0; this.closed = false; this.sheltered = false; this.steps = 0
    this.noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate)
    const samples = this.noise.getChannelData(0)
    let seed = 19
    for (let i = 0; i < samples.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; samples[i] = seed / 2147483648 - 1 }
    for (const [name, type, frequency, q] of [['wind', 'lowpass', 400, 0.5], ['water', 'bandpass', 900, 0.65], ['city', 'lowpass', 180, 0.7], ['rain', 'highpass', 1800, 0.5], ['roof', 'bandpass', 620, 0.8]]) {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain()
      source.buffer = this.noise; source.loop = true; filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0
      const pan = context.createStereoPanner?.()
      source.connect(filter); filter.connect(gain); gain.connect(pan ?? this.master)
      if (pan) pan.connect(this.master)
      source.start(0, Object.keys(this.layers).length * 0.73)
      this.layers[name] = { source, filter, gain, pan }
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
    this.sheltered = sheltered
    this.master.gain.setTargetAtTime(clampVolume(volume), t, 0.2)
    this.filter.frequency.setTargetAtTime(sheltered ? 2700 : 18000, t, 0.4)
    for (const [name, layer] of Object.entries(this.layers)) {
      layer.gain.gain.setTargetAtTime(mix[name] * (1 + Math.sin(t * 0.45) * 0.1), t, 0.7)
      layer.pan?.pan.setTargetAtTime(name === 'wind' ? Math.sin(t * 0.12) * 0.35 : name === 'water' ? -0.3 : name === 'city' ? 0.25 : 0, t, 0.8)
    }
    if (t > this.nextCall) {
      this.nextCall = t + (night ? 2.5 : 5) + Math.random() * 4
      if (mix.birds) for (let i = 0; i < 3; i++) this.tone(2100 + i * 350, 3400 - i * 120, 0.14, 0.035, i * 0.22, 'sine', Math.sin(t * 0.3) * 0.65)
      if (mix.insects) for (let i = 0; i < 4; i++) this.tone(3800, 3900, 0.055, 0.016, i * 0.13, 'sine', -0.45)
    }
  }

  voice(source, duration, level, delay = 0, frequency, pan = 0) {
    if (this.closed || this.context.state !== 'running' || this.sources.size >= 48) return
    const c = this.context, t = c.currentTime + delay, gain = c.createGain(), filter = c.createBiquadFilter()
    filter.type = 'lowpass'; filter.frequency.value = frequency ?? 9000
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    const stereo = c.createStereoPanner?.()
    if (stereo) { stereo.pan.value = Math.max(-1, Math.min(1, pan)); stereo.connect(this.master) }
    source.connect(filter); filter.connect(gain); gain.connect(stereo ?? this.master)
    this.sources.add(source)
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); stereo?.disconnect(); this.sources.delete(source) }
    source.start(t); source.stop(t + duration + 0.02)
  }

  tone(from, to, duration, level, delay = 0, type = 'sine', pan = 0) {
    if (this.closed || this.context.state !== 'running') return
    const source = this.context.createOscillator(), t = this.context.currentTime + delay
    source.type = type; source.frequency.setValueAtTime(from, t); source.frequency.exponentialRampToValueAtTime(to, t + duration)
    this.voice(source, duration, level, delay, undefined, pan)
  }

  rustle(duration, level, frequency, delay = 0, pan = 0) {
    if (this.closed || this.context.state !== 'running') return
    const source = this.context.createBufferSource(); source.buffer = this.noise
    this.voice(source, duration, level, delay, frequency, pan)
  }

  step(surface, running = false, wet = false) {
    const pan = this.steps++ % 2 ? 0.12 : -0.12, pitch = this.steps % 3 === 0 ? 0.96 : 1.02
    this.rustle(surface === 'grass' ? 0.13 : 0.075, running ? 0.16 : 0.11, surface === 'grass' ? 1400 : surface === 'wood' ? 650 : 2300, 0, pan)
    this.tone((surface === 'wood' ? 170 : 115) * pitch, 65, 0.09, running ? 0.08 : 0.05, 0, 'sine', pan)
    if (wet) this.rustle(0.16, running ? 0.07 : 0.045, surface === 'grass' ? 1100 : 3100, 0.025, pan)
  }

  activity(kind, distance = 0, pan = 0) {
    if (distance > 20) return
    const v = 1 / (1 + distance * distance * 0.08)
    if (kind === 'drum') for (const hit of DRUM_HITS) {
      this.tone(125, 48, 0.55, 0.22 * v, hit, 'sine', pan); this.rustle(0.09, 0.1 * v, 1500, hit, pan)
      if (this.sheltered) this.tone(100, 48, 0.3, 0.032 * v, hit + 0.09, 'sine', pan * 0.5)
    }
    if (kind === 'flute') [523.25, 659.25, 783.99, 659.25].forEach((note, i) => {
      this.tone(note, note * 0.997, 0.48, 0.065 * v, i * 0.48, 'sine', pan)
      if (this.sheltered) this.tone(note, note * 0.997, 0.28, 0.01 * v, i * 0.48 + 0.11, 'sine', pan * 0.5)
    })
    if (kind === 'lantern') this.tone(480, 140, 0.18, 0.045 * v, LANTERN_RELEASE + LANTERN_DROP, 'sine', pan)
    if (kind === 'fire') this.rustle(1.8, 0.17 * v, 1600, 0, pan)
    if (kind === 'photo') this.rustle(0.06, 0.11 * v, 4500, 0, pan)
  }

  async dispose() {
    if (this.closed) return
    this.closed = true
    try {
      for (const { source, filter, gain, pan } of Object.values(this.layers)) { source.stop(); source.disconnect(); filter.disconnect(); gain.disconnect(); pan?.disconnect() }
      this.stopVoices(); this.master.disconnect(); this.filter.disconnect()
    } finally {
      this.sources.clear()
      if (this.context.state !== 'closed') await this.context.close()
    }
  }
}
