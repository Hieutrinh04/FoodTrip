import { Group, Mesh } from 'three'
import { WALK_BLOCK, WALK_ROOF_CURL, WALK_ROOF_FINIAL } from './walkPrimitiveGeometry.js'

/** Same static roof graph, built without a React host node for every part.
 * Geometry/material ownership stays with CurvedRoof and world disposal. */
export function createRoofGroup({ shape, edging, materials, width, height, ridge, gable }) {
  const group = new Group()
  const add = (geometry, material, receive = true) => {
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = true; mesh.receiveShadow = receive
    group.add(mesh)
    return mesh
  }
  if (shape.surfaces) {
    add(shape.surfaces[0], materials.paint); add(shape.surfaces[1], materials.soffit)
  } else add(shape.shell, [materials.paint, materials.soffit])
  add(edging, materials.edge)
  if (ridge && gable) {
    const block = add(WALK_BLOCK, materials.ridge)
    block.scale.set(width * .86, height * .1, height * .1)
    block.position.y = height * .98 + height * .1 / 2
    for (const side of [-1, 1]) {
      const curl = add(WALK_ROOF_CURL, materials.curl, false)
      curl.position.set(side * width * .43, height * 1.12, 0)
      curl.rotation.z = side * -.6; curl.scale.setScalar(height)
    }
  } else if (ridge) {
    const finial = add(WALK_ROOF_FINIAL, materials.finial, false)
    finial.position.y = height * 1.06; finial.scale.setScalar(height)
  }
  return group
}
