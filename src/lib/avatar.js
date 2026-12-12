// Profile photos: shrunk in the browser to a small square WebP before upload,
// so the bucket only ever holds ~20–60 KB files whatever the phone camera made.

export const AVATAR_BUCKET = 'avatars'
export const AVATAR_SIZE = 256
export const AVATAR_MAX_INPUT = 10 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** The photo to show: one uploaded here, else the Google/Facebook picture. */
export function avatarOf(user) {
  const meta = user?.user_metadata ?? {}
  const url = meta.avatar_url ?? meta.picture ?? null
  // https only, except a local Supabase (http://127.0.0.1:54321) during development.
  return typeof url === 'string' && /^(?:https:\/\/|http:\/\/(?:localhost|127\.0\.0\.1)[:/])/.test(url) ? url : null
}

/** Why a chosen file cannot be used, or null. */
export function avatarFileError(file) {
  if (!file || !TYPES.includes(file.type)) return 'avatar-type'
  if (file.size > AVATAR_MAX_INPUT) return 'avatar-size'
  return null
}

/** The storage path of a photo uploaded here (to delete it when replaced), or null. */
export function ownAvatarPath(url, userId) {
  const marker = `/storage/v1/object/public/${AVATAR_BUCKET}/`
  const at = String(url ?? '').indexOf(marker)
  if (at < 0) return null
  const path = decodeURIComponent(String(url).slice(at + marker.length).split('?')[0])
  return path.startsWith(`${userId}/`) ? path : null
}

/** Centre-crops the image to a square and encodes it as WebP (JPEG if WebP is unavailable). */
export async function squareAvatar(file) {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = AVATAR_SIZE
  canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
  bitmap.close?.()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85))
  if (blob?.type === 'image/webp') return { blob, ext: 'webp' }
  return { blob: await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85)), ext: 'jpg' }
}
