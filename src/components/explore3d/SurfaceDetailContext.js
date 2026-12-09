import { createContext } from 'react'

// Keep painted colour maps on small GPUs; relief is reserved for the full profile.
export const SurfaceDetailContext = createContext(true)
