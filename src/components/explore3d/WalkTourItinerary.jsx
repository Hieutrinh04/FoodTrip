import { guideTitle } from '../../data/walkGuide.js'

const TEXT = {
  vi: { title: 'Lộ trình tour', reached: 'Đã tới', skipped: 'Đã bỏ qua', current: 'Điểm hiện tại', next: 'Sắp tới', progress: 'Tiến độ tour' },
  en: { title: 'Tour itinerary', reached: 'Reached', skipped: 'Skipped', current: 'Current stop', next: 'Upcoming', progress: 'Tour progress' },
}

export default function WalkTourItinerary({ stops, travel, scene, placeId, lang }) {
  const c = TEXT[lang]
  if (!stops.length) return null
  const count = travel ? travel.reached.length + travel.skipped.length : 0
  return <details className="walk-tour-itinerary mt-2 rounded-xl border border-line bg-paper-2 px-2 py-1.5">
    <summary className="cursor-pointer text-xs font-bold">{c.title} · {stops.length}</summary>
    {travel && <progress aria-label={c.progress} value={count} max={stops.length} className="mt-2 h-1.5 w-full accent-herb" />}
    <ol aria-label={c.title} className="mt-2 space-y-2">
      {stops.map((id, index) => {
        const spot = scene.spots.find((s) => s.id === id)
        const current = travel?.stopIndex === index
        const status = travel?.skipped.includes(id) ? c.skipped : travel?.reached.includes(id) ? c.reached : current ? c.current : c.next
        return <li key={id} aria-current={current ? 'step' : undefined} className={`flex items-start gap-2 text-2xs ${current ? 'font-bold text-herb' : 'text-ink-muted'}`}>
          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${current ? 'border-herb bg-herb/10' : 'border-line-strong'}`} aria-hidden="true">{travel?.reached.includes(id) ? '✓' : index + 1}</span>
          <span className="min-w-0"><span className="block text-ink">{spot ? guideTitle(placeId, spot, lang) : id}</span>{travel && <span>{status}</span>}</span>
        </li>
      })}
    </ol>
  </details>
}
