import LifePanel from '../components/explore3d/LifePanel.jsx'
import { paddle, withGuide } from '../lib/walkLife.js'
import { aerialViews, frameLandmark } from '../lib/aerialViews.js'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Camera, Play, Pause, ArrowLeft, ArrowsClockwise, Mountains, Minus, Plus, Question, CaretDown, ChatCircleDots, CloudSun, CubeFocus, Footprints, Globe, Info, PaperPlaneRight, Users, X } from '@phosphor-icons/react'
import { LANDMARKS, SCENES } from '../data/landmarks.js'
import { getCity, getPlace } from '../data/destinations.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { useTheme } from '../hooks/useTheme.js'
import { useMotionPreference } from '../motion/MotionPreference.jsx'
import { usePageMeta } from '../hooks/usePageMeta.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { profileOf } from '../lib/profile.js'
import { REACTIONS, addStamp, explorerIdentity } from '../lib/explorePassport.js'
import { usePlaceRoom } from '../hooks/usePlaceRoom.js'
import { bearing, streetViewLink } from '../lib/geo3d.js'
import { CHAT_MAX, nearestSpot } from '../lib/walk.js'
import { ACTIVITY_TIMING, activityCooldown, reactionActivity } from '../lib/walkAnimation.js'
import { explore3dPath, walkPath } from '../lib/exploreUrl.js'
import { useToast } from '../components/ui/Toast.jsx'
import NotFound from './NotFound.jsx'
import { useWalkEnvironment } from '../hooks/useWalkEnvironment.js'
import EnvironmentPanel from '../components/explore3d/EnvironmentPanel.jsx'
import WalkJoystick from '../components/explore3d/WalkJoystick.jsx'
import WalkMiniMap from '../components/explore3d/WalkMiniMap.jsx'
import { resetWalkInput } from '../lib/walkControls.js'
import { WALK_REFERENCES } from '../data/walkStories.js'
import { webglAvailable } from '../lib/webgl.js'
import SceneBoundary from '../components/explore3d/SceneBoundary.jsx'
import WalkSceneFallback from '../components/explore3d/WalkSceneFallback.jsx'

const PlaceScene = lazy(() => import('../components/explore3d/PlaceScene.jsx'))

const ACTIONS = {
  incense: { icon: '🙏', vi: 'Thắp hương', en: 'Light incense', did: { vi: 'vừa thắp hương', en: 'lit incense' }, life: 10000 },
  lantern: { icon: '🏮', vi: 'Thả đèn hoa đăng', en: 'Float a lantern', did: { vi: 'vừa thả đèn hoa đăng', en: 'floated a lantern' }, life: 20000 },
  fire: { icon: '🔥', vi: 'Cho rồng phun lửa', en: 'Make the dragon breathe fire', did: { vi: 'vừa cho rồng phun lửa', en: 'made the dragon breathe fire' }, life: 3200 },
  drum: { icon: '🥁', vi: 'Đánh trống', en: 'Beat the drum', did: { vi: 'vừa đánh trống', en: 'beat the drum' }, life: 3000 },
  food: { icon: '🍜', vi: 'Thưởng thức món ngon', en: 'Taste the local food', did: { vi: 'đang thưởng thức món ngon', en: 'is tasting the food' }, life: 4000 },
  flute: { icon: '🎵', vi: "Thổi sáo H'Mông", en: "Play the H'Mông flute", did: { vi: "vừa thổi sáo H'Mông", en: "played the H'Mông flute" }, life: 4500 },
  photo: { icon: '📸', vi: 'Chụp ảnh lưu niệm', en: 'Take a souvenir photo', did: { vi: 'vừa chụp ảnh', en: 'took a photo' }, life: 0 },
}

