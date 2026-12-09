import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TourNarrator } from '../lib/tourNarrator.js'

const KEY = 'foodtrip.walk.narration'
function preferences() { try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} } }

export function useTourNarration({ contentKey, script, lang, arrived, enabled, input }) {
  const [initial] = useState(preferences)
  const [rate, setRate] = useState([0.85, 1, 1.15].includes(initial.rate) ? initial.rate : 1)
  const [voiceURI, setVoiceURI] = useState(typeof initial.voiceURI === 'string' ? initial.voiceURI : '')
  const [autoRead, setAutoRead] = useState(false), [supported, setSupported] = useState(false), [voices, setVoices] = useState([])
  const [state, setState] = useState({ status: 'idle', index: 0, total: 0 })
  const controller = useRef(null), readKeys = useRef(new Set())
  useLayoutEffect(() => {
    const synth = window.speechSynthesis, Utterance = window.SpeechSynthesisUtterance, controls = input.current
    if (!synth?.speak || !Utterance) return undefined
    let active = true
    const narrator = new TourNarrator(synth, Utterance, (next) => {
      controls.narrationActive = next.status === 'playing'
      if (active) setState(next)
    })
    controller.current = narrator; setSupported(true)
    const loadVoices = () => setVoices(synth.getVoices?.() ?? [])
    loadVoices(); synth.addEventListener?.('voiceschanged', loadVoices)
    const hidden = () => { if (document.hidden) narrator.pause() }
    const blur = () => narrator.pause()
    document.addEventListener('visibilitychange', hidden); window.addEventListener('blur', blur)
    return () => {
      active = false; narrator.stop(); controls.narrationActive = false; controller.current = null
      synth.removeEventListener?.('voiceschanged', loadVoices); document.removeEventListener('visibilitychange', hidden); window.removeEventListener('blur', blur)
    }
  }, [input])
  const stop = useCallback(() => controller.current?.stop(), [])
  const play = useCallback(() => controller.current?.play(script, { lang, rate, voiceURI }) ?? false, [script, lang, rate, voiceURI])
  const pause = useCallback(() => controller.current?.pause(), [])
  const resume = useCallback(() => controller.current?.resume(), [])
  useEffect(() => { stop() }, [contentKey, stop])
  useEffect(() => { if (!enabled) stop() }, [enabled, stop])
  useEffect(() => {
    if (enabled && autoRead && supported && arrived && !readKeys.current.has(contentKey)) {
      readKeys.current.add(contentKey)
      if (controller.current?.state.status !== 'playing') play()
    }
  }, [enabled, autoRead, supported, arrived, contentKey, play])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ rate, voiceURI })) } catch { /* private mode */ } }, [rate, voiceURI])
  const changeRate = (value) => { stop(); setRate(value) }
  const changeVoice = (value) => { stop(); setVoiceURI(value) }
  const matchingVoices = voices.filter((v) => v.lang?.toLowerCase().startsWith(lang === 'en' ? 'en' : 'vi'))
  return { ...state, supported, voices: matchingVoices, rate, voiceURI: matchingVoices.some((v) => v.voiceURI === voiceURI) ? voiceURI : '', autoRead, setAutoRead, changeRate, changeVoice, play, pause, resume, stop }
}
