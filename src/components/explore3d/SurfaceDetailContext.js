import { createContext } from 'react'

// Keep painted colour maps on small GPUs; relief is reserved for the full profile.
export const SurfaceDetailContext = createContext(true)

// Only the distant surroundings use this budget; walkable architecture and
// garden furniture keep their full silhouettes even on the smooth profile.
export const SceneryDetailContext = createContext(true)

// Opt-in namespace for immutable walk scenery; moving actors never use it.
export const SceneCacheContext = createContext(null)
