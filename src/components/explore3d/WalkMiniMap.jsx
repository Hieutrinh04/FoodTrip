import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowUp, BookOpen, MapTrifold, X } from '@phosphor-icons/react'
import { decorBlocker } from '../../lib/walk.js'
import { guideAngle, mapPoint } from '../../lib/walkNavigation.js'
import { guideLocation, guideTitle } from '../../data/walkGuide.js'
import { useWalkGuide } from '../../hooks/useWalkGuide.js'
import { tourStops } from '../../lib/walkTour.js'
import WalkTourControls, { TourComplete } from './WalkTourControls.jsx'
import WalkStoryPanel, { NarrationButtons } from './WalkStoryPanel.jsx'
import { introStory, narrationScript, stopStory } from '../../data/walkStories.js'
import { useTourNarration } from '../../hooks/useTourNarration.js'
import WalkTourItinerary from './WalkTourItinerary.jsx'

const TEXT = {
  vi: { map: 'Bản đồ nhỏ', hint: 'Chọn điểm để xem đường đi', close: 'Thu gọn bản đồ nhỏ', here: 'Bạn đang ở đây', guide: 'Chỉ đường đến', choose: 'Chọn điểm', visited: 'Đã ghé', above: 'Ở phía trên', below: 'Ở phía dưới', ready: 'Trong tầm tương tác', finding: 'Đang tìm đường…', following: 'Đi theo đường vàng', arrived: 'Đã đến điểm tương tác', unavailable: 'Chưa tìm thấy lối đi từ đây.', cancel: 'Dừng chỉ dẫn', retry: 'Tìm lại đường', up: 'Theo lối đi lên', down: 'Theo lối đi xuống', stairs: 'Bậc thang', path: 'Lối đi', diagram: 'Sơ đồ khu tham quan', interact: 'Dùng nút tương tác hoặc phím E', level: 'Khác tầng' },
  en: { map: 'Mini map', hint: 'Choose a stop for directions', close: 'Collapse mini map', here: 'You are here', guide: 'Directions to', choose: 'Choose stop', visited: 'Visited', above: 'On a higher level', below: 'On a lower level', ready: 'Within interaction range', finding: 'Finding a route…', following: 'Follow the gold trail', arrived: 'You have arrived', unavailable: 'No walking route found from here.', cancel: 'Stop directions', retry: 'Find route again', up: 'Follow the path up', down: 'Follow the path down', stairs: 'Steps', path: 'Walkway', diagram: 'Tour grounds diagram', interact: 'Use the action button or E', level: 'Different level' },
}

function MapGround({ scene, label }) {
  const R = scene.radius
  const rect = (r, { key, ...extra }) => <rect key={key} x={r[0]} y={r[1]} width={r[2] - r[0]} height={r[3] - r[1]} {...extra} />
  return <svg viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} className="absolute inset-0 h-full w-full rounded-xl" role="img" aria-label={label}>
    <defs><pattern id="walk-map-steps" width="0.9" height="0.9" patternUnits="userSpaceOnUse"><rect width="0.9" height="0.9" fill="#d6ae72" /><path d="M0 0H.9" stroke="#876a44" strokeWidth="0.13" /></pattern></defs>
    <circle r={R - 0.1} fill={scene.ground === 'water' ? '#a2c4c9' : scene.ground === 'grass' ? '#bac6a6' : '#ded3b9'} />
    {scene.walls.map((w, i) => (w[5] ?? Infinity) < 0.8 ? rect(w, { key: `water${i}`, fill: '#a2c4c9' }) : null)}
    {scene.floors.map((f, i) => f.rect ? rect(f.rect, { key: `floor${i}`, fill: Array.isArray(f.y) ? 'url(#walk-map-steps)' : scene.ground === 'water' ? '#d6bc8e' : '#f1e5c9', stroke: '#a69477', strokeWidth: 0.12 }) : <ellipse key={`floor${i}`} cx={f.ellipse[0]} cy={f.ellipse[1]} rx={f.ellipse[2]} ry={f.ellipse[3]} fill="#d8d1ad" />)}
    {scene.walls.map((w, i) => (w[5] ?? Infinity) >= 0.8 ? rect(w, { key: `wall${i}`, fill: '#8e7861', opacity: (w[4] ?? -1) > 1 ? 0.65 : 0.85 }) : null)}
    {scene.decor.map((d, i) => { const r = decorBlocker(d); return r ? rect(r, { key: `decor${i}`, fill: '#79815e', opacity: 0.7 }) : null })}
    <circle r={R - 0.3} fill="none" stroke="#8a927a" strokeWidth="0.35" />
  </svg>
}

