import { CaretDown, Eye, MapPin } from '@phosphor-icons/react'

export function PublishingTitle({ icon: Icon, children }) {
  return <div className="flex items-center gap-3">
    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-herb/10 text-herb">
      <Icon weight="duotone" size={24} aria-hidden="true" />
    </span>
    <h2 className="text-xl font-bold">{children}</h2>
  </div>
}

export function PostPreview({ t, byline, text, places, photos = [] }) {
  return <details className="group rounded-xl border border-line bg-surface font-display text-sm">
    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-bold text-herb focus-visible:outline-2">
      <Eye size={20} />{t('Xem trước bài viết', 'Preview post')}
      <CaretDown className="ml-auto group-open:rotate-180" />
    </summary>
    <div className="space-y-3 border-t border-line p-4 [overflow-wrap:anywhere]">
      {byline && <strong>{byline}</strong>}
      {text.trim() && <p className="whitespace-pre-wrap text-base leading-relaxed">{text.trim()}</p>}
      {photos.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {photos.map(url => <img key={url} src={url} alt="" className="aspect-square w-full rounded-xl object-cover" />)}
      </div>}
      {places.map(({ name, address }, index) => <div key={index} className="flex gap-2 rounded-xl bg-paper p-3">
        <MapPin size={20} className="shrink-0 text-chili" />
        <div><strong>{name.trim() || t('Chưa chọn địa điểm', 'No place selected')}</strong>
          {address && <p className="mt-1 text-ink-muted">{address}</p>}
        </div>
      </div>)}
    </div>
  </details>
}
