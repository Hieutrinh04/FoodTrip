import { BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three'
import { sceneAssets } from './sceneAssets.js'

// Fixed-size source set, not a cache of every dimension encountered. Static
// batching bakes the transforms; source arrays remain reusable after GPU disposal.
export const WALK_BLOCK = new BoxGeometry(1, 1, 1)
export const WALK_COLUMN = new CylinderGeometry(1, 1.1, 1, 10)
export const WALK_COLUMN_BASE = new CylinderGeometry(1.7, 1.8, 1, 10)
export const WALK_ROOF_CURL = new TorusGeometry(.13, .035, 6, 12, Math.PI * 1.2)
export const WALK_ROOF_FINIAL = new SphereGeometry(.1, 12, 10)

// Release renderer listeners/GPU buffers once no 3D Canvas borrows these units.
// Typed arrays remain reusable, as for the existing block/column sources.
sceneAssets.register(() => {
  for (const geometry of [WALK_BLOCK, WALK_COLUMN, WALK_COLUMN_BASE, WALK_ROOF_CURL, WALK_ROOF_FINIAL]) geometry.dispose()
})
