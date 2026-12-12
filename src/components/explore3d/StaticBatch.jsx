import { useContext, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { texture } from './kit.jsx'
import { mergeStaticGeometry, restoreStaticGeometry, staticGeometryBuffers } from '../../lib/staticGeometry.js'
import { sceneryMaterial } from '../../lib/sceneryMaterial.js'
import { SceneCacheContext, SurfaceDetailContext } from './SurfaceDetailContext.js'
import { warmSceneBuffers } from '../../lib/warmSceneBuffers.js'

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
function batchStatic(root, detail = false, scenery = false, cachePrefix = null) {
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
  let slot = 0
  for (const { material, mesh, parts } of buckets.values()) {
    const partSlot = slot++
    if (parts.length < 2 && !scenery && !(detail && wantsDetail(material))) continue
    const vertices = parts.reduce((sum, part) => sum + part.geometry.attributes.position.count, 0)
    const indices = parts.reduce((sum, part) => sum + (part.geometry.index?.count ?? part.geometry.attributes.position.count), 0)
    const warmKey = cachePrefix ? `${cachePrefix}/${partSlot}/${parts.length}/${vertices}/${indices}` : null
    const cached = warmKey ? warmSceneBuffers.take(warmKey) : null
    const merged = cached ? restoreStaticGeometry(cached) : mergeStaticGeometry(parts, toBatch)
    if (!merged.boundingSphere) merged.computeBoundingSphere()
    const m = scenery ? sceneryMaterial(material) : material.clone()
    delete m.userData.sharedWalkMaterial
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
    out.userData.warmKey = warmKey
    out.userData.warmHit = Boolean(cached)
    out.matrixAutoUpdate = false
    root.add(out)
    added.push(out)
    for (const p of parts) { p.visible = false; hidden.push(p) }
  }
  return () => {
    for (const out of added) {
      root.remove(out); out.geometry.dispose(); if (!out.material.userData.retiredForScene) out.material.dispose()
      if (out.userData.warmKey) warmSceneBuffers.put(out.userData.warmKey, staticGeometryBuffers(out.geometry), 'geometry')
    }
    for (const p of hidden) p.visible = true
    for (const t of owned) t.dispose()
  }
}

/** A group whose static contents are drawn as a handful of merged meshes. */
export default function StaticBatch({ children, own = false, detail = false, scenery = false, cacheKey = null, ...rest }) {
  const group = useRef(null)
  const surfaceDetail = useContext(SurfaceDetailContext)
  const scope = useContext(SceneCacheContext)
  const prefix = scope && cacheKey ? `${scope}/${cacheKey}/${detail}/${scenery}` : null
  useLayoutEffect(() => batchStatic(group.current, detail, scenery, prefix), [detail, scenery, surfaceDetail, prefix])
  return <group ref={group} userData={own ? { batch: true } : undefined} {...rest}>{children}</group>
}
