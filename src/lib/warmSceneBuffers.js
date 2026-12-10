import { createWarmSceneCache, releaseWarmCacheWhenHidden } from './warmSceneCache.js'

// Plain typed arrays only; no BufferGeometry, mesh, material or renderer objects.
export function createWarmSceneBuffers({ maxBytes = 4 * 1024 * 1024, ...options } = {}) {
  return createWarmSceneCache({ maxBytes, groups: ['geometry'],
    sizeOf: (buffers) => Object.values(buffers.attributes).reduce((sum, attribute) => sum + attribute.array.byteLength, buffers.index?.byteLength ?? 0), ...options })
}
export const warmSceneBuffers = createWarmSceneBuffers({ canStore: () => typeof document === 'undefined' || !document.hidden })
releaseWarmCacheWhenHidden(warmSceneBuffers)
