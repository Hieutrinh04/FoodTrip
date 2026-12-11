import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowsClockwise, ChatCircleDots, CloudSun, CubeFocus, Footprints, Globe, Info, PaperPlaneRight, Users, X } from '@phosphor-icons/react'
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
    help: 'WASD / phím mũi tên để đi · Shift để chạy · kéo để xoay · cuộn để thu phóng · R đặt lại góc nhìn · E tương tác',
    refused: 'Không gửi được: tin nhắn trống, gửi quá nhanh, hoặc có đường link / số điện thoại / email.',
    you: 'Bạn', loading: 'Đang dựng khung cảnh…', stamped: (name) => `Đã đóng dấu ${name} vào hộ chiếu.`, photoSaved: 'Đã lưu ảnh lưu niệm.',
    performing: 'Đang thực hiện…', photoFailed: 'Chưa lưu được ảnh. Hãy thử lại khi khung cảnh đã tải xong.',
    movement: 'Di chuyển', forward: 'Đi tới', backStep: 'Lùi lại', left: 'Sang trái', right: 'Sang phải', run: 'Chạy', resetView: 'Đặt lại góc nhìn', touchHelp: 'Kéo cần để đi · kéo cảnh để nhìn · chụm hai ngón để thu phóng',
    food: 'Món ngon quanh đây', view360: 'Xem 360° thật', joined: 'Bạn đã đến. Đi quanh và thử các hoạt động ở vòng sáng nhé!', ephemeral: 'Tin nhắn không được lưu lại.',
  },
  en: {
    back: 'Map', here: (n) => `${n} here`, info: 'About', ambience: 'Atmosphere', chat: 'Chat', say: 'Say something…', send: 'Send',
    help: 'WASD / arrows to walk · Shift to run · drag to look · scroll to zoom · R resets view · E to interact',
    refused: "Not sent: empty, too fast, or it contains a link / phone number / email.",
    you: 'You', loading: 'Building the scene…', stamped: (name) => `${name} stamped in your passport.`, photoSaved: 'Souvenir photo saved.',
    performing: 'In progress…', photoFailed: 'Could not save the photo. Try again once the scene has loaded.',
    movement: 'Movement', forward: 'Move forward', backStep: 'Move back', left: 'Move left', right: 'Move right', run: 'Run', resetView: 'Reset camera', touchHelp: 'Drag the stick to walk · drag the scene to look · pinch to zoom',
    food: 'Good food nearby', view360: 'Real 360° views', joined: "You've arrived. Walk around and try the glowing spots!", ephemeral: 'Messages are not kept.',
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

function PlaceRoom({ landmark, scene, publishScene, onSceneLost }) {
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
  const [panel, setPanel] = useState(null) // 'info' | 'food' | null
  const [chatOpen, setChatOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 768)
  const [draft, setDraft] = useState('')

  const nameOf = useCallback((key, peers, selfKey) => {
    if (key === selfKey) return c.you
    const p = peers.find((x) => x.key === key)
    return p?.name ?? p?.fallback?.[lang] ?? (lang === 'vi' ? 'Lữ khách' : 'Traveller')
  }, [c.you, lang])

  const bubble = useCallback((key, text) => setBubbles((b) => ({ ...b, [key]: { text, at: Date.now() } })), [])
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
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [])

  // A stamp for coming here.
  useEffect(() => {
    const r = addStamp(landmark.id, LANDMARKS.map((l) => l.id))
    toast.info(r.isNew ? c.stamped(landmark.name[lang]) : c.joined)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Keys: walking, and E for the spot in reach. Typing in the chat box never moves anyone.
  const doAction = useCallback((spot) => {
    if (!spot || !input.current.position || nearestSpot(input.current.position, scene)?.id !== spot.id) return
    resetWalkInput(input.current, 'interaction')
    if (!room.act(spot.id)) return
    if (spot.kind === 'photo') {
      try {
        const url = captureRef.current?.()
        if (!url) throw new Error('canvas-not-ready')
        const a = document.createElement('a'); a.href = url; a.download = `foodtrip-${landmark.id}.png`; a.click(); toast.success(c.photoSaved)
      } catch { toast.error(c.photoFailed) }
      return
    }
    if (spot.kind === 'food') setPanel('food')
  }, [room, scene, landmark.id, toast, c.photoSaved, c.photoFailed])
  const nearRef = useRef(null)
  useEffect(() => { nearRef.current = near }, [near])
  const actRef = useRef(doAction)
  useEffect(() => { actRef.current = doAction }, [doAction])
  const resetView = useCallback(() => { input.current.yaw = 0; input.current.pitch = 0.42; input.current.distance = 8.5; input.current.lookUntil = performance.now() + 2500 }, [])
  useEffect(() => {
    const pressed = new Set()
    const controls = input.current
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable
    const down = (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyE') { if (!e.repeat) actRef.current(nearRef.current); return }
      if (e.code === 'KeyR') { if (!e.repeat) resetView(); return }
      if (e.code === 'Escape') { resetWalkInput(input.current, 'user'); return }
      const k = KEYMAP[e.code]
      if (k) { pressed.add(e.code); input.current.keys[k] = true; e.preventDefault() }
    }
    const up = (e) => { const k = KEYMAP[e.code]; pressed.delete(e.code); if (k) input.current.keys[k] = [...pressed].some((code) => KEYMAP[code] === k) }
    const clear = () => { pressed.clear(); resetWalkInput(input.current); input.current.runToggle = false; setRunning(false) }
    const focus = (e) => { if (typing(e)) clear() }
    const visibility = () => { if (document.hidden) clear() }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear)
    document.addEventListener('focusin', focus); document.addEventListener('visibilitychange', visibility)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); document.removeEventListener('focusin', focus); document.removeEventListener('visibilitychange', visibility); resetWalkInput(controls) }
  }, [resetView])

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
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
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

      {/* Top bar. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3 md:p-5">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-line bg-surface/90 py-0.5 pl-1.5 pr-4 shadow-lifted backdrop-blur">
          <Link to={explore3dPath(landmark.id)} className="press inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 font-utility text-xs font-bold text-paper"><ArrowLeft size={14} />{c.back}</Link>
          <div className="relative min-w-0">
            <select aria-label={lang === 'vi' ? 'Địa điểm tham quan' : 'Tour destination'} value={landmark.id} onChange={(event) => navigate(walkPath(event.target.value))} className="block h-11 max-w-[172px] truncate bg-transparent pb-3 font-display text-sm font-bold md:max-w-[240px] md:text-base">
              {LANDMARKS.map((place) => <option key={place.id} value={place.id}>{place.name[lang]}</option>)}
            </select>
            <span className="pointer-events-none absolute bottom-1 left-0 font-utility text-2xs text-ink-muted">{city?.name[lang]}</span>
          </div>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-2 font-utility text-xs font-bold text-herb shadow-lifted backdrop-blur"><Users size={14} />{c.here(room.peers.length + 1)}</span>
          <button type="button" onClick={() => setPanel(panel === 'info' ? null : 'info')} aria-pressed={panel === 'info'} className="press inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-2 font-utility text-xs font-bold shadow-lifted backdrop-blur hover:text-chili"><Info size={14} />{c.info}</button>
          <button type="button" onClick={() => setPanel(panel === 'ambience' ? null : 'ambience')} aria-expanded={panel === 'ambience'} aria-controls={panel === 'ambience' ? 'walk-environment' : undefined} className="press inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-2 font-utility text-xs font-bold shadow-lifted backdrop-blur hover:text-chili"><CloudSun size={14} />{c.ambience}</button>
        </div>
      </div>

      {/* About this place / food. */}
      <WalkMiniMap landmark={landmark} scene={scene} placeId={landmark.id} input={input} actions={ACTIONS} lang={lang} nearId={near?.id} visited={visited} obscured={Boolean(panel)} />
      {panel && (
        <aside id={panel === 'ambience' ? 'walk-environment' : undefined} className="rise absolute right-3 top-28 max-h-[60%] w-[min(360px,calc(100%-24px))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-lifted md:right-5 md:top-20">
          <button type="button" onClick={() => setPanel(null)} aria-label="×" className="float-right grid h-8 w-8 place-items-center rounded-full border border-line-strong"><X size={14} /></button>
          {panel === 'ambience' ? <EnvironmentPanel environment={environment} lang={lang} motion={effective === 'on'} /> : <>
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
      <div className="absolute bottom-3 left-3 w-[min(340px,calc(100%-24px))] md:bottom-5 md:left-5">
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
      <div className="absolute bottom-3 right-3 flex gap-1 rounded-full border border-line bg-surface/90 p-1 shadow-lifted backdrop-blur md:bottom-5 md:right-5">
        {REACTIONS.map((e) => <button key={e} type="button" onClick={() => room.react(e)} aria-label={e} className="press grid h-9 w-9 place-items-center rounded-full text-lg hover:bg-paper-2">{e}</button>)}
      </div>

      {/* A pad for touch screens. */}
      <div className="walk-touch-pad absolute bottom-20 left-3 md:hidden"><WalkJoystick input={input} labels={c} /></div>
      <div className="absolute bottom-20 right-3 flex flex-col items-end gap-2 md:right-5">
        <button type="button" onClick={resetView} aria-label={c.resetView} title={c.resetView} className="grid h-10 w-10 place-items-center rounded-full border border-line bg-surface/90 shadow-lifted"><ArrowsClockwise size={18} /></button>
        <button type="button" aria-label={c.run} aria-pressed={running}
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
          className={`walk-touch-run grid h-12 w-12 touch-none place-items-center rounded-2xl border border-line shadow-lifted md:hidden ${running ? 'bg-chili text-chili-ink' : 'bg-surface/90'}`}><Footprints size={20} weight="bold" /></button>
      </div>
      {!action && !activity && <p className="walk-touch-hint pointer-events-none absolute bottom-52 left-3 right-3 text-center text-2xs text-ink-muted md:hidden">{c.touchHelp}</p>}

      <p className="walk-desktop-hint pointer-events-none absolute inset-x-0 top-[72px] hidden text-center font-utility text-2xs text-ink-muted md:block">{c.help}</p>
    </>
  )
}
