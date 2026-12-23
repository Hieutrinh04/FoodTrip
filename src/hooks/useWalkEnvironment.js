import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { WalkAudio } from '../lib/walkAudio.js'
import { PERIODS, WEATHER, clampVolume, resolvePeriod, spatialSound } from '../lib/walkEnvironment.js'
import { WALK_QUALITY } from '../lib/walkControls.js'

const KEY = 'foodtrip.walk.environment'
function saved() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} }
}

export function useWalkEnvironment({ id, input, dark }) {
  const [initial] = useState(saved)
  const [period, setPeriod] = useState(PERIODS.includes(initial.period) ? initial.period : 'auto')
  const [weather, setWeather] = useState(WEATHER.includes(initial.weather) ? initial.weather : 'clear')
  const [volume, setVolume] = useState(clampVolume(initial.volume ?? 0.45))
  const [quality, setQuality] = useState(WALK_QUALITY.includes(initial.quality) ? initial.quality : 'auto')
  const [enabled, setEnabled] = useState(false), [audioError, setAudioError] = useState(false)
  const [appearanceDark, setAppearanceDark] = useState(dark)
  const engine = useRef(null), enabledRef = useRef(false), busy = useRef(false)
  const current = useRef(null)
  const resolved = resolvePeriod(period, appearanceDark)
  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const read = () => { const theme = document.documentElement.dataset.theme; setAppearanceDark(theme ? theme === 'dark' : system.matches) }
    const observer = new MutationObserver(read)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    system.addEventListener('change', read); read()
    return () => { observer.disconnect(); system.removeEventListener('change', read) }
  }, [])
  useEffect(() => { current.current = { id, weather, night: resolved === 'night', volume } }, [id, weather, resolved, volume])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ period, weather, volume, quality })) } catch { /* private browsing */ } }, [period, weather, volume, quality])
  // Close sound before the expensive WebGL tree starts its deferred disposal.
  // A hidden Suspense route also releases audio and starts muted when restored.
  useLayoutEffect(() => {
    setEnabled(false)
    return () => {
      enabledRef.current = false
      const audio = engine.current; engine.current = null
      audio?.dispose().catch(() => {})
    }
  }, [])

  const toggleSound = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      if (enabledRef.current) {
        enabledRef.current = false; setEnabled(false); await engine.current?.pause()
      } else {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext
        if (!AudioContext) throw new Error('audio-unavailable')
        if (!engine.current) engine.current = new WalkAudio(new AudioContext())
        await engine.current.start()
        enabledRef.current = true; setEnabled(true); setAudioError(false)
      }
    } catch { enabledRef.current = false; setEnabled(false); setAudioError(true) }
    finally { busy.current = false }
  }, [])

  useEffect(() => {
    let lastDistance = 0, lastStep = 0
    const tick = () => {
      if (!enabledRef.current || document.hidden || !engine.current || !current.current) return
      const telemetry = input.current.environment
      engine.current.update({ ...current.current, volume: input.current.life?.listening ? 0 : current.current.volume * (input.current.narrationActive || input.current.life?.speaking ? 0.3 : 1), sheltered: Boolean(telemetry?.indoors) })
      if (!telemetry) return
      const distance = telemetry.distance ?? 0, t = performance.now()
      if (telemetry.speed > 0.1 && distance - lastDistance >= (telemetry.speed > 5 ? 0.9 : 0.58) && t - lastStep > 160) {
        engine.current.step(telemetry.surface, telemetry.speed > 5, current.current.weather === 'rain' && !telemetry.indoors); lastDistance = distance; lastStep = t
      } else if (telemetry.speed <= 0.1) lastDistance = distance
    }
    const timer = setInterval(tick, 100)
    const visibility = () => {
      if (!engine.current) return
      if (document.hidden) engine.current.pause().catch(() => {})
      else if (enabledRef.current) engine.current.start().catch(() => { enabledRef.current = false; setEnabled(false); setAudioError(true) })
    }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      clearInterval(timer); document.removeEventListener('visibilitychange', visibility)
    }
  }, [input])

  const playActivity = useCallback((kind, spot) => {
    if (!enabledRef.current || document.hidden) return
    const p = input.current.position
    const { distance, pan } = spatialSound(p, spot, input.current.cameraYaw ?? 0)
    engine.current?.activity(kind, distance, pan)
  }, [input])

  return { period, setPeriod, resolved, weather, setWeather, volume, setVolume, quality, setQuality, enabled, toggleSound, audioError, playActivity }
}
