import { createTravel } from './walkTour.js'

const key = (placeId) => `foodtrip.walk.tour.${placeId}`

/** Persist progress only; paths, camera, worker IDs and motion must be rebuilt. */
export function tourCheckpoint(value, scene) {
  if (!value || value.mode !== 'tour' || value.status === 'complete') return null
  const { stops, stopIndex, reached, skipped } = value
  const known = new Set(scene.spots.map((spot) => spot.id))
  if (!Array.isArray(stops) || !stops.length || stops.length > known.size || new Set(stops).size !== stops.length || stops.some((id) => !known.has(id))) return null
  if (!Number.isInteger(stopIndex) || stopIndex < 0 || stopIndex >= stops.length) return null
  if (![reached, skipped].every((ids) => Array.isArray(ids) && new Set(ids).size === ids.length)) return null
  if (reached.some((id) => !stops.slice(0, stopIndex + 1).includes(id)) || skipped.some((id) => !stops.slice(0, stopIndex).includes(id) || reached.includes(id))) return null
  if (stops.slice(0, stopIndex).some((id) => !reached.includes(id) && !skipped.includes(id))) return null
  return { version: 1, mode: 'tour', stops: [...stops], stopIndex, reached: [...reached], skipped: [...skipped] }
}

export function readTourProgress(placeId, scene, storage) {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage).getItem(key(placeId)))
    return value?.version === 1 ? tourCheckpoint(value, scene) : null
  } catch { return null }
}

export function saveTourProgress(placeId, travel, scene, storage) {
  const checkpoint = tourCheckpoint(travel, scene)
  try {
    const target = storage ?? globalThis.localStorage
    if (checkpoint) target.setItem(key(placeId), JSON.stringify(checkpoint))
    else target.removeItem(key(placeId))
  } catch { /* Tours remain usable when browser storage is unavailable. */ }
  return checkpoint
}

export function restoreTourProgress(checkpoint, scene) {
  const valid = tourCheckpoint(checkpoint, scene)
  return valid ? { ...createTravel(valid.stops, 'tour'), stopIndex: valid.stopIndex, reached: valid.reached, skipped: valid.skipped, status: 'paused' } : null
}
