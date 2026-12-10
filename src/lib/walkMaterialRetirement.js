/** Retain only one outgoing world's materials until the incoming frame has
 * linked its shaders. No meshes, geometry or live image GPU buffers are held. */
export function createWalkMaterialRetirement({ canHold = () => true } = {}) {
  const held = new Set()
  let closed = false
  const flush = () => {
    for (const material of held) { delete material.userData.retiredForScene; material.dispose() }
    held.clear()
  }
  return {
    open() { closed = false },
    retire(materials) {
      flush() // Rapid switches never accumulate several outgoing worlds.
      for (const material of materials) {
        if (closed || !canHold()) material.dispose()
        else { material.userData.retiredForScene = true; held.add(material) }
      }
    },
    flush,
    close() { closed = true; flush() },
    count() { return held.size },
  }
}
