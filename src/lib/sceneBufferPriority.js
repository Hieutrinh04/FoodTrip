/** Rank CPU-only batches around the authored arrival point. Geometry is still
 * drawn in full; this changes only which disposed payloads fit the warm cache. */
export function sceneBufferPriority(sphere, origin, scenery = false) {
  if (!origin || !sphere) return 0
  const distance = Math.max(0, Math.hypot(sphere.center.x - origin.x, sphere.center.z - origin.z) - sphere.radius)
  const tier = distance <= 24 ? 3 : distance <= 48 ? 2 : 1
  return tier * 100 + (scenery ? 0 : 10)
}