export default function WalkMiniMap({ landmark, scene, placeId, input, actions, lang, nearId, lastInteraction, visited, obscured }) {
  const [expanded, setExpanded] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024)
  const [unvisitedOnly, setUnvisitedOnly] = useState(false)
  const [reader, setReader] = useState({ open: false, spot: null })
  const c = TEXT[lang], guide = useWalkGuide(scene, input, placeId, expanded && !obscured && !reader.open)
  const { position, navigation, select, cancel: cancelGuide, travel, pause } = guide
  const stops = tourStops(placeId, scene, visited, unvisitedOnly)
  const ground = useMemo(() => <MapGround scene={scene} label={c.diagram} />, [scene, c.diagram])
  const point = mapPoint(scene, position), selected = scene.spots.find((s) => s.id === navigation?.spotId)
  const near = scene.spots.find((s) => s.id === nearId)
  const previewSpot = reader.open ? reader.spot : selected ?? near
  const previewContent = useMemo(() => stopStory(placeId, previewSpot, 'vi') ?? introStory(landmark), [placeId, previewSpot, landmark])
  const script = useMemo(() => narrationScript(previewContent, previewSpot?.kind, 'vi'), [previewContent, previewSpot?.kind])
  const arrivalSpot=near&&Math.abs(position.y-(near.y??0))<=.6?near:null
  const arrivalContent=useMemo(()=>stopStory(placeId,arrivalSpot,'vi'),[placeId,arrivalSpot])
  const arrivalScript=useMemo(()=>narrationScript(arrivalContent,arrivalSpot?.kind,'vi'),[arrivalContent,arrivalSpot?.kind])
  const narration = useTourNarration({ contentKey: `${placeId}:${previewSpot?.id ?? 'intro'}:vi`, script, lang:'vi',
    arrivalKey:arrivalSpot?`${placeId}:${arrivalSpot.id}:vi`:null,arrivalScript,enabled: !obscured, input })
  const spokenSpot=narration.source==='arrival'?scene.spots.find(spot=>`${placeId}:${spot.id}:vi`===narration.activeKey):null
  const contentSpot=spokenSpot??previewSpot
  const content=useMemo(()=>spokenSpot?stopStory(placeId,spokenSpot,'vi'):previewContent,[placeId,spokenSpot,previewContent])
  const audioTitle=spokenSpot?guideTitle(placeId,spokenSpot,lang):null
  const stopNarration = narration.stop
  const closeReader = useCallback(() => { stopNarration(); setReader({ open: false, spot: null }) }, [stopNarration])
  const openReader = (spot = selected ?? near ?? null) => { if(!spokenSpot||spot?.id!==spokenSpot.id)stopNarration();pause();setReader({ open: true, spot });if (window.innerWidth < 1024)setExpanded(false) }
  const cancel = () => { stopNarration(); cancelGuide() }
  const continueReader = () => {
    closeReader()
    if (travel?.mode === 'tour' && travel.status === 'waiting') guide.nextStop()
    else if (travel?.status === 'paused') guide.resume()
  }
  useEffect(() => { if (obscured) { pause(); closeReader() } }, [obscured, pause, closeReader])
  useEffect(() => { if (travel?.status === 'complete') stopNarration() }, [travel?.status, stopNarration])
  const choose = (id) => { stopNarration(); select(id); if (window.innerWidth < 1024) setExpanded(false) }
  const path = navigation?.path?.slice(Math.max(0, navigation.index - 1)) ?? []
  const next = path[Math.min(3, path.length - 1)]
  const stepHint = next && next.y - position.y > 0.15 ? c.up : next && next.y - position.y < -0.15 ? c.down : c.following
  return <>
    <aside className={`walk-mini-map absolute left-3 top-32 w-36 rounded-2xl border border-line bg-surface/95 shadow-lifted backdrop-blur md:left-5 md:top-20 ${expanded && !obscured && !reader.open ? 'is-expanded' : ''}`} aria-label={c.map}>
      <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded && !obscured && !reader.open} aria-controls="walk-mini-content" className="flex w-full items-center justify-between gap-2 px-3 py-2 text-xs font-bold">
        <span className="flex items-center gap-1.5"><MapTrifold size={16} />{c.map}</span><span className="font-utility text-2xs">{visited.size}/{scene.spots.length}</span>
      </button>
      {expanded && !obscured && !reader.open && <div id="walk-mini-content" className="walk-mini-content border-t border-line p-2.5">
        <div className="mb-3">
        <p className="mb-2 text-2xs text-ink-muted">{c.hint}</p>
        <div className="relative aspect-square overflow-hidden rounded-xl border border-line">
          {ground}
          {path.length > 1 && <svg viewBox={`${-scene.radius} ${-scene.radius} ${2 * scene.radius} ${2 * scene.radius}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true"><polyline points={path.map((p) => `${p.x},${p.z}`).join(' ')} fill="none" stroke="#72562d" strokeWidth="1.1" /><polyline points={path.map((p) => `${p.x},${p.z}`).join(' ')} fill="none" stroke="#f3bd47" strokeWidth="0.6" /></svg>}
          {scene.spots.map((spot) => { const p = mapPoint(scene, { x: spot.at[0], z: spot.at[1] }), otherLevel = Math.abs((spot.y ?? 0) - position.y) > 1.2; return <button key={spot.id} type="button" onClick={() => choose(spot.id)} aria-label={`${c.guide} ${guideTitle(placeId, spot, lang)}`} aria-pressed={selected?.id === spot.id} title={guideTitle(placeId, spot, lang)} style={{ left: `${p.x}%`, top: `${p.y}%`, opacity: otherLevel ? 0.6 : 1 }} className={`absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border text-sm shadow-soft ${selected?.id === spot.id ? 'z-10 border-chili bg-chili/20 ring-2 ring-chili' : 'border-line-strong bg-surface'}`}>{actions[spot.kind]?.icon}{visited.has(spot.id) && <span className="absolute -bottom-1 -right-1 rounded-full bg-herb px-0.5 text-[9px] text-white">✓</span>}</button> })}
          <span className="pointer-events-none absolute z-20 grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-ink text-white shadow-soft" title={c.here} aria-label={c.here} data-player-x={position.x.toFixed(2)} data-player-y={position.y.toFixed(2)} style={{ left: `${point.x}%`, top: `${point.y}%` }}><span style={{ transform: `rotate(${180 - position.heading * 180 / Math.PI}deg)` }} className="text-xs leading-none">▲</span></span>
        </div>
        <p className="mt-1.5 truncate text-2xs text-ink-muted">{c.here} · {guideLocation(position.room, position.y, lang)}</p>
        <div className="mt-1.5 flex gap-3 text-2xs text-ink-muted"><span>▱ {c.path}</span><span className="text-[#957245]">▤ {c.stairs}</span></div>
        </div>
        <button type="button" disabled={!narration.supported||narration.preparing} aria-pressed={narration.autoRead} onClick={()=>narration.setAutoRead(!narration.autoRead)} className={`mb-2 min-h-9 w-full rounded-xl border px-2 py-2 text-xs font-bold ${narration.autoRead?'border-herb bg-herb text-white':'border-line-strong'}`}>{narration.preparing?'Đang bật âm thanh…':narration.autoRead?'Tắt thuyết minh tự động':'Bật thuyết minh tự động'}</button>
        <p className="mb-3 text-2xs text-ink-muted">{narration.autoRead?'Tự kể khi bạn đến từng điểm, mỗi điểm một lần.':narration.status==='error'?'Chưa mở được âm thanh. Chạm nút để thử lại.':'Bật một lần để nghe tự động khi tới điểm tham quan.'}</p>
        {(!travel || travel.mode !== 'tour' || travel.status === 'complete') && <div className="mb-3 rounded-xl border border-line bg-paper-2 p-2">
          {guide.savedTour && <div className="mb-3 rounded-xl border border-herb/30 bg-herb/5 p-2" role="group" aria-label={lang === 'vi' ? 'Tour đã lưu' : 'Saved tour'}>
            <p className="text-xs font-bold">{lang === 'vi' ? 'Tour đang dở' : 'Tour in progress'} · {guide.savedTour.stopIndex + 1}/{guide.savedTour.stops.length}</p>
            <p className="mt-1 text-2xs text-ink-muted">{lang === 'vi' ? 'Đi tiếp từ vị trí hiện tại đến điểm đã lưu.' : 'Walk from your current position to the saved stop.'}</p>
            <button type="button" onClick={() => { stopNarration(); guide.resumeSavedTour(); if (window.innerWidth < 1024) setExpanded(false) }} className="mt-2 w-full rounded-full bg-herb px-2 py-2 text-xs font-bold text-white">{lang === 'vi' ? 'Tiếp tục tour đã lưu' : 'Continue saved tour'}</button>
            <button type="button" onClick={guide.discardSavedTour} className="mt-1 min-h-8 w-full text-2xs underline underline-offset-2">{lang === 'vi' ? 'Xoá tiến độ tour' : 'Discard saved progress'}</button>
          </div>}
          <button type="button" disabled={!stops.length} onClick={() => { stopNarration();narration.resetAutoHistory();guide.startTour(stops);if (window.innerWidth < 1024)setExpanded(false) }} className="w-full rounded-full bg-ink px-2 py-2 text-xs font-bold text-paper disabled:opacity-40">{lang === 'vi' ? 'Bắt đầu tour' : 'Start tour'} · {stops.length}</button>
          <label className="mt-2 flex items-center gap-1.5 text-2xs"><input type="checkbox" checked={unvisitedOnly} onChange={(e) => setUnvisitedOnly(e.target.checked)} className="accent-chili" />{lang === 'vi' ? 'Chỉ các điểm chưa ghé' : 'Only unvisited stops'}</label>
          <p className="mt-1 text-2xs text-ink-muted">{lang === 'vi' ? 'Tour dừng ở từng điểm để bạn tương tác rồi chọn đi tiếp.' : 'The tour stops at each place for you to interact and choose to continue.'}</p>
          <WalkTourItinerary stops={stops} scene={scene} placeId={placeId} lang={lang} />
          <p className="mt-2 text-2xs text-ink-muted">{lang === 'vi' ? 'Tiến độ tour được lưu trên trình duyệt này.' : 'Tour progress is saved in this browser.'}</p>
        </div>}
        <button type="button" onClick={() => openReader(null)} className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-line-strong px-2 py-2 text-xs font-bold"><BookOpen size={14} />{lang === 'vi' ? 'Giới thiệu địa điểm' : 'Destination introduction'}</button>
        <ul className="mt-2 space-y-1 border-t border-line pt-2" aria-label={c.choose}>
          {scene.spots.map((spot) => <li key={spot.id}><button type="button" onClick={() => choose(spot.id)} aria-label={`${c.choose}: ${guideTitle(placeId, spot, lang)}`} aria-pressed={selected?.id === spot.id} className="flex w-full items-start gap-2 rounded-xl px-1.5 py-2 text-left hover:bg-paper-2">
            <span className="text-base">{actions[spot.kind]?.icon}</span><span className="min-w-0 flex-1"><span className="block text-xs font-bold">{guideTitle(placeId, spot, lang)}</span><span className="block text-2xs text-ink-muted">{nearId === spot.id ? c.ready : (spot.y ?? 0) - position.y > 1.2 ? c.above : position.y - (spot.y ?? 0) > 1.2 ? c.below : actions[spot.kind]?.[lang]}{visited.has(spot.id) ? ` · ✓ ${c.visited}` : ''}</span></span>
          </button></li>)}
        </ul>
      </div>}
    </aside>
    {selected && !obscured && !reader.open && <aside className="walk-route-card absolute right-3 top-32 w-44 rounded-2xl border border-line bg-surface/95 p-3 shadow-lifted backdrop-blur md:right-5 md:top-20 md:w-60" aria-label={`${c.guide} ${guideTitle(placeId, selected, lang)}`}>
      <div className="flex items-start gap-2"><span className="text-lg">{actions[selected.kind]?.icon}</span><p className="flex-1 text-xs font-bold">{guideTitle(placeId, selected, lang)}</p><button type="button" onClick={cancel} aria-label={travel?.mode === 'tour' ? (lang === 'vi' ? 'Thoát tour' : 'Exit tour') : c.cancel} className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line"><X size={12} /></button></div>
      <div role="status" className="mt-2 text-xs text-ink-muted">{navigation.status === 'following' ? <span className="flex items-center gap-2"><ArrowUp size={20} weight="bold" className="shrink-0 text-lantern" style={{ transform: `rotate(${next ? guideAngle(position, next, position.cameraYaw) : 0}deg)` }} /><span><span>{stepHint}</span><strong className="block font-utility text-ink">~{Math.max(1, Math.round(navigation.remaining * 1.25))} m</strong></span></span> : c[navigation.status]}</div>
      {navigation.status === 'arrived' && <p className="mt-1 text-2xs text-ink-muted">{lastInteraction === selected.id
        ? (lang === 'vi' ? 'Đã tương tác · Chạm để thử lại' : 'Done · Tap again to repeat')
        : c.interact}</p>}
      {navigation.status === 'unavailable' && !travel && <button type="button" onClick={() => select(selected.id)} className="mt-2 rounded-full border border-line-strong px-2.5 py-1 text-xs font-bold">{c.retry}</button>}
      <WalkTourControls guide={{ ...guide, nextStop: (skip) => { stopNarration(); guide.nextStop(skip) } }} lang={lang} scene={scene} placeId={placeId} />
      <div className="mt-2 border-t border-line pt-2"><button type="button" onClick={() => openReader(selected)} className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-full border border-line-strong px-2 py-1.5 text-xs font-bold"><BookOpen size={13} />{lang === 'vi' ? 'Thuyết minh tại điểm' : 'Stop commentary'}</button><NarrationButtons narration={narration} lang={lang} title={audioTitle} /></div>
    </aside>}
    {!selected && near && !obscured && !reader.open && travel?.status !== 'complete' && <aside className="walk-route-card absolute right-3 top-32 w-44 rounded-2xl border border-line bg-surface/95 p-3 shadow-lifted md:right-5 md:top-20 md:w-60"><p className="text-xs font-bold">{guideTitle(placeId, near, lang)}</p><button type="button" onClick={() => openReader(near)} className="my-2 w-full rounded-full border border-line-strong px-2 py-1.5 text-xs font-bold">{lang === 'vi' ? 'Thuyết minh tại điểm' : 'Stop commentary'}</button><NarrationButtons narration={narration} lang={lang} title={audioTitle} /></aside>}
    {!selected&&!near&&!obscured&&!reader.open&&spokenSpot&&['playing','loading','paused','error'].includes(narration.status)&&<aside className="walk-route-card absolute right-3 top-32 w-44 rounded-2xl border border-line bg-surface/95 p-3 shadow-lifted md:right-5 md:top-20 md:w-60"><NarrationButtons narration={narration} lang={lang} title={audioTitle}/></aside>}
    {travel?.status === 'complete' && !obscured && !reader.open && <aside className="walk-route-card absolute right-3 top-32 w-44 rounded-2xl border border-line bg-surface/95 p-3 shadow-lifted backdrop-blur md:right-5 md:top-20 md:w-60"><TourComplete guide={{ ...guide, cancel }} lang={lang} /></aside>}
    {reader.open && !obscured && <WalkStoryPanel landmark={landmark} spot={contentSpot} content={content} lang="vi" narration={narration} guide={guide} onClose={closeReader} onContinue={continueReader} />}
  </>
}
