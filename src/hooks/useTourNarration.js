import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { recordedNarration, RecordedTourNarrator } from '../lib/recordedTourNarrator.js'

const KEY = 'foodtrip.walk.narration'
function preferences() { try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} } }

export function useTourNarration({ contentKey, script, lang, arrivalKey=null, arrivalScript=[], enabled, input }) {
  const [initial] = useState(preferences)
  const [rate, setRate] = useState([0.85, 1, 1.15].includes(initial.rate) ? initial.rate : 1)
  const [autoRead, setAutoEnabled] = useState(false), [preparing,setPreparing]=useState(false), [supported, setSupported] = useState(false)
  const [state, setState] = useState({ status: 'idle', index: 0, total: 0,activeKey:null,source:null })
  const [session,setSession]=useState(0)
  const controller = useRef(null), readKeys = useRef(new Set())
  const track=useMemo(()=>lang==='vi'?recordedNarration(contentKey,script):null,[contentKey,script,lang])
  const arrivalTrack=useMemo(()=>arrivalKey?recordedNarration(arrivalKey,arrivalScript):null,[arrivalKey,arrivalScript])
  const playing=useRef({key:null,track:null,source:null}),timer=useRef(null),suppressed=useRef(null),epoch=useRef(0)
  const latest=useRef(null)
  latest.current={contentKey,track,arrivalKey,rate,enabled}
  const cancelPending=useCallback(()=>{epoch.current++;clearTimeout(timer.current)},[])
  useLayoutEffect(() => {
    const controls = input.current
    if (typeof window.Audio!=='function') return undefined
    let active = true
    const narrator = new RecordedTourNarrator(()=>new window.Audio(), (next) => {
      controls.narrationActive = ['playing','loading'].includes(next.status)
      if(next.status==='playing'&&playing.current.key===latest.current.arrivalKey)readKeys.current.add(playing.current.key)
      if (active) setState({...next,activeKey:playing.current.key,source:playing.current.source})
    })
    controller.current = narrator; setSupported(true)
    const hidden = () => { if (document.hidden) narrator.pause() }
    const blur = () => narrator.pause()
    document.addEventListener('visibilitychange', hidden); window.addEventListener('blur', blur)
    return () => {
      active = false;cancelPending();narrator.stop();controls.narrationActive = false;controller.current = null
      document.removeEventListener('visibilitychange', hidden); window.removeEventListener('blur', blur)
    }
  }, [input,cancelPending])
  const resetPlayback=useCallback(()=>{
    playing.current={key:null,track:null,source:null};controller.current?.stop()
  },[])
  const stop = useCallback(() => {
    clearTimeout(timer.current);suppressed.current=latest.current.arrivalKey;resetPlayback()
  },[resetPlayback])
  useLayoutEffect(()=>{
    const controls=input.current
    controls.stopTourVoice=stop
    return ()=>{delete controls.stopTourVoice}
  },[input,stop])
  const start=useCallback((audio,key,source)=>{
    if(!audio)return false
    clearTimeout(timer.current);playing.current={key,track:audio,source}
    return controller.current?.play(audio,{rate:latest.current.rate})??false
  },[])
  const play = useCallback(() => {
    const current=playing.current
    return current.source==='arrival'&&current.track?start(current.track,current.key,'arrival'):start(latest.current.track,latest.current.contentKey,'manual')
  },[start])
  const pause = useCallback(() => controller.current?.pause(), [])
  const resume = useCallback(() => controller.current?.resume(), [])
  useLayoutEffect(() => { if(playing.current.source!=='arrival')resetPlayback() }, [contentKey, resetPlayback])
  useEffect(() => { if (!enabled)stop() }, [enabled, stop])
  useEffect(() => {
    clearTimeout(timer.current)
    if(suppressed.current!==arrivalKey)suppressed.current=null
    if(!enabled||!autoRead||!supported||!arrivalTrack||readKeys.current.has(arrivalKey)||suppressed.current===arrivalKey)return undefined
    const pending=setTimeout(()=>{
      if(input.current.life?.kind==='talk'||latest.current.arrivalKey!==arrivalKey||!latest.current.enabled||document.hidden||readKeys.current.has(arrivalKey))return
      const status=controller.current?.state.status
      if(playing.current.key===arrivalKey&&['playing','loading','paused'].includes(status)){
        if(status==='playing')readKeys.current.add(arrivalKey)
        return
      }
      start(arrivalTrack,arrivalKey,'arrival')
    },700)
    timer.current=pending
    return ()=>clearTimeout(pending)
  }, [enabled, autoRead, supported, arrivalTrack, arrivalKey, start,session,input])
  const resetAutoHistory=useCallback(()=>{
    readKeys.current.clear();suppressed.current=null;setSession(value=>value+1)
  },[])
  const setAutoRead=useCallback(async(value)=>{
    const request=++epoch.current
    setAutoEnabled(false);stop()
    if(!value){setPreparing(false);return false}
    readKeys.current.clear();suppressed.current=null;setPreparing(true)
    const ready=await controller.current?.unlock()
    if(request!==epoch.current)return false
    setPreparing(false);setAutoEnabled(Boolean(ready))
    return Boolean(ready)
  },[stop])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ rate })) } catch { /* private mode */ } }, [rate])
  const changeRate = (value) => { setRate(value);controller.current?.setRate(value) }
  return { ...state, supported:supported&&Boolean(playing.current.source==='arrival'?playing.current.track:track), rate, autoRead, preparing,setAutoRead,resetAutoHistory,changeRate, play, pause, resume, stop }
}
