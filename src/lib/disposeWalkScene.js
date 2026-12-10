/** Release a detached world's resources while its Canvas remains in use.
 * Shared environment lighting belongs to the Canvas and is excluded. */
export function disposeWalkScene(root, protectedTextures = [], retireMaterials = null) {
  const geometries = new Set(), textures = new Set(), materials = new Set(), instances = new Set(), shadows = new Set(), protectedSet = new Set(protectedTextures)
  root?.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry)
    if (object.isInstancedMesh) instances.add(object)
    if (object.shadow?.dispose) shadows.add(object.shadow)
    const attached = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of attached) {
      if (!material || materials.has(material)) continue
      materials.add(material)
      for (const value of Object.values(material)) if (value?.isTexture && !protectedSet.has(value)) textures.add(value)
      for (const uniform of Object.values(material.uniforms ?? {})) if (uniform.value?.isTexture && !protectedSet.has(uniform.value)) textures.add(uniform.value)
    }
  })
  for (const geometry of geometries) geometry.dispose()
  for (const mesh of instances) mesh.dispose()
  for (const shadow of shadows) shadow.dispose()
  for (const texture of textures) texture.dispose()
  const owned = [...materials].filter((material) => !material.userData.sharedWalkMaterial)
  if (retireMaterials) retireMaterials(owned)
  else for (const material of owned) material.dispose()
}
