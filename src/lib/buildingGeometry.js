import * as THREE from 'three'

/** Four walls use one facade draw, rather than repeating it for every box face. */
export function buildingShellGeometry() {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const split = (caps) => {
    const geometry = box.clone(), indices = []
    for (const group of box.groups) {
      if ([2, 3].includes(group.materialIndex) !== caps) continue
      for (let i = group.start; i < group.start + group.count; i++) indices.push(box.index.getX(i))
    }
    geometry.setIndex(indices); geometry.clearGroups()
    return geometry
  }
  const result = { walls: split(false), caps: split(true) }
  box.dispose()
  return result
}
