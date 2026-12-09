import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { texture } from './kit.jsx'

/*
 * Draw calls, not triangles, are what made the walkable scenes slow: every
 * little box, post and lantern was its own mesh, well over a thousand draws a
 * frame (twice that with the sun's shadow pass). StaticBatch bakes everything
 * that never moves into a few merged meshes, one per kind of material, with
 * each part's colour kept as a vertex colour — the way hand-built WebGL scenes
 * stay fast. What does move or change opts out:
 *   userData.dynamic   moving or animated (people, traffic, boats, flags…): left as it is
 *   userData.batch     its own batch (a roof that is lifted off when one walks in)
 * The originals stay mounted but hidden, so React keeps owning them; remount
 * the batch (a `key`) when what it holds changes, e.g. the light/dark theme.
 */

const MERGEABLE = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshBasicMaterial', 'MeshPhongMaterial'])

/** What has to match for two parts to share one draw: everything about the material but its colour, and how it meets the light. */
function materialKey(m, mesh) {
  const e = m.emissive ? m.emissive.getHexString() : ''
  return [m.type, m.map?.source.uuid ?? '', m.bumpMap?.source.uuid ?? '', m.bumpScale ?? '', m.normalMap?.uuid ?? '', m.roughnessMap?.uuid ?? '', e, m.emissiveIntensity ?? '', m.roughness ?? '', m.metalness ?? '',
    m.transparent ? m.opacity : 1, m.side, m.flatShading ? 1 : 0, m.alphaTest, m.depthWrite ? 1 : 0, m.toneMapped ? 1 : 0, m.fog ? 1 : 0, m.envMapIntensity ?? '',
    mesh.castShadow ? 1 : 0, mesh.receiveShadow ? 1 : 0].join('|')
}

function canMerge(obj) {
  if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh || obj.morphTargetInfluences) return false
  if (Array.isArray(obj.material) || !obj.material || !MERGEABLE.has(obj.material.type) || obj.material.isDerivedMaterial || obj.material.vertexColors) return false
  if (obj.material.onBeforeCompile && obj.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false
  const g = obj.geometry
  return Boolean(g?.isBufferGeometry && g.attributes.position && !g.morphAttributes?.position && g.drawRange.count === Infinity)
}

// Batches are split into square tiles of the ground, so what is behind the camera
// (or outside the sun's shadow box) is still skipped; huge parts get a tile of their own kind.
const CELL = 24
const _sphere = new THREE.Sphere()
function cellOf(mesh) {
  const g = mesh.geometry
  if (!g.boundingSphere) g.computeBoundingSphere()
  _sphere.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld)
  if (_sphere.radius > CELL) return 'big'
  return `${Math.floor(_sphere.center.x / CELL)},${Math.floor(_sphere.center.z / CELL)}`
}

/** One part, baked: its shape moved into the batch's space, as plain triangles with normals, uvs and its colour. */
function bake(mesh, toBatch) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
  if (!g.attributes.normal) g.computeVertexNormals()
  const n = g.attributes.position.count
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
  // A texture's repeat goes into the uvs, so parts sharing an image share a draw whatever their repeat.
  const map = mesh.material.map
  if (map) {
    map.updateMatrix()
    const uv = g.attributes.uv
    const v = new THREE.Vector3()
    for (let i = 0; i < uv.count; i++) { v.set(uv.getX(i), uv.getY(i), 1).applyMatrix3(map.matrix); uv.setXY(i, v.x, v.y) }
  }
  const matrix = new THREE.Matrix4().multiplyMatrices(toBatch, mesh.matrixWorld)
  g.applyMatrix4(matrix)
  const c = mesh.material.color ?? new THREE.Color(1, 1, 1)
  const colours = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { colours[i * 3] = c.r; colours[i * 3 + 1] = c.g; colours[i * 3 + 2] = c.b }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  g.groups = []
  return g
}

// How many world units one repeat of the weathering texture covers.
const DETAIL_SIZE = 5

/** Whether a merged, untextured surface should be weathered: matte, opaque, not glowing. */
function wantsDetail(m) {
  return m.type === 'MeshStandardMaterial' && !m.map && !m.transparent && (m.roughness ?? 1) >= 0.45 && (m.metalness ?? 0) < 0.5 && !(m.emissive && m.emissive.getHex() !== 0)
}

/** Box-projected uvs from batch-space positions: each face takes the texture across the two axes it spans, at a constant scale. */
function worldUvs(geometry) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    const x = p.getX(i) / DETAIL_SIZE, y = p.getY(i) / DETAIL_SIZE, z = p.getZ(i) / DETAIL_SIZE
    if (ay >= ax && ay >= az) uv.setXY(i, x, z)
    else if (ax >= az) uv.setXY(i, z, -y)
    else uv.setXY(i, x, -y)
  }
  uv.needsUpdate = true
}

/** Merge the static parts under `root` (not crossing into dynamic or separately batched groups); returns an undo. */
function batchStatic(root, detail = false) {
  root.updateWorldMatrix(true, true)
  const toBatch = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const buckets = new Map()
  const visit = (obj, isRoot) => {
    if (!isRoot && (obj.userData.dynamic || obj.userData.batch || obj.userData.merged)) return
    if (!obj.visible) return
    if (canMerge(obj)) {
      const key = `${materialKey(obj.material, obj)}|${cellOf(obj)}`
      if (!buckets.has(key)) buckets.set(key, { material: obj.material, mesh: obj, parts: [] })
      buckets.get(key).parts.push(obj)
    }
    for (const child of obj.children) visit(child, false)
  }
  visit(root, true)

  const added = [], hidden = [], owned = []
  for (const { material, mesh, parts } of buckets.values()) {
    if (parts.length < 2 && !(detail && wantsDetail(material))) continue
    const merged = mergeGeometries(parts.map((p) => bake(p, toBatch)), false)
    if (!merged) continue
    merged.computeBoundingSphere()
    const m = material.clone()
    m.vertexColors = true
    m.color = new THREE.Color(1, 1, 1)
    if (detail && wantsDetail(material)) {
      const weathered = texture('weathered')
      if (weathered) { worldUvs(merged); m.map = weathered.map; m.bumpMap = weathered.bump; m.bumpScale = 0.025 }
    }
    else for (const slot of ['map', 'bumpMap']) {
      if (!m[slot]) continue
      const t = m[slot].clone()
      t.repeat.set(1, 1); t.offset.set(0, 0); t.rotation = 0; t.needsUpdate = true
      m[slot] = t
      owned.push(t)
    }
    const out = new THREE.Mesh(merged, m)
    out.castShadow = mesh.castShadow
    out.receiveShadow = mesh.receiveShadow
    out.userData.merged = true
    out.matrixAutoUpdate = false
    root.add(out)
    added.push(out)
    for (const p of parts) { p.visible = false; hidden.push(p) }
  }
  return () => {
    for (const out of added) { root.remove(out); out.geometry.dispose(); out.material.dispose() }
    for (const p of hidden) p.visible = true
    for (const t of owned) t.dispose()
  }
}

/** A group whose static contents are drawn as a handful of merged meshes. */
export default function StaticBatch({ children, own = false, detail = false, ...rest }) {
  const group = useRef(null)
  useLayoutEffect(() => batchStatic(group.current, detail), [detail])
  return <group ref={group} userData={own ? { batch: true } : undefined} {...rest}>{children}</group>
}
