import { BoxGeometry, CylinderGeometry } from 'three'

// Fixed-size source set, not a cache of every dimension encountered. Static
// batching bakes the transforms; source arrays remain reusable after GPU disposal.
export const WALK_BLOCK = new BoxGeometry(1, 1, 1)
export const WALK_COLUMN = new CylinderGeometry(1, 1.1, 1, 10)
export const WALK_COLUMN_BASE = new CylinderGeometry(1.7, 1.8, 1, 10)
