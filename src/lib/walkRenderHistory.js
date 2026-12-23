const KEY = 'foodtrip.walk.render-budget.v1'

/** Tiny measured-resolution hints only, never scene/GPU assets. Tab storage
 * allows a quick return after leaving 3D without keeping the Canvas alive. */
export function createWalkRenderHistory({ storage, now = Date.now, maxEntries = 8, ttl = 600000 } = {}) {
  if (!storage && typeof window !== 'undefined') { try { storage = window.sessionStorage } catch { /* private mode */ } }
  const entries = new Map()
  const valid = (key, value) => typeof key === 'string' && key.length <= 120 && Number.isFinite(value?.scale) && value.scale >= .55 && value.scale <= 1 && Number.isFinite(value.at) && now() - value.at >= 0 && now() - value.at <= ttl
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? '[]')
    if (Array.isArray(saved)) for (const row of saved.slice(-maxEntries)) if (Array.isArray(row) && valid(row[0], row[1])) entries.set(row[0], row[1])
  } catch { /* corrupt/unavailable storage starts with a fresh budget */ }
  return {
    read(key, fallback) {
      const saved = entries.get(key)
      if (!valid(key, saved)) { entries.delete(key); return fallback }
      // Never raise the current framebuffer cost merely because the scene changed.
      return Math.min(fallback, saved.scale)
    },
    record(key, scale) {
      const value = { scale, at: now() }
      if (!valid(key, value)) return
      entries.delete(key); entries.set(key, value)
      while (entries.size > maxEntries) entries.delete(entries.keys().next().value)
      try { storage?.setItem(KEY, JSON.stringify([...entries])) } catch { /* memory-only fallback */ }
    },
    size: () => entries.size,
  }
}
