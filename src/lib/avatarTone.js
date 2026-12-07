/** A steady colour for a person's initial (same name, same colour): 0…4, see .community-avatar.tone-N. */
export function avatarTone(name = '') {
  let h = 0
  for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0
  return h % 5
}
