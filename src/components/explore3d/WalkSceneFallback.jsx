import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowsClockwise, CubeFocus, Globe, MapPin } from '@phosphor-icons/react'
import { getCity, getPlace } from '../../data/destinations.js'
import { bearing, streetViewLink } from '../../lib/geo3d.js'

const TEXT = {
  vi: { title: 'Chưa thể mở cảnh tham quan 3D', body: 'Thiết bị có thể chưa hỗ trợ 3D hoặc khung cảnh vừa bị gián đoạn. Bạn vẫn có thể đọc thông tin, xem 360° và khám phá địa điểm trên bản đồ.', back: 'Về bản đồ địa điểm', retry: 'Thử lại 3D', view: 'Xem 360° trên Google Maps', food: 'Món ngon quanh đây', facts: 'Điểm thú vị' },
  en: { title: 'The 3D tour is unavailable', body: 'Your device may not support 3D, or the scene was interrupted. You can still read about this place, view it in 360°, and explore the map.', back: 'Back to the places map', retry: 'Retry 3D', view: 'View 360° on Google Maps', food: 'Food nearby', facts: 'Highlights' },
}

export default function WalkSceneFallback({ landmark, lang, onRetry }) {
  const c = TEXT[lang], city = getCity(landmark.city)
  return <section className="mx-auto max-w-3xl space-y-6 px-5 py-8 md:py-12" aria-labelledby="walk-fallback-title">
    <Link to={`/explore?view=map&city=${encodeURIComponent(landmark.city)}`} className="inline-flex min-h-11 items-center gap-2 font-semibold text-chili"><ArrowLeft size={18} />{c.back}</Link>
    <div role="status" className="rounded-2xl border border-line bg-surface p-5">
      <CubeFocus size={30} className="mb-3 text-chili" />
      <h1 id="walk-fallback-title" className="text-2xl font-bold">{c.title}</h1>
      <p className="mt-3 leading-relaxed text-ink-muted">{c.body}</p>
      <button type="button" onClick={onRetry} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 py-3 font-semibold text-paper"><ArrowsClockwise size={18} />{c.retry}</button>
    </div>
    <div><p className="eyebrow">{city?.name[lang]}</p><h2 className="mt-2 text-2xl font-bold">{landmark.name[lang]}</h2><p className="mt-2 text-sm text-lantern">{landmark.era[lang]}</p><p className="mt-3 leading-relaxed text-ink-muted">{landmark.blurb[lang]}</p></div>
    <div><h3 className="font-bold">{c.facts}</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-ink-muted">{landmark.facts.map((fact) => <li key={fact.vi}>{fact[lang]}</li>)}</ul></div>
    <div className="flex flex-wrap gap-3">{landmark.viewpoints.map((point) => <a key={point.label.vi} href={streetViewLink(point, bearing(point, landmark.location))} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line-strong px-4 py-3 text-sm font-semibold"><Globe size={16} />{c.view} · {point.label[lang]}</a>)}</div>
    {landmark.food.length > 0 && <div><h3 className="font-bold">{c.food}</h3><ul className="mt-2 grid gap-2">{landmark.food.map((id) => { const place = getPlace(id); return place && <li key={id}><Link to={`/place/${id}`} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 py-3 hover:border-chili"><MapPin size={16} />{place.name[lang]}</Link></li> })}</ul></div>}
  </section>
}