const C = {
  vi: {
    back: 'Bản đồ', here: (n) => `${n} người ở đây`, info: 'Thông tin', ambience: 'Không gian', chat: 'Trò chuyện', say: 'Nhắn với mọi người…', send: 'Gửi',
    refused: 'Không gửi được: tin nhắn trống, gửi quá nhanh, hoặc có đường link / số điện thoại / email.',
    you: 'Bạn', loading: 'Đang dựng khung cảnh…', stamped: (name) => `Đã đóng dấu ${name} vào hộ chiếu.`, photoSaved: 'Đã lưu ảnh lưu niệm.',
    performing: 'Đang thực hiện…', photoFailed: 'Chưa lưu được ảnh. Hãy thử lại khi khung cảnh đã tải xong.',
    movement: 'Di chuyển', forward: 'Đi tới', backStep: 'Lùi lại', left: 'Sang trái', right: 'Sang phải', run: 'Chạy', resetView: 'Đặt lại góc nhìn', touchHelp: 'Kéo cần để đi · kéo cảnh để nhìn · chụm hai ngón để thu phóng',
    food: 'Món ngon quanh đây', view360: 'Xem 360° thật', joined: 'Bạn đã đến. Chạm vào vòng sáng để đi tới và tương tác.', ephemeral: 'Tin nhắn không được lưu lại.',
  },
  en: {
    back: 'Map', here: (n) => `${n} here`, info: 'About', ambience: 'Atmosphere', chat: 'Chat', say: 'Say something…', send: 'Send',
    refused: "Not sent: empty, too fast, or it contains a link / phone number / email.",
    you: 'You', loading: 'Building the scene…', stamped: (name) => `${name} stamped in your passport.`, photoSaved: 'Souvenir photo saved.',
    performing: 'In progress…', photoFailed: 'Could not save the photo. Try again once the scene has loaded.',
    movement: 'Movement', forward: 'Move forward', backStep: 'Move back', left: 'Move left', right: 'Move right', run: 'Run', resetView: 'Reset camera', touchHelp: 'Drag the stick to walk · drag the scene to look · pinch to zoom',
    food: 'Good food nearby', view360: 'Real 360° views', joined: "You've arrived. Tap a glowing spot to walk there and interact!", ephemeral: 'Messages are not kept.',
  },
}

const KEYMAP = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run' }

/** /explore/3d/:id — walk around one landmark with everyone else who is there. */
export default function ExplorePlace() {
  const { id } = useParams()
  const landmark = LANDMARKS.find((l) => l.id === id)
  return landmark ? <LandmarkExperience landmark={landmark} /> : <NotFound />
}

function LandmarkExperience({ landmark }) {
  const { lang } = useLanguage()
  const [supported, setSupported] = useState(webglAvailable), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0)
  const [Renderer, setRenderer] = useState(() => PlaceScene)
  const [sceneProps, setSceneProps] = useState(null), [readyId, setReadyId] = useState(null)
  const ready = useCallback((id) => setReadyId(id), [])
  const fail = useCallback(() => { setSceneProps(null); setReadyId(null); setFailed(true) }, [])
  usePageMeta({ title: landmark.name[lang], description: landmark.blurb[lang] })
  useEffect(() => { setFailed(false) }, [landmark.id])
  const retry = () => {
    setSupported(webglAvailable()); setFailed(false); setReadyId(null); setSceneProps(null); setAttempt((n) => n + 1)
    setRenderer(() => lazy(() => import('../components/explore3d/PlaceScene.jsx')))
  }
  const fallback = <WalkSceneFallback landmark={landmark} lang={lang} onRetry={retry} />
  return <SceneBoundary key={attempt} resetKey={landmark.id} fallback={fallback} onError={fail}>
    {supported && !failed ? <section className="walk-scene relative h-[calc(100dvh-72px)] min-h-[240px] overflow-hidden bg-paper-2 select-none">
      <div className="absolute inset-0 touch-none">
        <Suspense fallback={null}>{sceneProps && <Renderer {...sceneProps} onReady={ready} />}</Suspense>
        {readyId !== landmark.id && <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center bg-paper-2 font-utility text-sm text-ink-muted"><span className="flex items-center gap-2"><CubeFocus size={18} className="float-soft" />{C[lang].loading}</span></div>}
      </div>
      <PlaceRoom key={landmark.id} landmark={landmark} scene={SCENES[landmark.id]} publishScene={setSceneProps} onSceneLost={fail} />
    </section> : fallback}
  </SceneBoundary>
}

function OrbitMeter({canvasRef}) {
  const [reading,setReading] = useState('… FPS')
  useEffect(()=>{
    const update=()=>{
      const canvas=canvasRef.current
      if (!canvas || document.hidden || !canvas.dataset.fps) return
      setReading(`${canvas.dataset.fps} FPS · ${canvas.width} × ${canvas.height}`)
    }
    const timer=window.setInterval(update,1000)
    return ()=>window.clearInterval(timer)
  },[canvasRef])
  return <span className="walk-fps">{reading}</span>
}

