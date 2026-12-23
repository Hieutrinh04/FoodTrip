import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, MeshStandardMaterial } from 'three'
import { createRoofGroup } from '../src/lib/roofGroup.js'
import { WALK_BLOCK, WALK_ROOF_CURL, WALK_ROOF_FINIAL } from '../src/lib/walkPrimitiveGeometry.js'

test('native roofs preserve material ranges, dimensions, eaves and ornament placement in both profiles', () => {
  const geometry = new BufferGeometry(), materials = Object.fromEntries(['paint', 'soffit', 'edge', 'ridge', 'curl', 'finial'].map(key => [key, new MeshStandardMaterial()]))
  for (const split of [false, true]) for (const gable of [false, true]) for (const ridge of [false, true]) {
    const shape = split ? { surfaces: [geometry, geometry] } : { shell: geometry }
    const root = createRoofGroup({ shape, edging: geometry, materials, width: 6, height: 2, ridge, gable })
    const faces = split ? 2 : 1, ornaments = ridge ? gable ? 3 : 1 : 0
    assert.equal(root.children.length, faces + 1 + ornaments)
    if (split) { assert.equal(root.children[0].material, materials.paint); assert.equal(root.children[1].material, materials.soffit) }
    else assert.deepEqual(root.children[0].material, [materials.paint, materials.soffit])
    assert.equal(root.children[faces].material, materials.edge)
    for (const mesh of root.children.slice(0, faces + 1)) { assert.equal(mesh.castShadow, true); assert.equal(mesh.receiveShadow, true) }
    if (ridge && gable) {
      const [block, left, right] = root.children.slice(faces + 1)
      assert.equal(block.geometry, WALK_BLOCK); assert.deepEqual(block.scale.toArray(), [6 * .86, .2, .2])
      assert.equal(block.position.y, 2 * .98 + 2 * .1 / 2)
      for (const [mesh, side] of [[left, -1], [right, 1]]) {
        assert.equal(mesh.geometry, WALK_ROOF_CURL); assert.equal(mesh.material, materials.curl)
        assert.deepEqual(mesh.position.toArray(), [side * 6 * .43, 2 * 1.12, 0])
        assert.deepEqual(mesh.scale.toArray(), [2, 2, 2]); assert.equal(mesh.rotation.z, side * -.6)
        assert.equal(mesh.castShadow, true); assert.equal(mesh.receiveShadow, false)
      }
    } else if (ridge) {
      const tip = root.children.at(-1)
      assert.equal(tip.geometry, WALK_ROOF_FINIAL); assert.equal(tip.material, materials.finial)
      assert.equal(tip.position.y, 2 * 1.06); assert.deepEqual(tip.scale.toArray(), [2, 2, 2])
    }
  }
  geometry.dispose(); Object.values(materials).forEach(material => material.dispose())
})
