import { createContext } from 'react'

/** The roof lifted off right now (a ref holding a roof name, or null): set by the visitor's room, read by each <Roof>. */
export const RoofContext = createContext({ current: null })
