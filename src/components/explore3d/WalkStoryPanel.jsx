import { useEffect, useRef, useState } from 'react'
import { BookOpen, Pause, Play, Stop, X } from '@phosphor-icons/react'
import { activityHint, tourInstruction, WALK_REFERENCES } from '../../data/walkStories.js'

const TEXT = {
  vi: { title: 'Thuyết minh', close: 'Đóng thuyết minh', story: 'Câu chuyện', place: 'Địa điểm', help: 'Cách tham quan', listen: 'Nghe thuyết minh', pause: 'Tạm dừng thuyết minh', resume: 'Nghe tiếp', stop: 'Dừng thuyết minh', rate: 'Tốc độ đọc', slow: 'Chậm', normal: 'Vừa', fast: 'Nhanh', voice: 'Giọng đọc', defaultVoice: 'Theo trình duyệt', auto: 'Tự đọc khi tới điểm', observe: 'Thử quan sát', activity: 'Trải nghiệm tại điểm', sources: 'Nguồn tham khảo · đọc thêm', browser: 'Giọng đọc tùy trình duyệt. Bạn luôn có thể đọc bản chữ.', unsupported: 'Trình duyệt chưa hỗ trợ giọng đọc. Bản chữ vẫn có đầy đủ bên dưới.', error: 'Chưa phát được giọng đọc. Hãy thử giọng khác hoặc đọc bản chữ.', playing: 'Đang đọc', paused: 'Đã tạm dừng đọc', done: 'Đã đọc xong', returnTour: 'Trở lại cảnh tham quan', next: 'Điểm tiếp theo', finish: 'Hoàn tất tour', continueWalk: 'Tự đi tiếp', preview: 'Bạn có thể nghe trước khi tới. Nút hoạt động hiện khi đứng gần điểm và ở đúng tầng.', steps: ['Chọn một điểm trên bản đồ nhỏ để xem đường vàng.', 'Chọn Tự đi đến đây, hoặc dùng WASD / cần điều hướng để tự khám phá.', 'Dừng ở vòng sáng, thử hoạt động rồi chọn điểm tiếp theo khi sẵn sàng.'] },
  en: { title: 'Tour commentary', close: 'Close commentary', story: 'Story', place: 'Destination', help: 'How to explore', listen: 'Listen to commentary', pause: 'Pause commentary', resume: 'Resume commentary', stop: 'Stop commentary', rate: 'Reading speed', slow: 'Slow', normal: 'Normal', fast: 'Fast', voice: 'Voice', defaultVoice: 'Browser default', auto: 'Read on arrival', observe: 'Look closer', activity: 'Try this stop', sources: 'References · further reading', browser: 'Voices depend on your browser. A text version is always available.', unsupported: 'This browser does not support speech. The full text remains available below.', error: 'Could not play the voice. Try another voice or read the text.', playing: 'Reading', paused: 'Reading paused', done: 'Reading finished', returnTour: 'Return to the scene', next: 'Next stop', finish: 'Finish tour', continueWalk: 'Resume walking', preview: 'Listen before arriving if you like. The action appears when you are close and on the correct level.', steps: ['Choose a stop on the mini map to see the gold route.', 'Choose Walk here automatically, or use WASD / the joystick to explore manually.', 'Stop at the glowing ring, try the activity and continue when ready.'] },
}

export function NarrationButtons({ narration: n, lang, title }) {
  const c = TEXT[lang], playing = ['playing','loading'].includes(n.status), paused = n.status === 'paused'
  return <div className="flex flex-wrap items-center gap-1.5">
    {title&&<p className="w-full text-2xs font-semibold text-herb">{lang==='vi'?'Thuyết minh':'Commentary'}: {title}</p>}
    <button type="button" disabled={!n.supported} onClick={playing ? n.pause : paused ? n.resume : n.play} aria-label={playing ? c.pause : paused ? c.resume : c.listen} className="inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-ink px-3 py-1.5 text-xs font-bold text-paper disabled:cursor-default disabled:opacity-40">{playing ? <Pause size={13} weight="fill" /> : <Play size={13} weight="fill" />}{playing ? c.pause : paused ? c.resume : c.listen}</button>
    {['playing', 'paused','loading'].includes(n.status) && <button type="button" onClick={n.stop} aria-label={c.stop} className="grid h-8 w-8 place-items-center rounded-full border border-line-strong"><Stop size={13} weight="fill" /></button>}
    {n.status==='error'&&<p role="status" className="w-full text-2xs text-ink-muted">{n.error==='blocked'?'Chạm Nghe để mở âm thanh.':'Chưa tải được thuyết minh. Bấm Nghe để thử lại.'}</p>}
  </div>
}

