import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUp, ArrowDown, ArrowLeft as Left, ArrowRight as Right, ChatCircleDots, CubeFocus, Globe, Info, PaperPlaneRight, Users, X } from '@phosphor-icons/react'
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
import { CHAT_MAX } from '../lib/walk.js'
import { explore3dPath } from '../lib/exploreUrl.js'
import { useToast } from '../components/ui/Toast.jsx'
import NotFound from './NotFound.jsx'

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
    back: 'Bản đồ', here: (n) => `${n} người ở đây`, info: 'Thông tin', chat: 'Trò chuyện', say: 'Nhắn với mọi người…', send: 'Gửi',
    help: 'WASD / phím mũi tên để đi · Shift để chạy · kéo để xoay · bấm xuống đất để đi tới · E để tương tác',
    refused: 'Không gửi được: tin nhắn trống, gửi quá nhanh, hoặc có đường link / số điện thoại / email.',
    you: 'Bạn', loading: 'Đang dựng khung cảnh…', stamped: (name) => `Đã đóng dấu ${name} vào hộ chiếu.`, photoSaved: 'Đã lưu ảnh lưu niệm.',
    food: 'Món ngon quanh đây', view360: 'Xem 360° thật', joined: 'Bạn đã đến. Đi quanh và thử các hoạt động ở vòng sáng nhé!', ephemeral: 'Tin nhắn không được lưu lại.',
  },
  en: {
    back: 'Map', here: (n) => `${n} here`, info: 'About', chat: 'Chat', say: 'Say something…', send: 'Send',
    help: 'WASD / arrow keys to walk · Shift to run · drag to look · click the ground to go there · E to interact',
    refused: "Not sent: empty, too fast, or it contains a link / phone number / email.",
    you: 'You', loading: 'Building the scene…', stamped: (name) => `${name} stamped in your passport.`, photoSaved: 'Souvenir photo saved.',
    food: 'Good food nearby', view360: 'Real 360° views', joined: "You've arrived. Walk around and try the glowing spots!", ephemeral: 'Messages are not kept.',
  },
}

const KEYMAP = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run' }

/** /explore/3d/:id — walk around one landmark with everyone else who is there. */
export default function ExplorePlace() {
  const { id } = useParams()
  const landmark = LANDMARKS.find((l) => l.id === id)
  return landmark ? <PlaceRoom key={landmark.id} landmark={landmark} scene={SCENES[landmark.id]} /> : <NotFound />
}

