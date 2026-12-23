import { memo, useEffect, useRef } from 'react'
import { lightEffects } from '../../lib/motionPreference.js'

// Native lazy loading can fetch several screens of large photos at once.
// Share one observer and keep the same reserved area until each image decodes.
let observer
const waiting = new Set()

function release(image) {
  if (!waiting.delete(image)) return
  observer.unobserve(image)
  if (!waiting.size) {
    observer.disconnect()
    observer = undefined
  }
}

function reveal(entries) {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting || !waiting.has(target)) continue
    target.src = target.dataset.photo
    release(target)
  }
}

function CityThumbnail({ src, alt, className }) {
  const ref = useRef(null)
  const defer = lightEffects() && typeof IntersectionObserver !== 'undefined'
  useEffect(() => {
    const image = ref.current
    if (!defer) return
    observer ??= new IntersectionObserver(reveal, { rootMargin: '180px' })
    waiting.add(image)
    observer.observe(image)
    return () => release(image)
  }, [defer, src])
  return <img ref={ref} alt={alt} className={className} loading="lazy" decoding="async"
    data-photo={defer ? src : undefined} src={defer ? undefined : src} />
}

export default memo(CityThumbnail)