export default function WalkStoryPanel({ landmark, spot, content, lang, narration: n, guide, onClose, onContinue }) {
  const c = TEXT[lang], [tab, setTab] = useState('story'), heading = useRef(null), tabs = useRef([])
  const names = ['story', 'place', 'help']
  useEffect(() => { heading.current?.focus({ preventScroll: true }); const escape = (e) => { if (e.code === 'Escape') onClose() }; window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape) }, [onClose])
  const keys = (event, index) => {
    const next = event.key === 'ArrowRight' ? (index + 1) % 3 : event.key === 'ArrowLeft' ? (index + 2) % 3 : event.key === 'Home' ? 0 : event.key === 'End' ? 2 : null
    if (next == null) return
    event.preventDefault(); event.stopPropagation(); setTab(names[next]); tabs.current[next]?.focus()
  }
  const mark = (index) => ['playing', 'paused'].includes(n.status) && n.index === index ? 'rounded-xl bg-lantern/10 ring-1 ring-lantern/30' : ''
  const waiting = guide.travel?.mode === 'tour' && guide.travel.status === 'waiting'
  const last = waiting && guide.travel.stopIndex === guide.travel.stops.length - 1
  return <section lang={lang} role="dialog" aria-modal="false" aria-labelledby="walk-story-title" className="walk-story-panel absolute right-3 top-32 z-30 flex w-[min(400px,calc(100%-24px))] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-lifted md:right-5 md:top-20">
    <div className="shrink-0 border-b border-line p-4">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="flex items-center gap-1.5 font-utility text-2xs font-bold text-lantern"><BookOpen size={14} />{c.title}{spot && guide.travel?.mode === 'tour' ? ` · ${guide.travel.stopIndex + 1}/${guide.travel.stops.length}` : ''}</p><h2 id="walk-story-title" ref={heading} tabIndex={-1} className="mt-1 font-display text-base font-bold outline-none">{content.title}</h2></div><button type="button" onClick={onClose} aria-label={c.close} className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line-strong"><X size={14} /></button></div>
      <div className="mt-3"><NarrationButtons narration={n} lang={lang} /></div>
      <p role="status" className="mt-1.5 min-h-4 text-2xs text-ink-muted">{n.status === 'error' ? n.error==='blocked'?'Trình duyệt đang chặn âm thanh. Bấm Nghe thuyết minh để cho phép phát.':'Chưa tải được âm thanh. Kiểm tra kết nối và bấm Nghe thuyết minh để thử lại.' : n.status==='loading'?'Đang tải thuyết minh tiếng Việt…':['playing', 'paused', 'done'].includes(n.status) ? `${c[n.status]}${n.status !== 'done' ? ` · ${n.index + 1}/${n.total}` : ''}` : n.supported ? 'Giọng thuyết minh tiếng Việt có sẵn. Nhấn Nghe để phát.' : 'Chưa có âm thanh cho nội dung này. Bạn vẫn có thể đọc bản chữ bên dưới.'}</p>
    </div>
    <div role="tablist" aria-label={c.title} className="flex shrink-0 gap-1 border-b border-line px-3 py-2">{names.map((name, i) => <button key={name} ref={(el) => { tabs.current[i] = el }} type="button" role="tab" id={`walk-story-tab-${name}`} aria-selected={tab === name} aria-controls="walk-story-body" tabIndex={tab === name ? 0 : -1} onClick={() => setTab(name)} onKeyDown={(e) => keys(e, i)} className={`flex-1 rounded-full px-2 py-1.5 text-xs font-bold ${tab === name ? 'bg-ink text-paper' : 'text-ink-muted hover:bg-paper-2'}`}>{c[name]}</button>)}</div>
    <div id="walk-story-body" role="tabpanel" aria-labelledby={`walk-story-tab-${tab}`} className="walk-story-body min-h-0 overflow-y-auto p-4 text-sm leading-relaxed">
      {tab === 'story' && <>
        <p className={`p-2 ${mark(1)}`}>{content.story}</p>
        <h3 className="mt-3 text-xs font-bold text-herb">{c.observe}</h3><p className={`mt-1 p-2 ${mark(2)}`}>{content.notice}</p>
        {spot && <><h3 className="mt-3 text-xs font-bold text-herb">{c.activity}</h3><p className={`mt-1 p-2 ${mark(3)}`}>{activityHint(spot.kind, lang)}</p></>}
      </>}
      {tab === 'place' && <>
        <h3 className="font-bold">{landmark.name[lang]}</h3><p className="mt-1 text-xs font-bold text-lantern">{landmark.era[lang]}</p><p className="mt-3">{landmark.blurb[lang]}</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">{landmark.facts.map((fact, i) => <li key={i}>{fact[lang]}</li>)}</ul>
        <h3 className="mt-4 text-xs font-bold">{c.sources}</h3><ul className="mt-2 space-y-2">{WALK_REFERENCES[landmark.id]?.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-herb underline underline-offset-2">{source.title} ↗</a></li>)}</ul>
      </>}
      {tab === 'help' && <>
        <p className="rounded-xl bg-paper-2 p-3">{tourInstruction(guide.travel?.status ?? guide.navigation?.status, lang)}</p>
        <ol className="mt-3 list-decimal space-y-2 pl-5">{c.steps.map((step) => <li key={step}>{step}</li>)}</ol>
        {spot && <p className="mt-3 font-semibold">{activityHint(spot.kind, lang)}</p>}
        <p className="mt-3 text-xs text-ink-muted">{c.preview}</p>
      </>}
      <div className="mt-4 border-t border-line pt-3">
        <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={n.autoRead} disabled={!n.supported||n.preparing} onChange={(e) => n.setAutoRead(e.target.checked)} className="accent-chili" />{n.preparing?'Đang bật âm thanh…':c.auto}</label>
        <div className="mt-3">
          <label className="text-2xs font-bold">{c.rate}<select aria-label={c.rate} disabled={!n.supported} value={n.rate} onChange={(e) => n.changeRate(Number(e.target.value))} className="mt-1 block w-full rounded-lg border border-line bg-paper px-2 py-2 text-xs">{[[0.85, c.slow], [1, c.normal], [1.15, c.fast]].map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select></label>
          <p className="mt-2 text-2xs text-ink-muted">Giọng kể tiếng Việt có sẵn · không cần cài thêm giọng đọc. <a href="/audio/walk-vi/CREDITS.txt" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Nguồn giọng đọc</a></p>
        </div>
      </div>
    </div>
    <footer className="shrink-0 border-t border-line p-3"><button type="button" onClick={onContinue} className="w-full rounded-full bg-ink px-3 py-2.5 text-xs font-bold text-paper">{waiting ? last ? c.finish : c.next : guide.travel?.status === 'paused' ? c.continueWalk : c.returnTour}</button></footer>
  </section>
}
