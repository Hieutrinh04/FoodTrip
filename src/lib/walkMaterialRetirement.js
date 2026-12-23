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
    detachPayloads(renderer = null) {
      // Called only after a real world switch. Effect replay may reuse the
      // original materials, so retire()/close() alone must never strip maps.
      for (const material of held) {
        // The detached world is never rendered again. Program ownership lives
        // in the renderer until dispose(), independently of these JS payloads.
        // Drop old canvas/image references while preserving the compiled code.
        for(const key of Object.keys(material))if(material[key]?.isTexture)material[key]=null
        const detach=uniforms=>Object.fromEntries(Object.entries(uniforms).map(([key,uniform])=>[key,uniform?.value?.isTexture?{...uniform,value:null}:uniform]))
        if(material.uniforms)material.uniforms=detach(material.uniforms)
        // Three keeps refreshed texture uniforms separately from material.map.
        // Detach that outgoing-only dictionary too; do not remove properties
        // or touch programs, since those keep shader links alive for reuse.
        if(renderer?.properties?.has?.(material)) {
          const state=renderer.properties.get(material)
          if(state.uniforms)state.uniforms=detach(state.uniforms)
        }
      }
    },
    retire(materials) {
      flush() // Rapid switches never accumulate several outgoing worlds.
      for(const material of materials) {
        if(closed||!canHold())material.dispose()
        else {material.userData.retiredForScene=true;held.add(material)}
      }
    },
    flush,
    close() { closed = true; flush() },
    count() { return held.size },
  }
}
