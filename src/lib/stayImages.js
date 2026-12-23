import demoPhotos from '../data/demoStayPhotos.json' with { type: 'json' }

export const isDemoStay = hotel => hotel?.isDemo === true || hotel?.is_demo === true || hotel?.id?.startsWith('ft-demo-') === true

// A photograph of a city/temple is not a photograph of a hotel. Older Demo
// records and browser drafts contain these area galleries; never use them as
// property photographs, even before refreshed partner data arrives.
export function isAreaPhoto(src) {
  try { return /^\/media\/(cities|tours)\//.test(new URL(src, 'https://foodtrip.invalid').pathname) } catch { return false }
}

export function stayImages(hotel) {
  const photos = [...new Set([hotel?.photoUrl, ...(Array.isArray(hotel?.gallery) ? hotel.gallery : [])].filter(src => typeof src === 'string' && src.trim() && !isAreaPhoto(src)).map(src => src.trim()))]
  if (photos.length) return photos
  const demo = isDemoStay(hotel) ? demoPhotos[hotel.id] : null
  return demo ? [demo] : []
}
