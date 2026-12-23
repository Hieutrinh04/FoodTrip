import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowsOut, ImageBroken, X } from '@phosphor-icons/react'
import RemoteImage from '../ui/RemoteImage.jsx'

export default function PlacePhotos({ photos, label, lang, cover = false }) {
  const [index, setIndex] = useState(null)
  const dialog = useRef(null)
  const vi = lang === 'vi'
  const title = vi ? 'Xem ảnh' : 'View photo'
  const images = [...new Set(photos.filter(Boolean))]
  const current = images[index]
  useEffect(() => {
    if (current && !dialog.current.open) dialog.current.showModal()
  }, [current])
  if (!images.length) return null

  const move = step => setIndex(i => (i + step + images.length) % images.length)
  const control = 'grid size-11 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25'
  const fallback = <span className="grid size-full place-items-center bg-paper-2 text-ink-muted"><ImageBroken size={22} /></span>
  return <>
    <div className={cover ? '' : 'mt-3 flex gap-2 overflow-x-auto pb-1'}>
      {images.map((src, i) => (
        <button key={src} type="button" aria-label={`${title} ${i+1} · ${label}`} aria-haspopup="dialog"
          onClick={() => setIndex(i)}
          className={cover ? 'relative block aspect-[2/1] w-full overflow-hidden border-0' : 'size-20 shrink-0 overflow-hidden rounded-xl'}>
          <RemoteImage src={src} alt={label} retryOriginal sizeHint={cover ? 'w800-h400-k-no' : 'w200-h200-k-no'}
            loading={cover ? 'eager' : 'lazy'} fallback={fallback} className="size-full object-cover" />
          {cover && <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-2 text-xs font-semibold text-white">
            <ArrowsOut size={16} />{title}
          </span>}
        </button>
      ))}
    </div>
    {current && <dialog ref={dialog} aria-label={label} className="m-auto w-[min(94vw,960px)] max-w-none rounded-2xl bg-black p-0 font-display text-white backdrop:bg-black/75"
      onClose={() => setIndex(null)} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft') move(-1)
        if (e.key === 'ArrowRight') move(1)
        if (e.key === 'Escape') e.stopPropagation()
      }}>
      <div className="flex items-center justify-between gap-2 p-3">
        <strong className="line-clamp-2 pl-1">{label}</strong>
        <button type="button" className={control} aria-label={vi ? 'Đóng ảnh' : 'Close photo'} onClick={() => dialog.current.close()}><X size={20} /></button>
      </div>
      <RemoteImage key={current} src={current} alt={label} sizeHint="w1600-h1200-k-no" retryOriginal loading="eager"
        className="h-[min(66dvh,720px)] w-full object-contain" fallback={<p className="p-8 text-center">{vi ? 'Không tải được ảnh.' : 'Photo unavailable.'}</p>} />
      {images.length > 1 && <div className="flex items-center justify-center gap-6 p-3">
        <button type="button" aria-label={vi ? 'Ảnh trước' : 'Previous photo'} className={control} onClick={() => move(-1)}><ArrowLeft /></button>
        <span aria-live="polite" className="tabular-nums">{index + 1} / {images.length}</span>
        <button type="button" aria-label={vi ? 'Ảnh tiếp theo' : 'Next photo'} className={control} onClick={() => move(1)}><ArrowRight /></button>
      </div>}
    </dialog>}
  </>
}
