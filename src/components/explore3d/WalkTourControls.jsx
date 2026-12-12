import { Pause, Play, SkipForward } from '@phosphor-icons/react'
import WalkTourItinerary from './WalkTourItinerary.jsx'

const TEXT = {
  vi: { auto: 'Tự đi đến đây', pause: 'Tạm dừng tự đi', resume: 'Tự đi tiếp', retry: 'Thử đi tiếp', paused: 'Đã tạm dừng. Bạn có thể đi tay hoặc tiếp tục tự đi.', manual: 'Đã chuyển sang điều khiển tay.', walking: 'Đang tự đi theo đường', planning: 'Đang chuẩn bị đường tự đi…', blocked: 'Chưa đi tiếp được. Hãy thử tìm lại lối đi.', waiting: 'Dừng để khám phá điểm này', arrived: 'Đã dừng tại điểm đến', next: 'Điểm tiếp theo', finish: 'Hoàn tất tour', skip: 'Bỏ qua điểm này', hint: 'WASD / cần điều hướng để đi tay · Esc để tạm dừng', tour: 'Tour', ended: 'Đã kết thúc tour', reached: 'điểm đã tới', skipped: 'điểm đã bỏ qua', free: 'Bạn có thể tiếp tục khám phá tự do.', close: 'Đóng tour' },
  en: { auto: 'Walk here automatically', pause: 'Pause walking', resume: 'Resume walking', retry: 'Try walking again', paused: 'Paused. Walk manually or resume auto walking.', manual: 'Switched to manual controls.', walking: 'Walking along the route', planning: 'Preparing the walking route…', blocked: 'Cannot continue yet. Try finding a route again.', waiting: 'Stopped to explore this stop', arrived: 'Stopped at the destination', next: 'Next stop', finish: 'Finish tour', skip: 'Skip this stop', hint: 'WASD / joystick for manual control · Esc to pause', tour: 'Tour', ended: 'Tour finished', reached: 'stops reached', skipped: 'stops skipped', free: 'You can keep exploring freely.', close: 'Close tour' },
}
const button = 'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-ink px-2 py-2 text-xs font-bold text-paper'

export function TourComplete({ guide, lang }) {
  const c = TEXT[lang], t = guide.travel
  return <>
    <p role="status" className="text-sm font-bold">✓ {c.ended}</p>
    <p className="mt-2 text-xs">{t.reached.length}/{t.stops.length} {c.reached}</p>
    {t.skipped.length > 0 && <p className="mt-1 text-xs text-ink-muted">{t.skipped.length} {c.skipped}</p>}
    <p className="mt-2 text-2xs text-ink-muted">{c.free}</p>
    <button type="button" onClick={guide.cancel} className={button}>{c.close}</button>
  </>
}

export default function WalkTourControls({ guide, lang, scene, placeId }) {
  const c = TEXT[lang], t = guide.travel
  if (!t) return guide.navigation?.status !== 'arrived' && <button type="button" onClick={guide.autoWalk} className={button}><Play size={13} weight="fill" />{c.auto}</button>
  const active = ['walking', 'planning'].includes(t.status), stopped = ['paused', 'blocked'].includes(t.status)
  return <div className="mt-2 border-t border-line pt-2">
    {t.mode === 'tour' && <p className="mb-1 font-utility text-2xs font-bold text-herb">{c.tour} · {t.stopIndex + 1}/{t.stops.length}</p>}
    {t.mode === 'tour' && <WalkTourItinerary stops={t.stops} travel={t} scene={scene} placeId={placeId} lang={lang} />}
    <p role="status" className="text-2xs text-ink-muted">{t.status === 'paused' && t.reason === 'manual' ? c.manual : c[t.status]}</p>
    {active && <button type="button" onClick={guide.pause} className={button}><Pause size={13} weight="fill" />{c.pause}</button>}
    {stopped && <button type="button" onClick={guide.resume} className={button}><Play size={13} weight="fill" />{t.status === 'blocked' ? c.retry : c.resume}</button>}
    {t.mode === 'tour' && t.status === 'waiting' && <button type="button" onClick={() => guide.nextStop()} className={button}><SkipForward size={13} />{t.stopIndex === t.stops.length - 1 ? c.finish : c.next}</button>}
    {t.mode === 'tour' && !['waiting', 'complete'].includes(t.status) && <button type="button" onClick={() => guide.nextStop(true)} className="mt-2 w-full rounded-full px-1 py-1.5 text-2xs font-semibold underline underline-offset-2">{c.skip}</button>}
    {active && <p className="mt-2 text-2xs text-ink-muted">{c.hint}</p>}
  </div>
}
