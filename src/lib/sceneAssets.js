/** Shared assets survive overlapping canvases and React's effect replay, then
 * release their CPU/GPU resources once the last 3D scene has actually left. */
export function createSceneAssetPool(schedule = (callback) => setTimeout(callback, 100), cancel = clearTimeout) {
  const owners = new Set(), cleanups = new Set()
  let pending = null
  return {
    register(cleanup) { cleanups.add(cleanup); return () => cleanups.delete(cleanup) },
    flushUnused() {
      if (owners.size) return false
      if (pending != null) { cancel(pending); pending = null }
      for (const cleanup of cleanups) cleanup()
      return true
    },
    retain() {
      if (pending != null) { cancel(pending); pending = null }
      const owner = {}; owners.add(owner)
      return () => {
        if (!owners.delete(owner) || owners.size) return
        pending = schedule(() => {
          pending = null
          if (!owners.size) for (const cleanup of cleanups) cleanup()
        })
      }
    },
    status() { return { owners: owners.size, pending: pending != null } },
  }
}

export const sceneAssets = createSceneAssetPool()