function PlaceRoom({ landmark, scene }) {
  const { lang } = useLanguage()
  const c = C[lang]
  const { effectiveTheme } = useTheme()
  const { effective } = useMotionPreference()
  const toast = useToast()
  const { user } = useAuth()
  const [seed] = useState(() => Math.random())
  const identity = useMemo(() => explorerIdentity(profileOf(user).name, seed), [user, seed])
  usePageMeta({ title: landmark.name[lang], description: landmark.blurb[lang] })

  const input = useRef({ keys: {}, yaw: 0, pitch: 0.42, distance: 8.5, target: null })
  const objectRefs = useRef(new Map())
  const tagRefs = useRef(new Map())
  const canvasRef = useRef(null)
  const [near, setNear] = useState(null)
  const [effects, setEffects] = useState([])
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
    if (!action || spot.kind === 'photo') return
    const effect = { id: `${Date.now()}-${Math.random()}`, spot: spotId, born: performance.now(), angle: (Math.random() - 0.5) * 1.2 }
    setEffects((list) => [...list.slice(-24), effect])
    setTimeout(() => setEffects((list) => list.filter((x) => x.id !== effect.id)), action.life)
    bubble(key, action.icon)
    feed.current?.(`${nameOf(key, peersRef.current, selfKeyRef.current)} ${action.did[lang]} ${action.icon}`)
  }, [scene, bubble, nameOf, lang])
  const onReact = useCallback((key, emoji) => bubble(key, emoji), [bubble])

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
    if (!spot) return
    if (spot.kind === 'photo') {
      const url = canvasRef.current?.toDataURL('image/png')
      if (url) { const a = document.createElement('a'); a.href = url; a.download = `foodtrip-${landmark.id}.png`; a.click(); toast.success(c.photoSaved) }
      return
    }
    if (spot.kind === 'food') setPanel('food')
    room.act(spot.id)
  }, [room, landmark.id, toast, c.photoSaved])
  const nearRef = useRef(null)
  useEffect(() => { nearRef.current = near }, [near])
  useEffect(() => {
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable
    const down = (e) => {
      if (typing(e)) return
      if (e.code === 'KeyE') { doAction(nearRef.current); return }
      const k = KEYMAP[e.code]
      if (k) { input.current.keys[k] = true; if (e.code.startsWith('Arrow')) e.preventDefault() }
    }
    const up = (e) => { const k = KEYMAP[e.code]; if (k) input.current.keys[k] = false }
    const clear = () => { input.current.keys = {} }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear) }
  }, [doAction])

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
  const hold = (key, on) => () => { input.current.keys[key] = on }

  return (
    <section className="relative h-[calc(100dvh-72px)] min-h-[560px] overflow-hidden bg-paper-2 select-none">
      <Suspense fallback={<div role="status" className="grid h-full place-items-center font-utility text-sm text-ink-muted"><span className="flex items-center gap-2"><CubeFocus size={18} className="float-soft" />{c.loading}</span></div>}>
        <div className="absolute inset-0 touch-none">
          <PlaceScene landmark={landmark} scene={scene} dark={effectiveTheme === 'dark'} motion={effective === 'on'} input={input} selfColor={identity.color}
            peers={room.peers} positions={room.positions} effects={effects} onMove={room.reportPosition} onNear={setNear} nearSpotId={near?.id}
            tagRefs={tagRefs} objectRefs={objectRefs} onCanvas={(el) => { canvasRef.current = el }} />
        </div>
      </Suspense>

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
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-line bg-surface/90 py-1.5 pl-1.5 pr-4 shadow-lifted backdrop-blur">
          <Link to={explore3dPath(landmark.id)} className="press inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 font-utility text-xs font-bold text-paper"><ArrowLeft size={14} />{c.back}</Link>
          <span className="min-w-0"><span className="block truncate font-display text-sm font-bold md:text-base">{landmark.name[lang]}</span><span className="block font-utility text-2xs text-ink-muted">{city?.name[lang]}</span></span>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-2 font-utility text-xs font-bold text-herb shadow-lifted backdrop-blur"><Users size={14} />{c.here(room.peers.length + 1)}</span>
          <button type="button" onClick={() => setPanel(panel === 'info' ? null : 'info')} aria-pressed={panel === 'info'} className="press inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-2 font-utility text-xs font-bold shadow-lifted backdrop-blur hover:text-chili"><Info size={14} />{c.info}</button>
        </div>
      </div>

      {/* About this place / food. */}
      {panel && (
        <aside className="rise absolute right-3 top-16 max-h-[60%] w-[min(360px,calc(100%-24px))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-lifted md:right-5 md:top-20">
          <button type="button" onClick={() => setPanel(null)} aria-label="×" className="float-right grid h-8 w-8 place-items-center rounded-full border border-line-strong"><X size={14} /></button>
          {panel === 'info' ? <>
            <h2 className="text-lg font-bold">{landmark.name[lang]}</h2>
            <p className="mt-1 font-utility text-2xs font-bold text-lantern">{landmark.era[lang]}</p>
            <p className="mt-2 text-sm text-ink-muted">{landmark.blurb[lang]}</p>
            <p className="mt-3 font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{c.view360}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">{landmark.viewpoints.map((v) => <a key={v.label.vi} href={streetViewLink(v, bearing(v, landmark.location))} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-line-strong px-2.5 py-1 text-xs hover:border-chili"><Globe size={12} />{v.label[lang]}</a>)}</div>
          </> : null}
          <p className="mt-3 font-utility text-2xs font-bold uppercase tracking-wide text-ink-faint">{c.food}</p>
          <ul className="mt-1.5 space-y-1.5">{food.map((p) => <li key={p.id}><Link to={`/place/${p.id}`} className="block rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:border-chili">{p.name[lang]}</Link></li>)}</ul>
        </aside>
      )}

      {/* The spot's action. */}
      {action && (
        <div className="absolute inset-x-0 bottom-28 flex justify-center md:bottom-24">
          <button type="button" onClick={() => doAction(near)} className="rise magnetic press shine inline-flex items-center gap-2 rounded-full bg-chili px-6 py-3.5 font-utility text-sm font-bold text-chili-ink shadow-lifted">
            <span className="text-xl leading-none">{action.icon}</span>{action[lang]}<kbd className="ml-1 hidden rounded border border-chili-ink/40 px-1.5 text-2xs md:inline">E</kbd>
          </button>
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
      <div className="absolute bottom-20 right-3 grid grid-cols-3 gap-1 md:hidden" aria-hidden="true">
        {[['', null], ['forward', ArrowUp], ['', null], ['left', Left], ['back', ArrowDown], ['right', Right]].map(([k, Icon], i) => k
          ? <button key={i} type="button" onPointerDown={hold(k, true)} onPointerUp={hold(k, false)} onPointerLeave={hold(k, false)} onPointerCancel={hold(k, false)} className="grid h-12 w-12 place-items-center rounded-2xl border border-line bg-surface/90 shadow-lifted active:bg-chili active:text-chili-ink"><Icon size={20} weight="bold" /></button>
          : <span key={i} />)}
      </div>

      <p className="pointer-events-none absolute inset-x-0 top-[72px] hidden text-center font-utility text-2xs text-ink-muted md:block">{c.help}</p>
    </section>
  )
}
