// Short-lived CPU payloads. Byte budgets exclude JS/native object overhead and
// never authorize retaining renderers, meshes, materials or GPU objects.
export function createWarmSceneCache({ maxBytes, groups, sizeOf, ttl = 30000,
  now = Date.now, schedule = setTimeout, cancel = clearTimeout, canStore = () => true } = {}) {
  const entries = new Map()
  const used = new Map(groups.map(group=>[group,0]))
  let timer = null,timerAt=Infinity
  const remove=key=>{
    const entry=entries.get(key)
    if(!entry)return
    used.set(entry.category,used.get(entry.category)-entry.bytes)
    entries.delete(key)
  }
  const prune = () => {
    const time = now()
    for (const [key, entry] of entries) if (entry.expires <= time) remove(key)
  }
  const arm = (candidate=Infinity) => {
    // An earlier timer can safely wake and re-arm. Do not create/cancel a
    // native timer for every texture/buffer when a whole world is stashed.
    if(entries.size&&timer!==null&&candidate>=timerAt)return
    if (timer != null) cancel(timer)
    timer = null;timerAt=Infinity
    if (!entries.size) return
    for(const entry of entries.values())timerAt=Math.min(timerAt,entry.expires)
    timer = schedule(() => { timer = null;timerAt=Infinity; prune(); arm() }, Math.max(0, timerAt - now()))
    timer?.unref?.()
  }
  const cache = {
    put(key, value, category, priority = 0) {
      prune()
      if (!canStore()) {arm();return}
      const bytes = sizeOf(value), categoryBudget = Math.floor(maxBytes / groups.length)
      remove(key)
      let expires=Infinity
      if (groups.includes(category) && bytes > 0 && bytes <= categoryBudget) {
        expires=now()+ttl
        entries.set(key, { value, category, bytes, expires, priority: Number.isFinite(priority) ? priority : 0 })
        used.set(category,used.get(category)+bytes)
        // A busy street cannot evict all architectural textures, or vice versa.
        while (used.get(category) > categoryBudget) {
          // Keep expensive first-view payloads ahead of distant scenery. Ties
          // retain FIFO eviction, including the default image-cache policy.
          let victim, lowest = Infinity
          for (const [oldKey, entry] of entries) if (entry.category === category && entry.priority < lowest) {
            victim = oldKey; lowest = entry.priority
          }
          remove(victim)
        }
      }
      arm(expires)
    },
    take(key) {
      prune()
      const entry = entries.get(key)
      remove(key); arm()
      return entry?.value ?? null
    },
    clear() {
      entries.clear()
      for(const group of groups)used.set(group,0)
      if (timer != null) cancel(timer)
      timer = null;timerAt=Infinity
    },
    stats() {
      prune()
      return { entries: entries.size, bytes: [...used.values()].reduce((sum,bytes)=>sum+bytes,0), maxBytes,
        groups: Object.fromEntries(used) }
    },
  }
  return cache
}

export function releaseWarmCacheWhenHidden(cache) {
  if (typeof document === 'undefined') return
  document.addEventListener('visibilitychange', () => { if (document.hidden) cache.clear() })
  window.addEventListener('pagehide', () => cache.clear())
}
