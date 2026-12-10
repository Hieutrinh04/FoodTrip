import * as THREE from 'three'

const materials = new Map()
export function characterMaterial(color) {
  if (!materials.has(color)) {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.86 })
    material.userData.sharedWalkMaterial = true
    materials.set(color, material)
  }
  return materials.get(color)
}
export function disposeCharacterMaterials() {
  for (const material of materials.values()) material.dispose()
  materials.clear()
}
