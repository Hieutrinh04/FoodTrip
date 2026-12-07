// The 3D explorer's travel passport: a stamp for each landmark the visitor has
// opened, kept in this browser. Pure helpers, so they can be tested.

export const PASSPORT_KEY = 'ft-passport-v1'

/** The landmark ids stamped so far, in the order they were stamped; [] when nothing or unreadable. */
export function readStamps(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage?.getItem(PASSPORT_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []
  } catch { return [] }
}

/** Adds a stamp; returns { stamps, isNew, complete } where complete turns true on the last missing one. */
export function addStamp(id, allIds, storage = globalThis.localStorage) {
  const stamps = readStamps(storage)
  if (!allIds.includes(id) || stamps.includes(id)) return { stamps, isNew: false, complete: false }
  const next = [...stamps, id]
  try { storage?.setItem(PASSPORT_KEY, JSON.stringify(next)) } catch { /* Storage is optional: the stamp lasts for this visit. */ }
  return { stamps: next, isNew: true, complete: allIds.every((x) => next.includes(x)) }
}

/** People reading the same landmark: { total, byLandmark } from presence entries ({ landmark }). */
export function countPresence(state) {
  const byLandmark = {}
  let total = 0
  for (const metas of Object.values(state ?? {})) {
    const meta = metas?.[0]
    if (!meta) continue
    total += 1
    if (meta.landmark) byLandmark[meta.landmark] = (byLandmark[meta.landmark] ?? 0) + 1
  }
  return { total, byLandmark }
}

const AVATAR_COLOURS = ['#e8532f', '#2f8f6f', '#3d6bd1', '#c2509a', '#e2a93b', '#7a5cd6', '#1f9db5', '#d9792b']

/**
 * How this visitor appears to others: the name they chose for their account
 * (the given name, its last word, never the email), or "Lữ khách" with a number, and a colour.
 */
export function explorerIdentity(profileName, seed = Math.random()) {
  const first = String(profileName ?? '').trim().split(/\s+/).filter(Boolean).slice(-1)[0]
  const n = Math.floor(seed * 90) + 10
  return {
    name: first ? first.slice(0, 16) : null,
    fallback: { vi: `Lữ khách ${n}`, en: `Traveller ${n}` },
    color: AVATAR_COLOURS[Math.floor(seed * AVATAR_COLOURS.length) % AVATAR_COLOURS.length],
  }
}

/** Everyone in a presence state, as a flat list ({ key, landmark, name, color }), stable order. */
export function explorerList(state) {
  return Object.entries(state ?? {})
    .map(([key, metas]) => ({ key, ...(metas?.[0] ?? {}) }))
    .filter((p) => p.key)
    .sort((a, b) => a.key.localeCompare(b.key))
}

export const REACTIONS = ['❤️', '😋', '👏', '😍', '🤩']
