import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowSquareOut, CalendarPlus, Compass, CubeFocus, Eye, Footprints, ForkKnife, Globe, Lamp, MapPin, Seal, SealCheck, Sparkle, Users, X } from '@phosphor-icons/react'
import { LANDMARKS } from '../data/landmarks.js'
import { CATEGORY_LABEL, getCity, getPlace } from '../data/destinations.js'
import { bearing, streetViewLink } from '../lib/geo3d.js'
import { hasStreetView, streetViewEmbedUrl } from '../lib/streetView.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { useTheme } from '../hooks/useTheme.js'
import { useMotionPreference } from '../motion/MotionPreference.jsx'
import { usePageMeta } from '../hooks/usePageMeta.js'
import ExploreHeading from '../components/explore/ExploreHeading.jsx'
import { walkPath } from '../lib/exploreUrl.js'
import './Explore.css'
import { useToast } from '../components/ui/Toast.jsx'
import { useExplorePresence } from '../hooks/useExplorePresence.js'
import { REACTIONS, addStamp, explorerIdentity, readStamps } from '../lib/explorePassport.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { profileOf } from '../lib/profile.js'
import SceneBoundary from '../components/explore3d/SceneBoundary.jsx'
import { webglAvailable } from '../lib/webgl.js'

const Explore3DScene = lazy(() => import('../components/explore3d/Explore3DScene.jsx'))

const C = {
  vi: {
    eyebrow: 'Khám phá 3D', title: 'Việt Nam trong tầm tay', sub: 'Xoay bản đồ, bấm một công trình để bay tới, rồi vào tham quan bên trong cùng mọi người và tìm món ngon quanh đó.',
    hint: 'Kéo để xoay · cuộn hoặc chụm hai ngón để phóng to · bấm một công trình', overview: 'Toàn cảnh', loading: 'Đang dựng bản đồ 3D…',
    choose: 'Chọn công trình', retry: 'Thử tải lại 3D', fallback: 'Bạn vẫn có thể chọn công trình để xem thông tin, ảnh 360° và món ăn quanh đó.',
    noWebgl: 'Thiết bị này chưa hiển thị được 3D (WebGL). Bạn vẫn xem được thông tin từng công trình bên dưới.',
    view360: 'Đứng tại đây 360°', view360Note: 'Ảnh 360° thật từ Google Street View, mở trong Google Maps.', open360: 'Mở 360°',
    food: 'Ăn gì quanh đây', plan: (city) => `Lên lịch đi ${city}`, city: (city) => `Xem ${city}`, place: 'Trang địa điểm', close: 'Đóng',
    facts: 'Điểm thú vị', stylised: 'Bản đồ minh hoạ, đơn giản hoá; vào tham quan để thấy công trình gần đúng tỉ lệ thật.', list: 'Các công trình',
    online: (n) => (n > 1 ? `${n} người đang cùng khám phá` : 'Bạn đang khám phá'), viewers: (n) => `${n} người đang xem nơi này`,
    passport: 'Hộ chiếu', lantern: 'Thả đèn lồng', lanternHint: 'Mọi người đang mở trang đều thấy đèn bay lên.',
    stamped: (name, n, total) => `Đã đóng dấu ${name} vào hộ chiếu (${n}/${total}).`, complete: `Bạn đã ghé đủ ${LANDMARKS.length} điểm đến — nhận huy hiệu Nhà thám hiểm FoodTrip!`,
    enter: 'Vào tham quan', enterHint: 'Đi lại, trò chuyện và làm các hoạt động cùng mọi người',
    badge: 'Nhà thám hiểm FoodTrip', react: 'Bày tỏ cảm xúc', withYou: 'Đang xem cùng bạn', you: 'Bạn',
    metaDesc: 'Khám phá 3D các điểm đến nổi bật của Việt Nam: Chùa Một Cột, Ngọ Môn Huế, Cầu Rồng, Chùa Cầu Hội An, Tháp Bà Ponagar, Chợ Bến Thành, Tràng An, ruộng bậc thang Sa Pa.',
  },
  en: {
    eyebrow: '3D explorer', title: 'Việt Nam at your fingertips', sub: 'Turn the map, tap a landmark to fly there, then walk inside with everyone there and find good food nearby.',
    hint: 'Drag to turn · scroll or pinch to zoom · tap a landmark', overview: 'Overview', loading: 'Building the 3D map…',
    choose: 'Choose a landmark', retry: 'Retry 3D', fallback: 'You can still choose a landmark for its story, 360° views and food nearby.',
    noWebgl: "This device can't show 3D (WebGL). You can still read about each landmark below.",
    view360: 'Stand here in 360°', view360Note: 'Real 360° photos from Google Street View, opened in Google Maps.', open360: 'Open 360°',
    food: 'What to eat nearby', plan: (city) => `Plan a trip to ${city}`, city: (city) => `See ${city}`, place: 'Place page', close: 'Close',
    facts: 'Good to know', stylised: 'Stylised, simplified map; walk inside to see each landmark near life size.', list: 'Landmarks',
    online: (n) => (n > 1 ? `${n} people exploring now` : "You're exploring"), viewers: (n) => `${n} people looking at this`,
    passport: 'Passport', lantern: 'Release a lantern', lanternHint: 'Everyone on the page sees it rise.',
    stamped: (name, n, total) => `${name} stamped in your passport (${n}/${total}).`, complete: `All ${LANDMARKS.length} places visited — you earned the FoodTrip Explorer badge!`,
    enter: 'Walk around inside', enterHint: 'Walk, chat and join in with everyone there',
    badge: 'FoodTrip Explorer', react: 'React', withYou: 'Here with you', you: 'You',
    metaDesc: "Explore Việt Nam's landmarks in 3D: One Pillar Pagoda, Huế's Meridian Gate, Dragon Bridge, Hội An's Covered Bridge, Po Nagar towers, Bến Thành Market, Tràng An, Sa Pa's rice terraces.",
  },
}

