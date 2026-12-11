import recordings from '../data/walkNarrationVi.js'
import {narrationFingerprint} from './narrationFingerprint.js'

export function recordedNarration(contentKey,chunks) {
  const track=recordings.tracks[contentKey]
  return track?.hash===narrationFingerprint(chunks)?track:null
}

/** One reusable media element, loaded only by play(). The audio contains the
 * whole stop, so paragraph transitions never require another autoplay grant. */
export class RecordedTourNarrator {
  constructor(createAudio,onChange=()=>{}) {
    this.createAudio=createAudio;this.onChange=onChange
    this.token=this.attempt=0;this.index=0;this.track=null;this.audio=null
    this.state={status:'idle',index:0,total:0,error:null}
  }
  emit(status,error=null) {
    this.state={status,index:this.index,total:this.track?.cues.length??0,error}
    this.onChange(this.state)
  }
  release() {
    this.token++;this.attempt++
    if(!this.audio)return
    for(const event of ['onplaying','onended','onerror','ontimeupdate','onpause','onwaiting'])this.audio[event]=null
    this.audio.pause();this.audio.removeAttribute('src');this.audio.load()
  }
  stop(notify=true) {
    this.release();this.track=null;this.index=0
    if(notify)this.emit('idle')
  }
  fail(token,error) {
    if(token!==this.token)return
    this.stop(false);this.emit('error',error?.name==='NotAllowedError'?'blocked':'audio-unavailable')
  }
  requestPlay() {
    const token=this.token,attempt=++this.attempt
    try{
      const result=this.audio.play()
      Promise.resolve(result).catch(error=>{
        if(token===this.token&&attempt===this.attempt&&this.state.status!=='paused')this.fail(token,error)
      })
      return true
    }catch(error){this.fail(token,error);return false}
  }
  async unlock() {
    if(this.unlocked)return true
    this.stop(false)
    const token=this.token
    try{
      const audio=this.audio??=this.createAudio()
      audio.preload='none';audio.src='/audio/walk-vi/ready-v1.mp3';audio.volume=.85
      await audio.play()
      if(token!==this.token)return false
      this.unlocked=true;this.stop(false);this.emit('idle')
      return true
    }catch(error){if(token===this.token)this.fail(token,error);return false}
  }
  play(track,{rate=1}={}) {
    this.stop(false)
    if(!track?.src||!track.cues?.length){this.emit('error','missing-audio');return false}
    this.track=track;this.index=0
    try{
      const audio=this.audio??=this.createAudio(),token=this.token
      audio.preload='none';audio.src=track.src;audio.volume=.85;audio.preservesPitch=true
      this.setRate(rate)
      audio.onplaying=()=>{
        if(token!==this.token)return
        this.unlocked=true
        if(this.state.status==='paused'){audio.pause();return}
        if(this.state.status!=='playing')this.emit('playing')
      }
      audio.onwaiting=()=>{if(token===this.token&&this.state.status==='playing')this.emit('loading')}
      audio.onpause=()=>{if(token===this.token&&['playing','loading'].includes(this.state.status))this.emit('paused')}
      audio.ontimeupdate=()=>{
        if(token!==this.token)return
        let index=0
        while(index+1<track.cues.length&&audio.currentTime>=track.cues[index+1])index++
        if(index!==this.index){this.index=index;this.emit(this.state.status)}
      }
      audio.onended=()=>{
        if(token!==this.token)return
        this.index=track.cues.length-1;this.release();this.emit('done')
      }
      audio.onerror=()=>this.fail(token,audio.error)
      this.emit('loading')
      return this.requestPlay()
    }catch(error){this.fail(this.token,error);return false}
  }
  setRate(rate) {
    const value=Number.isFinite(rate)?Math.max(.75,Math.min(1.25,rate)):1
    if(this.audio)this.audio.playbackRate=value
  }
  pause() {
    if(!['playing','loading'].includes(this.state.status))return
    this.attempt++;this.audio.pause();this.emit('paused')
  }
  resume() {
    if(this.state.status!=='paused')return
    this.emit('loading');this.requestPlay()
  }
}
