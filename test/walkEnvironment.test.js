import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCENES } from '../src/data/landmarks.js'
import { PERIODS, WEATHER, clampVolume, environmentLight, footSurface, rainSurface, resolvePeriod, shelteredAt, soundMix, spatialSound, weatherWind, wetPatches, writeRain } from '../src/lib/walkEnvironment.js'
import { WalkAudio } from '../src/lib/walkAudio.js'

test('appearance fallback and lighting produce readable, finite day/night/weather combinations', () => {
  assert.equal(resolvePeriod('auto', true), 'night'); assert.equal(resolvePeriod('auto', false), 'day')
  assert.equal(resolvePeriod('sunset', true), 'sunset'); assert.equal(resolvePeriod('invalid', false), 'day')
  for (const period of PERIODS.slice(1)) for (const weather of WEATHER) {
    const config = environmentLight(period, weather, 34)
    for (const key of ['direct', 'ambient', 'exposure', 'near', 'far']) assert.ok(Number.isFinite(config[key]) && config[key] > 0)
    assert.ok(config.far > config.near)
  }
  assert.ok(environmentLight('day', 'rain', 34).direct < environmentLight('day', 'clear', 34).direct)
  assert.ok(environmentLight('day', 'mist', 34).far < environmentLight('day', 'clear', 34).far)
})

test('rain stops above every roof, including roofs hidden by the interior camera', () => {
  for (const scene of Object.values(SCENES)) for (const room of scene.rooms) {
    const x = (room.rect[0] + room.rect[2]) / 2, z = (room.rect[1] + room.rect[3]) / 2
    assert.ok(rainSurface(scene, x, z) >= room.y[1])
    const data = new Float32Array(6)
    writeRain(data, new Float32Array([0, 0, 0.9999]), 0, { x, z }, scene)
    assert.ok(data[1] > room.y[1]); assert.ok(data[4] > data[1])
  }
  assert.equal(rainSurface({ floors: [], rooms: [] }, 40, 40), 0)
})

test('rain is deterministic at equal times and uses a bounded reusable buffer', () => {
  const scene = SCENES['ngo-mon-hue'], seeds = new Float32Array([0, 0, 0.1, -2, 2, 0.4])
  const data = new Float32Array(12), center = { x: -4, z: -0.9 }
  assert.equal(writeRain(data, seeds, 3, center, scene), data)
  assert.deepEqual(data, writeRain(new Float32Array(12), seeds, 3, center, scene))
  for (const time of [0, 1, 10000]) {
    writeRain(data, seeds, time, center, scene)
    assert.ok([...data].every(Number.isFinite)); assert.ok(data[1] > rainSurface(scene, data[0], data[2]))
  }
})

test('ambience is quieter indoors, weather and time select wildlife, volume is clamped', () => {
  for (const id of Object.keys(SCENES)) {
    const outside = soundMix(id, 'rain', false, false), inside = soundMix(id, 'rain', false, true)
    for (const layer of ['wind', 'water', 'city', 'rain']) assert.ok(inside[layer] <= outside[layer])
    assert.equal(outside.birds, false)
  }
  assert.equal(soundMix('trang-an', 'clear', false, false).birds, true)
  assert.equal(soundMix('trang-an', 'clear', true, false).insects, true)
  assert.equal(soundMix('trang-an', 'rain', true, false).insects, false)
  assert.equal(clampVolume(2), 1); assert.equal(clampVolume(-1), 0); assert.equal(clampVolume('oops'), 0.45)
  assert.equal(footSurface(SCENES['ngo-mon-hue'], { y: 4.2 }, 'pavilion'), 'wood')
  assert.equal(footSurface(SCENES['thap-ba-ponagar'], { y: 0 }, null), 'grass')
  assert.equal(footSurface(SCENES['thap-ba-ponagar'], { y: 3 }, null), 'stone')
})

class Param {
  value = 0
  setTargetAtTime(value) { this.value = value }
  setValueAtTime(value) { this.value = value }
  linearRampToValueAtTime(value) { this.value = value }
  exponentialRampToValueAtTime(value) { this.value = value }
}
class Node {
  gain = new Param(); frequency = new Param(); Q = new Param(); connected = false; stopped = false
  connect() { this.connected = true }
  disconnect() { this.connected = false }
  start() {}
  stop() { this.stopped = true }
}
class Context {
  state = 'suspended'; sampleRate = 200; currentTime = 0; destination = new Node(); nodes = []
  createGain() { const node = new Node(); this.nodes.push(node); return node }
  createBiquadFilter() { return this.createGain() }
  createBufferSource() { return this.createGain() }
  createOscillator() { return this.createGain() }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) } }
  async resume() { this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
}

