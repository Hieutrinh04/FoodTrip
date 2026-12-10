// Short-lived CPU payloads. Byte budgets exclude JS/native object overhead and
// never authorize retaining renderers, meshes, materials or GPU objects.
export function createWarmSceneCache({ maxBytes, groups, sizeOf, ttl = 30000,
  now = Date.now, schedule = setTimeout, cancel = clearTimeout, canStore = () => true } = {}) {
  const entries = new Map()
  let timer = null
  const prune = () => {
    const time = now()
    for (const [key, entry] of entries) if (entry.expires <= time) entries.delete(key)
  }
  const arm = () => {
    if (timer != null) cancel(timer)
    timer = null
    if (!entries.size) return
    const expiry = Math.min(...[...entries.values()].map((entry) => entry.expires))
    timer = schedule(() => { timer = null; prune(); arm() }, Math.max(0, expiry - now()))
    timer?.unref?.()
  }
  const cache = {
    put(key, value, category) {
      prune()
      if (!canStore()) return
      const bytes = sizeOf(value), categoryBudget = Math.floor(maxBytes / groups.length)
      entries.delete(key)
      if (groups.includes(category) && bytes > 0 && bytes <= categoryBudget) {
        entries.set(key, { value, category, bytes, expires: now() + ttl })
        // A busy street cannot evict all architectural textures, or vice versa.
        let used = [...entries.values()].filter((entry) => entry.category === category).reduce((sum, entry) => sum + entry.bytes, 0)
        for (const [oldKey, entry] of entries) {
          if (used <= categoryBudget) break
          if (entry.category === category) { entries.delete(oldKey); used -= entry.bytes }
        }
      }
      arm()
    },
    take(key) {
      prune()
      const entry = entries.get(key)
      entries.delete(key); arm()
      return entry?.value ?? null
    },
    clear() {
      entries.clear()
      if (timer != null) cancel(timer)
      timer = null
    },
    stats() {
      prune()
      const all = [...entries.values()]
      return { entries: entries.size, bytes: all.reduce((sum, entry) => sum + entry.bytes, 0), maxBytes,
        groups: Object.fromEntries(groups.map((group) => [group, all.filter((entry) => entry.category === group).reduce((sum, entry) => sum + entry.bytes, 0)])) }
    },
  }
  return cache
}

export function releaseWarmCacheWhenHidden(cache) {
  if (typeof document === 'undefined') return
  document.addEventListener('visibilitychange', () => { if (document.hidden) cache.clear() })
  window.addEventListener('pagehide', () => cache.clear())
}
