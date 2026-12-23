const STORAGE_KEY = 'foodtrip.drafts.v1'
const TTL = 6 * 60 * 60 * 1000
const MAX_ENTRIES = 160
const MAX_BYTES = 1500000
const MAX_ENTRY_BYTES = 250000
const encode = value => JSON.stringify(value, (_, item) => item instanceof Set ? { $set: [...item] } : item)
const decode = text => JSON.parse(text, (_, item) => item && Object.keys(item).length === 1 && Array.isArray(item.$set) ? new Set(item.$set) : item)

/** Small, tab-scoped form drafts. No DOM trees, WebGL resources or auth tokens. */
export function createSessionDrafts({ storage, now = Date.now, schedule = setTimeout, cancel = clearTimeout } = {}) {
  let entries = new Map(), timer = null, revision = 0
  const listeners = new Set()
  try {
    const raw = storage?.getItem(STORAGE_KEY) ?? 'null'
    const saved = raw.length * 2 <= MAX_BYTES ? decode(raw) : null
    if (saved?.version === 1 && Array.isArray(saved.entries)) entries = new Map(saved.entries.filter(row => Array.isArray(row) && typeof row[0] === 'string' && row[1] && Number.isFinite(row[1].at)))
  } catch { /* Corrupt or unavailable storage starts with a clean draft. */ }
  const prune = () => {
    const time = now()
    for (const [key, entry] of entries) if (entry.at > time || time - entry.at >= TTL) entries.delete(key)
    while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value)
  }
  const notify = () => { revision++; for (const listener of listeners) listener() }
  const flush = () => {
    if (timer !== null) cancel(timer)
    timer = null
    prune()
    try {
      let text = encode({ version: 1, entries: [...entries] })
      while (text.length * 2 > MAX_BYTES && entries.size) {
        entries.delete(entries.keys().next().value)
        text = encode({ version: 1, entries: [...entries] })
      }
      storage?.setItem(STORAGE_KEY, text)
    } catch { /* In-memory drafts still survive navigation when storage is full/blocked. */ }
  }
  const queue = () => { if (timer === null) timer = schedule(flush, 150) }
  const api = {
    revision: () => revision,
    read(key) {
      // A field only needs its own expiry check, even when a whole form restores.
      const entry = entries.get(key)
      if (!entry) return undefined
      const age = now() - entry.at
      if (age >= 0 && age < TTL) return entry.value
      entries.delete(key)
      return undefined
    },
    entries(prefix = '') { prune(); return [...entries].filter(([key]) => key.startsWith(prefix)).map(([key, entry]) => [key, entry.value]) },
    removeKeys(keys) { for (const key of keys) entries.delete(key); flush(); notify() },
    write(key, value) {
      if (typeof key !== 'string' || key.length > 2048) return
      try { if (encode(value).length * 2 > MAX_ENTRY_BYTES) return } catch { return }
      entries.delete(key); entries.set(key, { at: now(), value })
      if (entries.size > MAX_ENTRIES) prune()
      queue(); notify()
    },
    removePrefix(prefix) {
      for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key)
      flush(); notify()
    },
    clear() { entries.clear(); flush(); notify() },
    flush,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  }
  prune()
  return api
}

let storage
try { storage = globalThis.sessionStorage } catch { /* Private browsing can block the getter. */ }
export const sessionDrafts = createSessionDrafts({ storage })
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', sessionDrafts.flush)
  document.addEventListener('visibilitychange', () => { if (document.hidden) sessionDrafts.flush() })
}

export function matchesDraft(value, initial) {
  if (value === undefined) return false
  if (initial === null) return value === null || typeof value === 'string' || typeof value === 'object' || typeof value === 'number'
  if (initial instanceof Set) return value instanceof Set
  if (Array.isArray(initial)) return Array.isArray(value)
  if (typeof initial === 'number') return Number.isFinite(value)
  if (initial && typeof initial === 'object') return value && !Array.isArray(value) && typeof value === 'object' && Object.keys(initial).every(key => matchesDraft(value[key], initial[key]))
  return typeof value === typeof initial
}

export const draftPrefix = (owner, name) => `${owner ?? 'guest'}/${name}`
export function queryDraftKey(params) {
  const query = new URLSearchParams(params)
  query.delete('type'); query.sort()
  return query.toString() || 'default'
}
export const clearPageDraft = (owner, name) => sessionDrafts.removePrefix(`${draftPrefix(owner, name)}:`)