test('audio starts silent, follows volume/shelter, pauses, and releases every node on exit', async () => {
  const context = new Context(), audio = new WalkAudio(context)
  assert.equal(audio.master.gain.value, 0)
  assert.equal(context.state, 'suspended')
  await audio.start()
  const settings = { id: 'trang-an', weather: 'rain', night: false, sheltered: false, volume: 0.6 }
  audio.update(settings)
  assert.equal(audio.master.gain.value, 0.6)
  const outdoorRain = audio.layers.rain.gain.gain.value
  audio.update({ ...settings, sheltered: true, volume: 0 })
  assert.equal(audio.master.gain.value, 0); assert.ok(audio.layers.rain.gain.gain.value < outdoorRain)
  assert.equal(audio.filter.frequency.value, 2700)
  await audio.pause(); audio.activity('drum'); assert.equal(audio.sources.size, 0)
  await audio.start(); audio.activity('drum'); assert.equal(audio.sources.size, 9, 'three quiet indoor echoes accompany the six direct voices')
  await audio.dispose(); await audio.dispose()
  assert.equal(context.state, 'closed'); assert.equal(audio.sources.size, 0)
  assert.ok(context.nodes.every((node) => !node.connected))
})

test('distant activities stay silent and finished one-shots release their connections', async () => {
  const audio = new WalkAudio(new Context()); await audio.start()
  audio.activity('flute', 25); assert.equal(audio.sources.size, 0)
  audio.activity('flute', 1); assert.equal(audio.sources.size, 4)
  for (const source of [...audio.sources]) source.onended()
  assert.equal(audio.sources.size, 0)
  await audio.dispose()
})

test('audio context still closes if a browser node fails while being released', async () => {
  const context = new Context(), audio = new WalkAudio(context)
  audio.layers.wind.source.stop = () => { throw new Error('node-already-released') }
  await assert.rejects(audio.dispose(), /node-already-released/)
  assert.equal(context.state, 'closed')
})

test('wet patches stay anchored, avoid sheltered rooms, and never lie on open water', () => {
  for (const scene of Object.values(SCENES)) {
    const center = { x: scene.spawn[0], z: scene.spawn[1] }
    const patches = wetPatches(scene, center), low = wetPatches(scene, center, true)
    assert.ok(patches.length <= 25 && low.length <= patches.length)
    assert.deepEqual(patches, wetPatches(scene, { x: center.x + 0.001, z: center.z + 0.001 }))
    for (const patch of patches) {
      assert.equal(shelteredAt(scene, patch.x, patch.z), false)
      assert.ok(Object.values(patch).every(Number.isFinite))
    }
  }
  const water = { radius: 30, ground: 'water', walls: [], floors: [], spots: [], decor: [], rooms: [] }
  assert.deepEqual(wetPatches(water, { x: 0, z: 0 }), [])
  assert.equal(rainSurface(water, 0, 0), 0.1)
})

test('wind changes rain direction smoothly and spatial audio follows the visible camera', () => {
  const first = weatherWind(2), next = weatherWind(2.001)
  assert.ok(Math.abs(first.x - next.x) < 0.001 && Math.abs(first.z - next.z) < 0.001)
  assert.notDeepEqual(first, weatherWind(7))
  const seeds = new Float32Array([0, 0, 0.3]), scene = { rooms: [], floors: [] }, center = { x: 0, z: 0 }
  const rain = writeRain(new Float32Array(6), seeds, 2, center, scene)
  const advanced = writeRain(new Float32Array(6), seeds, 2.001, center, scene)
  assert.ok((rain[3] - rain[0]) * (advanced[0] - rain[0]) < 0, 'the streak tail trails the falling drop')
  const listener = { x: 0, y: 0, z: 0 }, spot = { at: [4, 0], y: 0 }
  assert.deepEqual(spatialSound(listener, spot), { distance: 4, pan: 1 })
  assert.ok(spatialSound(listener, spot, Math.PI).pan < -0.99)
  assert.ok(Math.abs(spatialSound(listener, spot, Math.PI / 2).pan) < 1e-10)
  assert.deepEqual(spatialSound(null, spot), { distance: 0, pan: 0 })
  assert.equal(soundMix('trang-an', 'rain', false, false).roof, 0)
  assert.ok(soundMix('trang-an', 'rain', false, true).roof > 0)
})

test('stereo voices, wet footsteps and indoor echoes release all panners and obey a voice budget', async () => {
  class StereoContext extends Context {
    panners = []
    createStereoPanner() { const node = this.createGain(); node.pan = new Param(); this.panners.push(node); return node }
  }
  const context = new StereoContext(), audio = new WalkAudio(context)
  await audio.start()
  audio.activity('flute', 1, 0.8)
  assert.ok(context.panners.slice(5).every((node) => node.pan.value === 0.8))
  audio.stopVoices(); audio.step('stone', false, false); assert.equal(audio.sources.size, 2)
  audio.stopVoices(); audio.step('stone', false, true); assert.equal(audio.sources.size, 3)
  audio.stopVoices()
  for (let i = 0; i < 20; i++) audio.activity('drum', 0, -1)
  assert.equal(audio.sources.size, 48)
  await audio.dispose()
  assert.ok(context.nodes.every((node) => !node.connected))
})
