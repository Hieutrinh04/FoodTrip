import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TourNarrator, narrationVoice, narrationVoices } from '../src/lib/tourNarrator.js'
import { LANDMARKS, SCENES } from '../src/data/landmarks.js'
import { activityHint, narrationScript, stopStory, tourInstruction, WALK_REFERENCES, WALK_STORIES } from '../src/data/walkStories.js'

class Utterance { constructor(text) { this.text = text } }
class Synth {
  spoken = []; cancelled = 0; paused = false
  getVoices() { return [{ voiceURI: 'en', name: 'English', lang: 'en-US', default: true }, { voiceURI: 'vi', name: 'Tiếng Việt', lang: 'vi-VN' }] }
  speak(utterance) { this.spoken.push(utterance); utterance.onstart?.() }
  cancel() { this.cancelled++ }
  pause() { this.paused = true }
  resume() { this.paused = false }
}

test('each of the 22 stops has distinct Vietnamese/English stories, observation prompts, activity guidance and source links', () => {
  let count = 0
  for (const landmark of LANDMARKS) {
    const stories = new Set()
    for (const spot of SCENES[landmark.id].spots) {
      count++
      for (const lang of ['vi', 'en']) {
        const content = stopStory(landmark.id, spot, lang)
        assert.ok(content?.title.length > 5); assert.ok(content.story.length > 90); assert.ok(content.notice.length > 30)
        assert.ok(activityHint(spot.kind, lang).length > 30)
        assert.equal(narrationScript(content, spot.kind, lang).length, 4)
        assert.ok(!stories.has(content.story)); stories.add(content.story)
      }
    }
    assert.equal(Object.keys(WALK_STORIES[landmark.id]).length, SCENES[landmark.id].spots.length)
    assert.ok(WALK_REFERENCES[landmark.id].every((s) => new URL(s.url).protocol === 'https:' && s.title.length > 5))
  }
  assert.equal(count, 22); assert.equal(stopStory('missing', { id: 'x' }), null)
  for (const state of ['planning', 'finding', 'following', 'walking', 'paused', 'blocked', 'waiting', 'arrived', 'complete']) for (const lang of ['vi', 'en']) assert.ok(tourInstruction(state, lang).length > 40)
})

test('narration stays silent until play, reads chunks in order and finishes without looping', () => {
  const synth = new Synth(), changes = [], reader = new TourNarrator(synth, Utterance, (s) => changes.push(s))
  assert.equal(synth.spoken.length, 0); reader.play(['Title', 'Story', 'Look closer'], { lang: 'vi', rate: 0.85 })
  assert.equal(synth.spoken[0].lang, 'vi-VN'); assert.equal(synth.spoken[0].voice.voiceURI, 'vi'); assert.equal(synth.spoken[0].rate, 0.85)
  synth.spoken[0].onend(); synth.spoken[1].onend(); synth.spoken[2].onend()
  assert.deepEqual(synth.spoken.map((s) => s.text), ['Title', 'Story', 'Look closer'])
  assert.equal(changes.at(-1).status, 'done'); assert.equal(reader.issued, false)
})

test('cancelled or failed utterances cannot queue stale paragraphs after changing stops', () => {
  const synth = new Synth(), reader = new TourNarrator(synth, Utterance)
  reader.play(['old', 'old next']); const old = synth.spoken[0]
  reader.play(['new'], { lang: 'en' }); old.onend(); old.onerror({ error: 'cancelled' })
  assert.deepEqual(synth.spoken.map((s) => s.text), ['old', 'new'])
  assert.equal(synth.spoken[1].lang, 'en-US')
  reader.stop(); synth.spoken[1].onend(); assert.equal(synth.spoken.length, 2); assert.equal(reader.state.status, 'idle')
  reader.play(['retry', 'never queued']); synth.spoken.at(-1).onerror({ error: 'voice-unavailable' })
  assert.equal(reader.state.status, 'error'); assert.equal(reader.issued, false)
})

test('pause/resume preserves the paragraph, including an end event received while paused', () => {
  const synth = new Synth(), reader = new TourNarrator(synth, Utterance)
  reader.play(['one', 'two']); reader.pause(); synth.spoken[0].onend()
  assert.equal(synth.spoken.length, 1); assert.equal(reader.state.status, 'paused'); assert.equal(reader.state.index, 1)
  reader.resume(); assert.equal(synth.spoken.length, 2); assert.equal(synth.spoken[1].text, 'two')
  reader.pause(); reader.resume(); assert.equal(synth.spoken.length, 2)
  reader.stop(); reader.stop(); assert.equal(synth.cancelled, 1)
})

test('locale fallback and missing voices are safe, and native playback failure returns to text', () => {
  const synth = new Synth()
  assert.equal(narrationVoice(synth.getVoices(), 'vi', 'en').voiceURI, 'vi')
  assert.equal(narrationVoice([], 'vi'), undefined)
  const reader = new TourNarrator(synth, Utterance)
  synth.speak = () => { throw new Error('audio-unavailable') }
  assert.equal(reader.play(['hello']), false); assert.equal(reader.state.status, 'error')
  assert.equal(reader.play([]), false)
})

test('Vietnamese narration never falls back to the English system voice and recovers when voices load',()=>{
  const synth=new Synth(),reader=new TourNarrator(synth,Utterance)
  synth.getVoices=()=>[{voiceURI:'en',lang:'en-US',default:true}]
  assert.equal(reader.play(['Chào mừng bạn đến Hà Nội'],{lang:'vi',voiceURI:'en'}),false)
  assert.equal(reader.state.error,'missing-voice');assert.equal(synth.spoken.length,0)
  synth.getVoices=()=>[{voiceURI:'en',lang:'en-US',default:true},{voiceURI:'vi',lang:'VI_VN'}]
  assert.equal(reader.play(['Chào mừng bạn đến Hà Nội'],{lang:'vi',voiceURI:'en'}),true)
  assert.equal(synth.spoken[0].lang,'vi-VN');assert.equal(synth.spoken[0].voice.voiceURI,'vi')
  assert.equal(narrationVoices([{lang:'vix'},{lang:'vi-VN'},{lang:'VI_vn'}],'vi').length,2)
})
