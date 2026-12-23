import { useContext, useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { orbitBatch } from '../../lib/orbitGeometry.js'
import * as THREE from 'three'
import { texture } from './kit.jsx'
import { mergeStaticGeometry, restoreStaticGeometry, staticGeometryBuffers } from '../../lib/staticGeometry.js'
import { sceneryMaterial } from '../../lib/sceneryMaterial.js'
import { SceneCacheContext, SurfaceDetailContext } from './SurfaceDetailContext.js'
import { warmSceneBuffers } from '../../lib/warmSceneBuffers.js'
import {compactWalkTiles,staticMaterialKey,parkBakedLeaf,parkBakedBranches} from '../../lib/staticBatchPolicy.js'
import { sceneBufferPriority } from '../../lib/sceneBufferPriority.js'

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

/** Animated geometry and custom shaders retain their own draw path. */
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
function cellOf(mesh, size) {
  const g = mesh.geometry
  if (!g.boundingSphere) g.computeBoundingSphere()
  _sphere.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld)
  if (_sphere.radius > size) return 'big'
  return `${Math.floor(_sphere.center.x / size)},${Math.floor(_sphere.center.z / size)}`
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
function batchStatic(root, orbit, detail = false, scenery = false, cachePrefix = null, economical = false, cacheOrigin = null) {
  root.updateWorldMatrix(true, true)
  const toBatch = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const buckets = new Map()
  const compact = economical
  const visit = (obj, isRoot) => {
    if (!isRoot && (obj.userData.dynamic || obj.userData.batch || obj.userData.merged)) return
    if (!obj.visible) return
    if (canMerge(obj)) {
      const shader = staticMaterialKey(obj.material, obj, scenery || (economical && !obj.material.map), !compact)
      const key = `${shader}|${cellOf(obj, scenery && economical ? CELL * 2 : CELL)}`
      if (!buckets.has(key)) buckets.set(key, { key: shader, material: obj.material, mesh: obj, parts: [] })
      buckets.get(key).parts.push(obj)
    }
    for (const child of obj.children) visit(child, false)
  }
  visit(root, true)

  const added = [], hidden = [], owned = []
  let slot = 0
  const tiles = compact ? compactWalkTiles(buckets.values()) : buckets.values()
  for (const { material, mesh, parts } of tiles) {
    const partSlot = slot++
    if (parts.length < 2 && !scenery && !(detail && wantsDetail(material))) continue
    const vertices = parts.reduce((sum, part) => sum + part.geometry.attributes.position.count, 0)
    const indices = parts.reduce((sum, part) => sum + (part.geometry.index?.count ?? part.geometry.attributes.position.count), 0)
    const normalFormat = scenery ? 'snorm16' : 'float32'
    const warmKey = cachePrefix ? `${cachePrefix}/${normalFormat}/${partSlot}/${parts.length}/${vertices}/${indices}` : null
    const cached = warmKey ? warmSceneBuffers.take(warmKey) : null
    const merged = cached ? restoreStaticGeometry(cached) : mergeStaticGeometry(parts, toBatch, { compactNormals: scenery })
    if (!merged.boundingSphere) merged.computeBoundingSphere()
    // Keep mapped foreground architecture on its original shader: painted
    // floors/roofs retain their highlights and need no extra shader variant.
    const m = scenery || (economical && !material.map) ? sceneryMaterial(material) : material.clone()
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
    out.userData.warmPriority = sceneBufferPriority(merged.boundingSphere.clone().applyMatrix4(root.matrixWorld), cacheOrigin, scenery)
    // Fill the large base plane last, so nearer opaque objects reject covered pixels.
    if (merged.boundingSphere.radius > 200 && mesh.geometry.type === 'CircleGeometry') out.renderOrder = 3
    out.matrixAutoUpdate = false
    root.add(out)
    added.push(out)
    if (economical) orbit.items.push(orbitBatch(out,parts))
    for (const p of parts) hidden.push(parkBakedLeaf(p))
  }
  const resumeBranches = parkBakedBranches(root)
  return () => {
    resumeBranches()
    for (const lod of orbit.items) lod.dispose()
    orbit.items.length = 0
    orbit.active = false
    for (const out of added) {
      root.remove(out); out.geometry.dispose(); if (!out.material.userData.retiredForScene) out.material.dispose()
      if (out.userData.warmKey) warmSceneBuffers.put(out.userData.warmKey, staticGeometryBuffers(out.geometry), 'geometry', out.userData.warmPriority)
    }
    for (const restore of hidden) restore()
    for (const t of owned) t.dispose()
  }
}

/** A group whose static contents are drawn as a handful of merged meshes. */
export default function StaticBatch({ children, own = false, detail = false, scenery = false, cacheKey = null, cacheOrigin = null, ...rest }) {
  const group = useRef(null)
  const orbit = useRef({active: false, items: []})
  useFrame(({camera}) => {
    const active = Boolean(camera.userData.distantOrbit)
    const state = orbit.current
    if (active === state.active) return
    state.active = active
    for (const lod of state.items) lod.set(active)
  })
  const surfaceDetail = useContext(SurfaceDetailContext)
  const scope = useContext(SceneCacheContext)
  const economical = !surfaceDetail
  const prefix = scope && cacheKey ? `${scope}/${cacheKey}/${detail}/${scenery}/${economical}` : null
  useLayoutEffect(() => batchStatic(group.current, orbit.current, detail, scenery, prefix, economical, cacheOrigin), [detail, scenery, surfaceDetail, prefix, economical, cacheOrigin])
  return <group ref={group} userData={own ? { batch: true } : undefined} {...rest}>{children}</group>
}
