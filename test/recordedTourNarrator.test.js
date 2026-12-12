import {test} from 'node:test'
import assert from 'node:assert/strict'
import {statSync,readFileSync,readdirSync} from 'node:fs'
import recordings from '../src/data/walkNarrationVi.js'
import {LANDMARKS,SCENES} from '../src/data/landmarks.js'
import {introStory,narrationScript,stopStory} from '../src/data/walkStories.js'
import {recordedNarration,RecordedTourNarrator} from '../src/lib/recordedTourNarrator.js'

class Audio {
  src='';currentTime=0;paused=true;plays=0;loads=0
  play(){this.plays++;this.paused=false;this.onplaying?.();return Promise.resolve()}
  pause(){this.paused=true;this.onpause?.()}
  removeAttribute(name){if(name==='src')this.src=''}
  load(){this.loads++;this.currentTime=0}
}
const track={src:'/test.mp3',cues:[0,2,12,18],duration:25}

test('all 30 introductions and stop recordings exist, match current Vietnamese copy and have paragraph cues',()=>{
  let count=0,total=0
  assert.equal(recordings.profile,'piper-vi-v3')
  assert.ok(statSync(new URL('../public/audio/walk-vi/ready-v1.mp3',import.meta.url)).size>0)
  for(const landmark of LANDMARKS)for(const spot of [null,...SCENES[landmark.id].spots]){
    const chunks=narrationScript(spot?stopStory(landmark.id,spot,'vi'):introStory(landmark),spot?.kind,'vi')
    const audio=recordedNarration(`${landmark.id}:${spot?.id??'intro'}:vi`,chunks)
    assert.ok(audio);assert.equal(audio.cues.length,chunks.length);assert.equal(audio.cues[0],0)
    assert.ok(audio.src.includes('piper-vi-v3'))
    assert.ok(audio.cues.every((cue,i)=>i===0||cue>audio.cues[i-1]))
    assert.ok(audio.duration>audio.cues.at(-1)&&audio.duration<90)
    const file=new URL(`../public${audio.src}`,import.meta.url),size=statSync(file).size
    assert.ok(size>5000);assert.equal(readFileSync(file).toString('ascii',0,3),'ID3')
    total+=size;count++
  }
  assert.equal(count,30);assert.equal(Object.keys(recordings.tracks).length,count)
  assert.equal(readdirSync(new URL('../public/audio/walk-vi/',import.meta.url)).filter(name=>name.endsWith('.mp3')).length,count+1,'only active recordings and the audio-unlock clip ship')
  assert.ok(total<6*1024*1024,'recordings remain a small on-demand download')
  assert.equal(recordedNarration('chua-mot-cot:intro:vi',['changed story']),null)
})

test('audio stays unloaded until play; one file tracks paragraphs, pauses, resumes and changes rate in place',()=>{
  let created=0
  const audio=new Audio(),reader=new RecordedTourNarrator(()=>{created++;return audio})
  assert.equal(created,0)
  assert.equal(reader.play(track,{rate:.85}),true)
  assert.equal(created,1);assert.equal(audio.preload,'none');assert.equal(reader.state.status,'playing')
  audio.currentTime=13;audio.ontimeupdate();assert.equal(reader.state.index,2)
  reader.pause();assert.equal(reader.state.status,'paused');assert.equal(audio.currentTime,13)
  reader.setRate(1.15);assert.equal(audio.playbackRate,1.15);assert.equal(audio.currentTime,13)
  reader.resume();assert.equal(reader.state.status,'playing');assert.equal(audio.plays,2)
  audio.onended();assert.equal(reader.state.status,'done');assert.equal(reader.state.total,4)
  assert.equal(audio.src,'');assert.equal(audio.paused,true)
})

test('stop releases the decoder and late events cannot restart old stop audio',()=>{
  const audio=new Audio(),reader=new RecordedTourNarrator(()=>audio)
  reader.play(track);const oldEnd=audio.onended,oldError=audio.onerror,oldTime=audio.ontimeupdate
  reader.stop();assert.equal(audio.src,'');assert.equal(audio.paused,true);assert.equal(reader.state.status,'idle')
  reader.play({...track,src:'/new.mp3'})
  oldEnd();oldError();oldTime()
  assert.equal(audio.src,'/new.mp3');assert.equal(reader.state.status,'playing');assert.equal(reader.state.index,0)
  reader.stop();assert.equal(audio.onended,null)
})

test('play rejection and network failure return to a retryable text view',async()=>{
  const audio=new Audio(),reader=new RecordedTourNarrator(()=>audio)
  audio.play=()=>Promise.reject(Object.assign(new Error('blocked'),{name:'NotAllowedError'}))
  reader.play(track);await Promise.resolve();await Promise.resolve()
  assert.equal(reader.state.status,'error');assert.equal(reader.state.error,'blocked');assert.equal(audio.src,'')
  audio.play=Audio.prototype.play
  assert.equal(reader.play(track),true)
  audio.onerror();assert.equal(reader.state.status,'error');assert.equal(audio.src,'')
  assert.equal(reader.play(track),true);assert.equal(reader.state.status,'playing')
})

test('pausing during buffering invalidates the old play promise without interrupting resume',async()=>{
  const audio=new Audio(),rejects=[],reader=new RecordedTourNarrator(()=>audio)
  audio.play=()=>new Promise((resolve,reject)=>rejects.push(reject))
  reader.play(track);assert.equal(reader.state.status,'loading')
  reader.pause();assert.equal(reader.state.status,'paused')
  reader.resume();assert.equal(reader.state.status,'loading')
  rejects[0](Object.assign(new Error('old attempt cancelled'),{name:'AbortError'}))
  await Promise.resolve();await Promise.resolve()
  assert.equal(reader.state.status,'loading')
  audio.onplaying();assert.equal(reader.state.status,'playing')
  reader.stop()
})

test('one gesture unlocks the same media element for later arrival playback',async()=>{
  let created=0
  const audio=new Audio(),reader=new RecordedTourNarrator(()=>{created++;return audio})
  assert.equal(await reader.unlock(),true)
  assert.equal(created,1);assert.equal(audio.src,'');assert.equal(reader.state.status,'idle')
  reader.play(track)
  assert.equal(created,1);assert.equal(reader.state.status,'playing')
  assert.equal(await reader.unlock(),true)
  assert.equal(audio.src,track.src);assert.equal(audio.paused,false)
  reader.stop()
})