/** One landmark: its story, real 360° viewpoints, and FoodTrip's places to eat nearby. */
function LandmarkPanel({ landmark, lang, onClose, viewers = 0, onLantern, onReact, companions = [] }) {
  const c = C[lang]
  const navigate = useNavigate()
  const city = getCity(landmark.city)
  const cityName = city?.name[lang] ?? ''
  const [view, setView] = useState(0)
  const viewpoint = landmark.viewpoints[view] ?? landmark.viewpoints[0]
  const heading = bearing(viewpoint, landmark.location)
  const embed = hasStreetView ? streetViewEmbedUrl(viewpoint, { heading, pitch: 8, fov: 80 }) : null
  const food = landmark.food.map(getPlace).filter(Boolean)
  return (
    <aside className="rise flex max-h-full flex-col overflow-hidden rounded-[24px] border border-line bg-surface shadow-lifted" aria-labelledby="landmark-title">
      <div className="flex items-start justify-between gap-3 border-b border-line p-5">
        <div className="min-w-0">
          <span className="eyebrow eyebrow-tick">{cityName}</span>
          <h2 id="landmark-title" className="mt-2 text-2xl font-bold leading-tight">{landmark.name[lang]}</h2>
          <span className="mt-2 inline-block rounded-full bg-lantern/15 px-2.5 py-0.5 font-utility text-2xs font-bold text-lantern">{landmark.era[lang]}</span>
          {viewers > 1 && <span className="ml-2 mt-2 inline-flex items-center gap-1 rounded-full bg-herb/15 px-2.5 py-0.5 font-utility text-2xs font-bold text-herb"><Eye size={12} weight="bold" />{c.viewers(viewers)}</span>}
        </div>
        <button type="button" onClick={onClose} aria-label={c.close} className="press grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line-strong hover:border-chili hover:text-chili"><X size={16} /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <Link to={walkPath(landmark.id)} className="magnetic press shine flex items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3.5 text-paper shadow-lifted">
          <span><span className="block font-display text-lg font-bold">{c.enter}</span><span className="block text-xs opacity-80">{c.enterHint}</span></span>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-chili text-chili-ink"><Footprints size={20} weight="fill" /></span>
        </Link>
        <Link to={walkPath(landmark.id)} state={{ aerial: true }} className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-herb/30 bg-herb/5 px-3 font-display text-sm font-bold text-herb hover:bg-herb/10">
          <Eye size={19} />{lang === 'vi' ? 'Ngắm toàn cảnh từ trên cao' : 'Explore from above'}
        </Link>
        <p className="text-md leading-relaxed text-ink-muted">{landmark.blurb[lang]}</p>
        {companions.length > 0 && (
          <div className="rounded-2xl border border-herb/30 bg-herb/5 px-4 py-3">
            <p className="font-utility text-2xs font-bold uppercase tracking-wide text-herb">{c.withYou}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">{companions.map((p) => <span key={p.key} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 text-xs"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />{p.name ?? p.fallback?.[lang]}</span>)}</div>
          </div>
        )}
        <div>
          <p className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{c.react}</p>
          <div className="mt-2 flex gap-2">{REACTIONS.map((e) => <button key={e} type="button" onClick={() => onReact(e)} aria-label={`${c.react} ${e}`} className="press grid h-10 w-10 place-items-center rounded-full border border-line-strong text-xl transition-transform hover:-translate-y-0.5 hover:border-chili">{e}</button>)}</div>
        </div>
        <button type="button" onClick={onLantern} className="press shine flex w-full items-center gap-3 rounded-2xl border border-lantern/40 bg-lantern/10 px-4 py-3 text-left hover:border-lantern">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lantern text-white shadow-soft"><Lamp size={20} weight="fill" /></span>
          <span><span className="block font-semibold">{c.lantern}</span><span className="block text-xs text-ink-muted">{c.lanternHint}</span></span>
        </button>
        <div>
          <h3 className="font-utility text-xs font-bold uppercase tracking-wide text-ink-faint">{c.facts}</h3>
          <ul className="mt-2 space-y-1.5">{landmark.facts.map((f) => <li key={f.vi} className="flex items-start gap-2 text-sm"><Sparkle size={14} weight="fill" className="mt-1 shrink-0 text-lantern" />{f[lang]}</li>)}</ul>
        </div>

        <div>
          <h3 className="flex items-center gap-1.5 font-utility text-xs font-bold uppercase tracking-wide text-ink-faint"><Globe size={14} />{c.view360}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {landmark.viewpoints.map((v, i) => (
              hasStreetView
                ? <button key={v.label.vi} type="button" aria-pressed={view === i} onClick={() => setView(i)} className={`press rounded-full border px-3 py-1.5 font-utility text-xs font-semibold ${view === i ? 'border-chili bg-chili text-chili-ink' : 'border-line-strong text-ink-muted hover:border-chili hover:text-chili'}`}>{v.label[lang]}</button>
                : <a key={v.label.vi} href={streetViewLink(v, bearing(v, landmark.location))} target="_blank" rel="noopener noreferrer" className="press inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 font-utility text-xs font-semibold text-ink-muted hover:border-chili hover:text-chili"><Globe size={13} />{v.label[lang]}<ArrowSquareOut size={12} /></a>
            ))}
          </div>
          {embed
            ? <iframe key={embed} title={`${landmark.name[lang]} — 360°`} src={embed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen className="mt-3 aspect-[16/10] w-full rounded-2xl border border-line" />
            : <p className="mt-2 text-xs text-ink-faint">{c.view360Note}</p>}
        </div>

        {food.length > 0 && (
          <div>
            <h3 className="flex items-center gap-1.5 font-utility text-xs font-bold uppercase tracking-wide text-ink-faint"><ForkKnife size={14} />{c.food}</h3>
            <ul className="mt-2 space-y-2">
              {food.map((p) => (
                <li key={p.id}>
                  <Link to={`/place/${p.id}`} className="lift group flex items-center gap-3 rounded-xl border border-line p-2 pr-3 hover:border-chili/50">
                    <span className="zoom-media h-12 w-14 shrink-0 rounded-lg bg-paper-2">{p.image && <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover" />}</span>
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{p.name[lang]}</span><span className="text-2xs text-ink-muted">{CATEGORY_LABEL[p.category]?.[lang]}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="explore-3d-panel-actions flex shrink-0 flex-wrap gap-2 border-t border-line p-4">
        <button type="button" onClick={() => navigate('/plan', { state: { assistantRequest: { text: lang === 'vi' ? `đi ${city?.name.vi}` : `trip to ${city?.name.en}`, at: Date.now() } } })}
          className="magnetic press shine inline-flex items-center gap-2 rounded-full bg-chili px-4 py-2.5 font-utility text-sm font-semibold text-chili-ink"><CalendarPlus size={16} />{c.plan(cityName)}</button>
        <Link to={`/thanh-pho/${landmark.city}`} className="press inline-flex items-center gap-2 rounded-full border border-line-strong px-4 py-2.5 font-utility text-sm font-semibold hover:border-chili hover:text-chili"><Compass size={16} />{c.city(cityName)}</Link>
        {landmark.place && <Link to={`/place/${landmark.place}`} className="press inline-flex items-center gap-2 rounded-full border border-line-strong px-4 py-2.5 font-utility text-sm font-semibold hover:border-chili hover:text-chili"><MapPin size={16} />{c.place}</Link>}
      </div>
    </aside>
  )
}

/** /explore?view=3d — Việt Nam's landmarks on a 3D map, each with real 360° views and food nearby. */
export default function Explore3D() {
  const { lang } = useLanguage()
  const c = C[lang]
  const { effectiveTheme } = useTheme()
  const { effective } = useMotionPreference()
  const [params, setParams] = useSearchParams()
  const selectedId = LANDMARKS.some((l) => l.id === params.get('o')) ? params.get('o') : null
  const selected = LANDMARKS.find((l) => l.id === selectedId) ?? null
  const webgl = useMemo(webglAvailable, [])
  const [sceneFailed, setSceneFailed] = useState(false)
  const [sceneVersion, setSceneVersion] = useState(0)
  const failScene = useCallback(() => setSceneFailed(true), [])
  const landmarkNav = useRef(null)
  const effectTimers = useRef(new Set())
  useEffect(() => {
    const timers = effectTimers.current
    return () => { timers.forEach(clearTimeout); timers.clear() }
  }, [])
  const expireEffect = useCallback((callback, delay) => {
    const timer = setTimeout(() => { effectTimers.current.delete(timer); callback() }, delay)
    effectTimers.current.add(timer)
  }, [])
  const toast = useToast()
  usePageMeta({ title: c.eyebrow, description: c.metaDesc })

  // Lanterns rise for nine seconds, then go; at most thirty at once.
  const [lanterns, setLanterns] = useState([])
  const addLantern = useCallback((landmark) => {
    const lantern = { id: `${Date.now()}-${Math.random()}`, landmark, born: performance.now(), dx: (Math.random() - 0.5) * 0.7, dz: (Math.random() - 0.5) * 0.5 }
    setLanterns((list) => [...list.slice(-29), lantern])
    expireEffect(() => setLanterns((list) => list.filter((l) => l.id !== lantern.id)), 9000)
  }, [expireEffect])
  const { user } = useAuth()
  const [seed] = useState(() => Math.random())
  const identity = useMemo(() => explorerIdentity(profileOf(user).name, seed), [user, seed])
  // Reactions float up for three seconds, at most forty at once.
  const [reactions, setReactions] = useState([])
  const addReaction = useCallback((landmark, emoji) => {
    const r = { id: `${Date.now()}-${Math.random()}`, landmark, emoji, born: performance.now(), dx: (Math.random() - 0.5) * 0.8, dz: (Math.random() - 0.5) * 0.4 }
    setReactions((list) => [...list.slice(-39), r])
    expireEffect(() => setReactions((list) => list.filter((x) => x.id !== r.id)), 3400)
  }, [expireEffect])
  const { people, explorers, selfKey, sendLantern, sendReaction } = useExplorePresence(selectedId, identity, { onLantern: addLantern, onReaction: addReaction })
  const release = (landmark) => { addLantern(landmark); sendLantern(landmark) }
  const react = (landmark, emoji) => { addReaction(landmark, emoji); sendReaction(landmark, emoji) }
  const companions = selectedId ? explorers.filter((e) => e.landmark === selectedId && e.key !== selfKey) : []

  // Count only known, unique stamps from this browser's passport.
  const [stamps, setStamps] = useState(() => {
    const saved = readStamps()
    return LANDMARKS.filter((l) => saved.includes(l.id)).map((l) => l.id)
  })
  useEffect(() => {
    if (!selectedId) return
    const result = addStamp(selectedId, LANDMARKS.map((l) => l.id))
    if (!result.isNew) return
    const validStamps = LANDMARKS.filter((l) => result.stamps.includes(l.id)).map((l) => l.id)
    setStamps(validStamps)
    const name = LANDMARKS.find((l) => l.id === selectedId).name[lang]
    if (result.complete) toast.success(c.complete, { duration: 8000 })
    else toast.success(c.stamped(name, validStamps.length, LANDMARKS.length))
  }, [selectedId]) // eslint-disable-line react-hooks/exhaustive-deps
  const complete = LANDMARKS.every((l) => stamps.includes(l.id))

  const select = useCallback((id) => setParams((p) => { const next = new URLSearchParams(p); if (id) next.set('o', id); else next.delete('o'); return next }, { replace: true }), [setParams])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') select(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [select])
  useEffect(() => {
    const nav = landmarkNav.current
    const active = nav?.querySelector('[aria-pressed="true"]')
    if (active) nav.scrollTo({ left: active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2, behavior: effective === 'on' ? 'smooth' : 'instant' })
  }, [selectedId, effective])

  const fallback = (
    <div role="status" className={`explore-3d-fallback ${selected ? 'is-selected' : ''}`}>
      <CubeFocus size={36} className="text-chili" />
      <p className="font-semibold">{c.noWebgl}</p>
      <p className="text-sm text-ink-muted">{c.fallback}</p>
      {webgl && <button type="button" className="rounded-full border border-line-strong px-4 py-2 text-sm font-semibold hover:border-chili" onClick={() => { setSceneVersion((n) => n + 1); setSceneFailed(false) }}>{c.retry}</button>}
    </div>
  )

  return (
    <div className="explore-page">
      <ExploreHeading title={c.title} sub={c.sub}>
        <select aria-label={c.choose} value={selectedId ?? ''} onChange={(e) => select(e.target.value || null)} className="max-w-full rounded-full border border-line-strong bg-surface px-3 py-2 text-sm">
          <option value="">{c.overview}</option>
          {LANDMARKS.map((l) => <option key={l.id} value={l.id}>{l.name[lang]} · {getCity(l.city)?.name[lang]}</option>)}
        </select>
      </ExploreHeading>
      <div className="explore-shell">
      <section className="explore-3d-stage">
        {webgl && !sceneFailed ? (
          <SceneBoundary key={sceneVersion} fallback={fallback} onError={failScene}>
          <Suspense fallback={<div role="status" className="grid h-full place-items-center font-utility text-sm text-ink-muted"><span className="flex items-center gap-2"><CubeFocus size={18} className="float-soft" />{c.loading}</span></div>}>
            <div className="absolute inset-0"><Explore3DScene selectedId={selectedId} onSelect={select} onError={failScene} dark={effectiveTheme === 'dark'} motion={effective === 'on'} lang={lang} lanterns={lanterns} explorers={explorers} selfKey={selfKey} reactions={reactions} /></div>
          </Suspense>
          </SceneBoundary>
        ) : fallback}

        {/* How to move, who else is here; gives way to the landmark's panel. */}
        <div className={`pointer-events-none absolute left-3 right-16 top-3 max-w-[340px] md:left-5 md:top-5 ${selected || !webgl || sceneFailed ? 'hidden' : ''}`}>
          <div className="pointer-events-auto rounded-2xl border border-line bg-surface/90 px-4 py-3 shadow-soft backdrop-blur">
            <p className="font-utility text-2xs font-semibold text-ink-muted">{c.hint}</p>
            {explorers.length > 0 && (
              <div className="mt-2.5 flex -space-x-2" aria-hidden="true">
                {explorers.slice(0, 8).map((e) => (
                  <span key={e.key} title={e.key === selfKey ? c.you : e.name ?? e.fallback?.[lang]} className="grid h-7 w-7 place-items-center rounded-full border-2 border-surface font-utility text-[10px] font-bold text-white shadow-soft" style={{ background: e.color }}>
                    {(e.key === selfKey ? c.you : e.name ?? e.fallback?.[lang] ?? '?').slice(0, 1).toUpperCase()}
                  </span>
                ))}
              </div>
            )}
            {people.total > 0 && <p className="mt-2 flex items-center gap-2 font-utility text-xs font-semibold text-herb"><span className="relative grid h-2.5 w-2.5 place-items-center"><span className="absolute inset-0 animate-ping rounded-full bg-herb/60" /><span className="relative h-2 w-2 rounded-full bg-herb" /></span><Users size={14} />{c.online(people.total)}</p>}
            <p className="mt-2 text-2xs text-ink-faint">{c.stylised}</p>
          </div>
        </div>

        {/* The passport: one stamp per landmark opened. */}
        <div className={`pointer-events-auto absolute left-3 md:left-5 ${selected ? 'top-3 md:top-5' : 'bottom-[68px] md:bottom-[76px]'}`}>
          <div className="flex items-center gap-2 rounded-full border border-line bg-surface/90 py-1.5 pl-3 pr-2 shadow-lifted backdrop-blur" role="group" aria-label={`${c.passport} ${stamps.length}/${LANDMARKS.length}`}>
            {complete ? <SealCheck size={18} weight="fill" className="text-herb" /> : <Seal size={18} className="text-ink-muted" />}
            <span className="font-utility text-xs font-bold">{complete ? c.badge : `${c.passport} ${stamps.length}/${LANDMARKS.length}`}</span>
            <span className="hidden gap-1 sm:flex">
              {LANDMARKS.map((l) => (
                <button key={l.id} type="button" onClick={() => select(l.id)} title={l.name[lang]} aria-label={l.name[lang]}
                  className={`grid h-6 w-6 place-items-center rounded-full border text-[9px] font-bold transition-transform hover:scale-110 ${stamps.includes(l.id) ? 'border-chili bg-chili text-chili-ink' : 'border-dashed border-line-strong text-ink-faint'}`}>
                  {stamps.includes(l.id) ? '✓' : l.name.vi.slice(0, 1)}
                </button>
              ))}
            </span>
          </div>
        </div>

        {selected && (
          <div className="absolute inset-x-3 bottom-[68px] flex max-h-[62%] flex-col md:inset-x-auto md:bottom-[76px] md:right-5 md:top-5 md:max-h-none md:w-[380px]">
            <LandmarkPanel key={selected.id} landmark={selected} lang={lang} onClose={() => select(null)} viewers={people.byLandmark[selected.id] ?? 0} onLantern={() => release(selected.id)} onReact={(emoji) => react(selected.id, emoji)} companions={companions} />
          </div>
        )}

        <nav aria-label={c.list} className="absolute inset-x-0 bottom-0 p-3 md:p-4">
          <div ref={landmarkNav} className="no-scrollbar relative mx-auto flex max-w-full gap-2 overflow-x-auto rounded-full border border-line bg-surface/90 p-1.5 shadow-lifted backdrop-blur md:w-max">
            <button type="button" onClick={() => select(null)} aria-pressed={!selectedId} className={`press shrink-0 rounded-full px-4 py-2 font-utility text-xs font-bold ${!selectedId ? 'bg-ink text-paper' : 'text-ink-muted hover:text-chili'}`}>{c.overview}</button>
            {LANDMARKS.map((l) => (
              <button key={l.id} type="button" onClick={() => select(l.id)} aria-pressed={selectedId === l.id} className={`press shrink-0 whitespace-nowrap rounded-full px-4 py-2 font-utility text-xs font-semibold ${selectedId === l.id ? 'bg-chili text-chili-ink' : 'text-ink-muted hover:text-chili'}`}>{l.name[lang]}</button>
            ))}
          </div>
        </nav>
      </section>
      </div>
    </div>
  )
}
