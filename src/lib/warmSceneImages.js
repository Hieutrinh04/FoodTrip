import { createWarmSceneCache, releaseWarmCacheWhenHidden } from './warmSceneCache.js'
import {walkWarmBudget} from './walkWarmBudget.js'

// The budget estimates RGBA pixel data, not total browser/native memory.
export function createWarmSceneImages({ maxBytes = 4 * 1024 * 1024, ...options } = {}) {
  const cache = createWarmSceneCache({ maxBytes, groups: ['surface', 'facade'],
    sizeOf: (images) => images.reduce((sum, image) => sum + image.width * image.height * 4, 0), ...options })
  const stats = cache.stats
  cache.stats = () => { const { groups, ...rest } = stats(); return { ...rest, surfaceBytes: groups.surface, facadeBytes: groups.facade } }
  return cache
}
const budget=walkWarmBudget(typeof navigator==='undefined'?{}:navigator)
export const warmSceneImages = createWarmSceneImages({ maxBytes:budget.images,ttl:budget.ttl,canStore: () => typeof document === 'undefined' || !document.hidden })
releaseWarmCacheWhenHidden(warmSceneImages)