function PlaceRoom({ landmark, scene: baseScene, publishScene, onSceneLost }) {
  const scene=useMemo(()=>withGuide(baseScene),[baseScene])
  const navigate = useNavigate()
  const { lang } = useLanguage()
  const c = C[lang]
  const { effectiveTheme } = useTheme()
  const { effective } = useMotionPreference()
  const toast = useToast()
  const { user } = useAuth()
  const [seed] = useState(() => Math.random())
  const identity = useMemo(() => explorerIdentity(profileOf(user).name, seed), [user, seed])

  const input = useRef({ keys: {}, yaw: 0, pitch: 0.42, distance: 8.5, target: null })
  const environment = useWalkEnvironment({ id: landmark.id, input, dark: effectiveTheme === 'dark' })
  const playActivity = environment.playActivity
  const objectRefs = useRef(new Map())
  const tagRefs = useRef(new Map())
  const canvasRef = useRef(null)
  const captureRef = useRef(null)
  const releaseCanvas = useRef(null)
  const surface = useRef(null)
  const bindCanvas = useCallback(() => {
    releaseCanvas.current?.()
    if (!surface.current) return
    const { canvas, capture } = surface.current
    canvasRef.current = canvas; captureRef.current = capture
    const lost = (event) => { event.preventDefault(); resetWalkInput(input.current); onSceneLost() }
    canvas.addEventListener('webglcontextlost', lost)
    releaseCanvas.current = () => { canvas.removeEventListener('webglcontextlost', lost); canvasRef.current = captureRef.current = null }
  }, [onSceneLost])
  const receiveCanvas = useCallback((canvas, capture) => { surface.current = { canvas, capture }; bindCanvas() }, [bindCanvas])
  useEffect(() => { bindCanvas(); return () => releaseCanvas.current?.() }, [bindCanvas])
  const [near, setNear] = useState(null)
  const [lastInteraction, setLastInteraction] = useState(null)
  const [visited, setVisited] = useState(() => {
    try { const values = JSON.parse(localStorage.getItem(`foodtrip.walk.visited.${landmark.id}`)); return new Set(Array.isArray(values) ? values.filter((id) => scene.spots.some((s) => s.id === id)) : []) } catch { return new Set() }
  })
  useEffect(() => { try { localStorage.setItem(`foodtrip.walk.visited.${landmark.id}`, JSON.stringify([...visited])) } catch { /* private browsing */ } }, [visited, landmark.id])
  const receiveNear = useCallback((spot) => {
    setNear(spot)
    if (spot) setVisited((previous) => previous.has(spot.id) ? previous : new Set([...previous, spot.id]))
  }, [])
  const [effects, setEffects] = useState([])
  const [activity, setActivity] = useState(null)
  const [running, setRunning] = useState(false)
  const runTouch = useRef(-Infinity)
  const toggleRunning = () => {
    const next=!input.current.runToggle
    input.current.runToggle=next;setRunning(next)
  }
  const effectTimers = useRef(new Set())
  useEffect(() => {
    const timers = effectTimers.current
    return () => { timers.forEach(clearTimeout); timers.clear() }
  }, [])
  const expire = useCallback((callback, delay) => {
    const timer = setTimeout(() => { effectTimers.current.delete(timer); callback() }, delay)
    effectTimers.current.add(timer)
  }, [])
  const [bubbles, setBubbles] = useState({}) // key → { text, at }
  const [panel, setPanel] = useState(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [draft, setDraft] = useState('')

  const nameOf = useCallback((key, peers, selfKey) => {
    if (key === selfKey) return c.you
    const p = peers.find((x) => x.key === key)
    return p?.name ?? p?.fallback?.[lang] ?? (lang === 'vi' ? 'Lữ khách' : 'Traveller')
  }, [c.you, lang])

  const bubble = useCallback((key, text) => {
    const message = { text, at: Date.now() }
    setBubbles(current => ({ ...current, [key]: message }))
    expire(() => setBubbles(current => {
      if (current[key] !== message) return current
      const remaining = { ...current }
      delete remaining[key]
      return remaining
    }), 6000)
  }, [expire])
  const peersRef = useRef([]), selfKeyRef = useRef(null), feed = useRef(null)

  const onAct = useCallback((key, spotId) => {
    const spot = scene.spots.find((s) => s.id === spotId)
    const action = spot && ACTIONS[spot.kind]
    if (!action) return
    playActivity(spot.kind, spot)
    const effect = { id: `${Date.now()}-${Math.random()}`, actor: key, kind: spot.kind, spot: spotId, born: performance.now(), angle: (Math.random() - 0.5) * 1.2 }
    setEffects((list) => [...list.slice(-24), effect])
    expire(() => setEffects((list) => list.filter((x) => x.id !== effect.id)), ACTIVITY_TIMING[spot.kind]?.life ?? action.life)
    if (key === selfKeyRef.current) {
      const accepted = { id: effect.id, kind: spot.kind }
      setActivity(accepted)
      expire(() => setActivity((current) => current?.id === accepted.id ? null : current), activityCooldown(spot.kind))
    }
    bubble(key, action.icon)
    feed.current?.(`${nameOf(key, peersRef.current, selfKeyRef.current)} ${action.did[lang]} ${action.icon}`)
  }, [scene, bubble, nameOf, lang, expire, playActivity])
  const onReact = useCallback((key, emoji) => {
    bubble(key, emoji)
    const kind = reactionActivity(emoji)
    const effect = { id: `${Date.now()}-${Math.random()}`, actor: key, kind, spot: null, born: performance.now() }
    setEffects((list) => [...list.slice(-24), effect])
    expire(() => setEffects((list) => list.filter((x) => x.id !== effect.id)), ACTIVITY_TIMING[kind].life)
  }, [bubble, expire])

  const room = usePlaceRoom(landmark.id, identity, { onAct, onReact })
  useEffect(() => { peersRef.current = room.peers; selfKeyRef.current = room.selfKey }, [room.peers, room.selfKey])

  // System lines (who did what) in the chat list, next to what people say.
  const [notes, setNotes] = useState([])
  useEffect(() => { feed.current = (text) => setNotes((n) => [...n.slice(-9), { id: `${Date.now()}-${Math.random()}`, text, at: Date.now() }]) }, [])

  // Chat bubbles over the speaker's head.
  const lastChatId = useRef(null)
  useEffect(() => {
    const last = room.chat.at(-1)
    if (last && last.id !== lastChatId.current) { lastChatId.current = last.id; bubble(last.key, last.text) }
  }, [room.chat, bubble])
  // A stamp for coming here.
  useEffect(() => {
    const r = addStamp(landmark.id, LANDMARKS.map((l) => l.id))
    toast.info(r.isNew ? c.stamped(landmark.name[lang]) : c.joined)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const savePhoto = useCallback(() => {
    try {
      const url = captureRef.current?.()
      if (!url) throw new Error('canvas-not-ready')
      const a = document.createElement('a')
      a.href = url
      a.download = `foodtrip-${landmark.id}.png`
      a.click()
      toast.success(c.photoSaved)
    } catch { toast.error(c.photoFailed) }
  }, [landmark.id, toast, c.photoSaved, c.photoFailed])

  // Keys: walking, and E for the spot in reach. Typing in the chat box never moves anyone.
  const doAction = useCallback((spot) => {
    if (!spot || !input.current.position || nearestSpot(input.current.position, scene)?.id !== spot.id) return
    resetWalkInput(input.current, 'interaction')
    if (!room.act(spot.id)) return
    setLastInteraction(spot.id)
    if (spot.kind === 'photo') {
      savePhoto()
    }
    if (spot.kind === 'food') setPanel('food')
  }, [room, scene, savePhoto])
  const nearRef = useRef(null)
  useEffect(() => { nearRef.current = near }, [near])
  const actRef = useRef(doAction)
  useEffect(() => {
    const controls = input.current
    actRef.current = doAction
    controls.performSpot = doAction
    return () => { delete controls.performSpot }
  }, [doAction])
  const startAbove = useLocation().state?.aerial === true
  const [aerial, setAerial] = useState(startAbove)
  const [preset, setPreset] = useState('wide')
  const [cruising, setCruising] = useState(false)
  const stopCruise = useCallback(() => {
    const view = input.current.aerial
    if (view) view.cruising = false
    setCruising(false)
  }, [])
  const manualView = useCallback(() => {
    stopCruise()
    const view = input.current.aerial
    if (view) view.framing = false
    setPreset(null)
  }, [stopCruise])
  const makeView = useCallback(() => ({
    ...frameLandmark(landmark.id, 'wide'), view: {}, onManual: manualView,
  }), [landmark.id, manualView])
  useLayoutEffect(() => {
    if (startAbove && !input.current.aerial) input.current.aerial = makeView()
  }, [makeView, startAbove])
  useEffect(() => {
    if (effective !== 'on' || panel) stopCruise()
  }, [effective, panel, stopCruise])
  const chooseAngle = useCallback((mode) => {
    const view = input.current.aerial
    if (!view) return
    stopCruise()
    Object.assign(view, frameLandmark(landmark.id, mode, view.view.yaw ?? view.yaw), { framing: true })
    setPreset(mode)
  }, [landmark.id, stopCruise])
  const toggleCruise = () => {
    const view = input.current.aerial
    if (!view || effective !== 'on') return
    view.cruising = !view.cruising
    setCruising(view.cruising)
    setPreset(null)
  }
  const [showFps,setShowFps] = useState(()=>{
    try { return localStorage.getItem('foodtrip.walk.showFps')==='1' } catch { return false }
  })
  const toggleFps = () => {
    setShowFps(!showFps)
    try { localStorage.setItem('foodtrip.walk.showFps',showFps?'0':'1') } catch { /* current visit only */ }
  }
  const toggleAerial = useCallback(() => {
    const controls = input.current
    resetWalkInput(controls, 'user')
    stopCruise()
    controls.aerial = controls.aerial ? null : makeView()
    setPreset('wide')
    controls.runToggle = false
    setRunning(false)
    setChatOpen(false)
    setPanel(null)
    setAerial(Boolean(controls.aerial))
  }, [makeView, stopCruise])
  const zoomAerial = factor => {
    manualView()
    const view = input.current.aerial
    if (view) view.distance = Math.max(3.5, Math.min(14, view.distance * factor))
  }
  const resetView = useCallback(() => {
    if (input.current.aerial) {
      chooseAngle('wide')
      return
    }
    input.current.yaw = 0; input.current.pitch = 0.42; input.current.distance = 8.5; input.current.lookUntil = performance.now() + 2500 }, [chooseAngle])
  useEffect(() => {
    const pressed = new Set()
    const controls = input.current
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable
    const down = (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyV' || (e.code === 'Escape' && controls.aerial)) {
        if (!e.repeat) toggleAerial()
        return
      }
      if (controls.aerial && e.code !== 'KeyR') {
        const mode = { Digit1: 'wide', Digit2: 'detail', Digit3: 'top' }[e.code]
        if (mode && !e.repeat) chooseAngle(mode)
        return
      }
      if (controls.life && e.code==='Escape') { controls.leaveLife(); return }
      if (controls.life?.kind==='boat' && e.code==='Space' && e.target.tagName!=='BUTTON') { e.preventDefault(); if(!e.repeat)paddle(controls.life); return }
      if (controls.life && e.code==='KeyE') return
      if (e.code === 'KeyE') { if (!e.repeat) actRef.current(nearRef.current); return }
      if (e.code === 'KeyR') { if (!e.repeat) resetView(); return }
      if (e.code === 'Escape') { resetWalkInput(input.current, 'user'); return }
      const k = KEYMAP[e.code]
      if (k) { pressed.add(e.code); input.current.keys[k] = true; e.preventDefault() }
    }
    const up = (e) => { const k = KEYMAP[e.code]; pressed.delete(e.code); if (k) input.current.keys[k] = [...pressed].some((code) => KEYMAP[code] === k) }
    const clear = () => { stopCruise(); pressed.clear(); resetWalkInput(input.current); input.current.runToggle = false; setRunning(false) }
    const focus = (e) => { if (typing(e)) clear() }
    const visibility = () => { if (document.hidden) clear() }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear)
    document.addEventListener('focusin', focus); document.addEventListener('visibilitychange', visibility)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); document.removeEventListener('focusin', focus); document.removeEventListener('visibilitychange', visibility); resetWalkInput(controls) }
  }, [resetView, toggleAerial, chooseAngle, stopCruise])

  function send(e) {
    e.preventDefault()
    if (room.say(draft)) setDraft('')
    else toast.error(c.refused)
  }

  const people = [{ key: 'self', isSelf: true, color: identity.color }, ...room.peers.map((p) => ({ key: p.key, color: p.color, name: p.name, fallback: p.fallback }))]
  const bubbleFor = (key) => { const b = bubbles[key === 'self' ? room.selfKey : key]; return b && Date.now() - b.at < 6000 ? b.text : null }
  const lines = [...room.chat.map((m) => ({ id: m.id, at: m.at, who: nameOf(m.key, room.peers, room.selfKey), text: m.text })), ...notes.map((n) => ({ id: n.id, at: n.at, note: true, text: n.text }))].sort((a, b) => a.at - b.at).slice(-8)
  const action = near && ACTIONS[near.kind]
  const city = getCity(landmark.city)
  const food = landmark.food.map(getPlace).filter(Boolean)
  const rendererProps = useMemo(() => ({ landmark, scene, dark: effectiveTheme === 'dark', period: environment.resolved,
    weather: environment.weather, quality: environment.quality, motion: effective === 'on', input, selfColor: identity.color, selfKey: room.selfKey,
    peers: room.peers, positions: room.positions, effects, onMove: room.reportPosition, onNear: receiveNear, nearSpotId: near?.id,
    tagRefs, objectRefs, onCanvas: receiveCanvas }),
  [landmark, scene, effectiveTheme, environment.resolved, environment.weather, environment.quality, effective, identity.color, room.selfKey,
    room.peers, room.positions, effects, room.reportPosition, receiveNear, near?.id, receiveCanvas])
  useLayoutEffect(() => { publishScene(rendererProps) }, [publishScene, rendererProps])

  return (
    <>

      {/* Name tags and bubbles, moved over each traveller by the scene. */}
      <div hidden={aerial} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {people.map((p) => {
          const text = bubbleFor(p.key)
          return (
            <div key={p.key} ref={(el) => { if (el) tagRefs.current.set(p.key, el); else tagRefs.current.delete(p.key) }} className="absolute left-0 top-0 flex flex-col items-center gap-1 opacity-0 will-change-transform">
              {text && <span className={`rise max-w-[220px] rounded-2xl bg-surface px-3 py-1.5 text-center shadow-lifted ${[...text].length <= 2 ? 'text-2xl' : 'text-sm'}`}>{text}</span>}
              <span className="whitespace-nowrap rounded-full border-2 px-2 py-0.5 font-utility text-[11px] font-bold shadow-soft" style={{ borderColor: p.color, background: p.isSelf ? 'var(--ink)' : 'var(--surface)', color: p.isSelf ? 'var(--paper)' : 'var(--ink)' }}>
                {p.isSelf ? c.you : p.name ?? p.fallback?.[lang]}
              </span>
            </div>
          )
        })}
      </div>

      <div className="walk-toolbar">
        <div className="walk-location">
          <Link to={explore3dPath(landmark.id)} aria-label={c.back} title={c.back} className="walk-back"><ArrowLeft size={18} weight="bold"/><span>{c.back}</span></Link>
          <div className="walk-destination">
            <select aria-label={lang === 'vi' ? 'Địa điểm tham quan' : 'Tour destination'} value={landmark.id} onChange={(event) => navigate(walkPath(event.target.value), { state: { aerial } })} className="font-display">
              {LANDMARKS.map(place => <option key={place.id} value={place.id}>{place.name[lang]}</option>)}
            </select>
            <CaretDown size={14} weight="bold" aria-hidden="true"/>
            <div className="walk-meta"><span>{city?.name[lang]}</span><Users size={13} weight="fill"/>{c.here(room.peers.length + 1)}</div>
          </div>
        </div>
        <div className="walk-tools">
          {[
            ['info', c.info, Info],
            ['ambience', c.ambience, CloudSun],
            ['help', lang==='vi'?'Điều khiển':'Controls', Question],
          ].map(([id,label,Icon])=><button key={id} type="button" aria-label={label} title={label}
            onClick={()=>setPanel(panel===id?null:id)} aria-expanded={panel===id}
            aria-controls={panel===id ? (id==='ambience'?'walk-environment':'walk-'+id) : undefined}>
            <Icon size={19} weight={panel===id?'fill':'regular'}/><span>{label}</span>
          </button>)}
        </div>
      </div>

      <LifePanel input={input} scene={scene} landmark={landmark} lang={lang} hidden={aerial || Boolean(panel)}/>
      {/* About this place / food. */}
      <div hidden={aerial || Boolean(panel)}><WalkMiniMap landmark={landmark} scene={scene} placeId={landmark.id} input={input} actions={ACTIONS} lang={lang} nearId={near?.id} lastInteraction={lastInteraction} visited={visited} obscured={aerial || Boolean(panel)} /></div>
      {panel && (
        <aside id={panel === 'ambience' ? 'walk-environment' : 'walk-' + panel} className="walk-popover rise absolute right-3 top-28 max-h-[60%] w-[min(360px,calc(100%-24px))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-lifted md:right-5 md:top-20">
          <button type="button" onClick={() => setPanel(null)} aria-label="×" className="float-right grid h-8 w-8 place-items-center rounded-full border border-line-strong"><X size={14} /></button>
          {panel === 'help' ? <>
            <h2 className="font-display text-lg font-bold">{lang==='vi'?'Điều khiển tham quan':'Tour controls'}</h2>
            <p className="my-3 text-sm">{c.touchHelp}</p>
            <dl className="text-sm">{[
              ['WASD / ↑↓←→',c.movement],['Shift',c.run],['E',lang==='vi'?'Tương tác':'Interact'],
              ['V',lang==='vi'?'Toàn cảnh / Đi bộ':'Aerial view / Walk'],['R',c.resetView],
              [lang === 'vi' ? 'Chạm / Nhấp' : 'Tap / Click', lang === 'vi' ? 'Đi tới và tương tác với vật trong vòng sáng' : 'Walk to a glowing object and interact'],
              ['1 / 2 / 3', lang === 'vi' ? 'Góc rộng / Chi tiết / Thẳng đứng' : 'Wide / Detail / Top down'],
              [lang === 'vi' ? 'Kéo' : 'Drag', lang === 'vi' ? 'Xoay góc nhìn, dừng bay vòng' : 'Orbit and stop auto flight'],
              [lang==='vi'?'Cuộn chuột':'Mouse wheel',lang==='vi'?'Thu phóng':'Zoom'],
            ].map(([key,label])=><div key={key} className="flex items-center justify-between gap-2 border-t border-line py-2">
              <dt>{label}</dt><dd><kbd className="rounded-md bg-paper-2 px-2 py-1 text-xs">{key}</kbd></dd>
            </div>)}</dl>
          </> : panel === 'ambience' ? <EnvironmentPanel environment={environment} lang={lang} motion={effective === 'on'} showFps={showFps} toggleFps={toggleFps} /> : <>
          {panel === 'info' ? <>
            <h2 className="text-lg font-bold">{landmark.name[lang]}</h2>
            <p className="mt-1 font-utility text-2xs font-bold text-lantern">{landmark.era[lang]}</p>
            <p className="mt-2 text-sm text-ink-muted">{landmark.blurb[lang]}</p>
            <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-ink-muted">{landmark.facts.map((fact, i) => <li key={i}>{fact[lang]}</li>)}</ul>
            <div className="mt-3 text-xs"><p className="font-bold">{lang === 'vi' ? 'Nguồn tham khảo' : 'References'}</p>{WALK_REFERENCES[landmark.id]?.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className="mt-1 block text-herb underline underline-offset-2">{source.title} ↗</a>)}</div>
            <p className="mt-3 font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{c.view360}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">{landmark.viewpoints.map((v) => <a key={v.label.vi} href={streetViewLink(v, bearing(v, landmark.location))} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-line-strong px-2.5 py-1 text-xs hover:border-chili"><Globe size={12} />{v.label[lang]}</a>)}</div>
          </> : null}
          <p className="mt-3 font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{c.food}</p>
          <ul className="mt-1.5 space-y-1.5">{food.map((p) => <li key={p.id}><Link to={`/place/${p.id}`} className="block rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:border-chili">{p.name[lang]}</Link></li>)}</ul>
          </>}
        </aside>
      )}

      <div hidden={aerial || Boolean(panel)}>
      {/* The spot's action. */}
      {(action || activity) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-52 flex flex-col items-center gap-2 md:bottom-24">
          {activity && <p role="status" className="rounded-full border border-line bg-surface/95 px-3 py-1.5 text-xs font-semibold shadow-soft">{ACTIONS[activity.kind].icon} {c.you} {ACTIONS[activity.kind].did[lang]}</p>}
          {action && <button type="button" onClick={() => doAction(near)} disabled={Boolean(activity)} aria-busy={Boolean(activity)} className="pointer-events-auto rise magnetic press shine inline-flex items-center gap-2 rounded-full bg-chili px-6 py-3.5 font-utility text-sm font-bold text-chili-ink shadow-lifted disabled:cursor-wait disabled:opacity-75">
            <span className="text-xl leading-none">{action.icon}</span>{activity ? c.performing : action[lang]}<kbd className="ml-1 hidden rounded border border-chili-ink/40 px-1.5 text-2xs md:inline">E</kbd>
          </button>}
        </div>
      )}

      {/* Chat. */}
      <div className={chatOpen?'walk-chat is-open':'walk-chat'}>
        {chatOpen ? (
          <div className="rounded-2xl border border-line bg-surface/92 shadow-lifted backdrop-blur">
            <div className="flex items-center justify-between border-b border-line px-3 py-2"><span className="flex items-center gap-1.5 font-utility text-xs font-bold"><ChatCircleDots size={14} />{c.chat}</span><button type="button" onClick={() => setChatOpen(false)} aria-label="×" className="text-ink-faint hover:text-chili"><X size={14} /></button></div>
            <ul className="max-h-36 space-y-1 overflow-y-auto px-3 py-2 text-sm" aria-live="polite">
              {lines.length === 0 && <li className="text-xs text-ink-faint">{c.ephemeral}</li>}
              {lines.map((l) => <li key={l.id} className={l.note ? 'text-xs italic text-ink-muted' : ''}>{l.note ? l.text : <><b className="font-semibold">{l.who}:</b> {l.text}</>}</li>)}
            </ul>
            <form onSubmit={send} className="flex gap-1.5 border-t border-line p-2">
              <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={CHAT_MAX} placeholder={c.say} aria-label={c.say} className="min-w-0 flex-1 rounded-full border border-line-strong bg-paper px-3 py-1.5 text-sm" />
              <button type="submit" aria-label={c.send} className="press grid h-8 w-8 place-items-center rounded-full bg-chili text-chili-ink"><PaperPlaneRight size={14} weight="fill" /></button>
            </form>
          </div>
        ) : (
          <button type="button" onClick={() => setChatOpen(true)} className="press inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-2 font-utility text-xs font-bold shadow-lifted backdrop-blur"><ChatCircleDots size={14} />{c.chat}</button>
        )}
      </div>

      {/* Reactions. */}
      <div hidden={chatOpen} className="walk-reactions absolute bottom-3 right-3 flex gap-1 rounded-full border border-line bg-surface/90 p-1 shadow-lifted backdrop-blur md:bottom-5 md:right-5">
        {REACTIONS.map((e) => <button key={e} type="button" onClick={() => room.react(e)} aria-label={e} className="press grid h-9 w-9 place-items-center rounded-full text-lg hover:bg-paper-2">{e}</button>)}
      </div>

      {/* A pad for touch screens. */}
      <div className="walk-touch-pad absolute bottom-20 left-3 md:hidden"><WalkJoystick input={input} labels={c} /></div>
      </div>
      <div hidden={Boolean(panel) || chatOpen} className={aerial?'walk-camera is-aerial':'walk-camera'}>
        <button type="button" onClick={toggleAerial} aria-keyshortcuts="V" className="walk-mode">
          {aerial ? <Footprints size={18}/> : <Mountains size={18}/>}
          {aerial ? (lang==='vi'?'Đi bộ':'Walk') : (lang==='vi'?'Toàn cảnh':'Aerial view')}
        </button>
        {aerial && <>
          <div className="walk-angles" role="group" aria-label={lang === 'vi' ? 'Góc máy' : 'Viewpoints'}>
            {[
              ['wide', lang === 'vi' ? 'Góc rộng' : 'Wide'],
              ['detail', aerialViews[landmark.id][lang]],
              ['top', lang === 'vi' ? 'Thẳng đứng' : 'Top down'],
            ].map(([mode, label], index) => (
              <button key={mode} type="button" aria-pressed={preset === mode} aria-keyshortcuts={String(index + 1)}
                onClick={() => chooseAngle(mode)}>{label}</button>
            ))}
          </div>
          {effective === 'on' && <button type="button" className="walk-flight" onClick={toggleCruise}
            aria-label={lang === 'vi' ? 'Bay vòng tự động' : 'Auto orbit'} aria-pressed={cruising}
            title={lang === 'vi' ? 'Bay vòng tự động' : 'Auto orbit'}>
            {cruising ? <Pause size={18} weight="fill"/> : <Play size={18} weight="fill"/>}
            <span>{lang === 'vi' ? (cruising ? 'Tạm dừng' : 'Bay vòng') : (cruising ? 'Pause' : 'Orbit')}</span>
          </button>}
          <button type="button" onClick={savePhoto} aria-label={lang === 'vi' ? 'Lưu ảnh toàn cảnh' : 'Save aerial photo'}
            title={lang === 'vi' ? 'Lưu ảnh toàn cảnh' : 'Save aerial photo'}><Camera size={21}/></button>
          <button type="button" className="grid h-11 w-11 place-items-center rounded-full hover:bg-paper-2" aria-label={lang==='vi'?'Thu nhỏ':'Zoom out'} onClick={()=>zoomAerial(1.2)}><Minus size={18}/></button>
          <button type="button" className="grid h-11 w-11 place-items-center rounded-full hover:bg-paper-2" aria-label={lang==='vi'?'Phóng to':'Zoom in'} onClick={()=>zoomAerial(1/1.2)}><Plus size={18}/></button>
        </>}
        <button type="button" onClick={resetView} aria-label={c.resetView} title={c.resetView} className="grid h-10 w-10 place-items-center rounded-full border border-line bg-surface/90 shadow-lifted"><ArrowsClockwise size={18} /></button>
        {!aerial && <button type="button" aria-label={c.run} aria-pressed={running}
          onPointerDown={(e) => {
            if(e.pointerType!=='touch')return
            e.preventDefault();runTouch.current=performance.now();toggleRunning()
          }}
          onClick={(e) => {
            const native=e.nativeEvent
            // A second touch need not generate a click. Ignore its optional
            // compatibility click, while keeping keyboard and mouse activation.
            if(e.detail!==0&&(native.pointerType==='touch'||native.sourceCapabilities?.firesTouchEvents||(!native.pointerType&&performance.now()-runTouch.current<700)))return
            toggleRunning()
          }}
          className={`walk-touch-run grid h-12 w-12 touch-none place-items-center rounded-2xl border border-line shadow-lifted md:hidden ${running ? 'bg-chili text-chili-ink' : 'bg-surface/90'}`}><Footprints size={20} weight="bold" /></button>}
      </div>
      {aerial && !panel && showFps && <OrbitMeter canvasRef={canvasRef} />}

    </>
  )
}
