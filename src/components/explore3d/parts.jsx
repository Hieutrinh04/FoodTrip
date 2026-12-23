/* oxlint-disable react/only-export-components -- shared 3D parts (materials, people, vehicles, furniture) used together */
import { Fragment, startTransition, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { CurvedRoof, Lantern, PAL, Painted, Tree } from './kit.jsx'
import StaticBatch from './StaticBatch.jsx'
import MovingBatch from './MovingBatch.jsx'
import { seeded, pick, around } from '../../lib/walkLandscapeLayout.js'
export { seeded, pick, around }
import { mountainGeometry } from '../../lib/landmarkGeometry.js'
import { Cabinet, GardenBench, PottedPlant, TeaTable, Vessel } from './RoomFurnishings.jsx'
import CharacterRig from './CharacterRig.jsx'
import { sampleWalkRoute, turnTowards } from '../../lib/walkAnimation.js'
import { foliageCrownGeometry } from '../../lib/walkSceneryGeometry.js'
import { characterDetail } from '../../lib/staticGeometry.js'
import { SceneCacheContext, SceneryDetailContext, SurfaceDetailContext, WalkDetailQueueContext } from './SurfaceDetailContext.js'
import { buildingShellGeometry } from '../../lib/buildingGeometry.js'
import { sceneAssets } from '../../lib/sceneAssets.js'
import { walkFacadeAtlas } from '../../lib/walkFacadeAtlas.js'
import { createFacadeImages } from '../../lib/facadeImages.js'
import { warmSceneImages } from '../../lib/warmSceneImages.js'

/** Marks a group that moves, so StaticBatch leaves it out of the merged scenery. */
export const DYNAMIC = Object.freeze({ dynamic: true })

/*
 * The parts the walkable scenes are built from, in world units (a visitor is
 * about 1.3 tall): cached materials and shared geometries, painted façades,
 * houses, trees, people who walk about, traffic, boats and courtyard furniture.
 */

// ── Shared parts ────────────────────────────────────────────────────────────

export const MATS = new Map()
export function mat(color, extra) {
  const key = extra ? `${color}|${JSON.stringify(extra)}` : color
  if (!MATS.has(key)) MATS.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra }))
  return MATS.get(key)
}
export const glowMat = (color, on) => mat(color, { emissive: color, emissiveIntensity: on ? 1.6 : 0.35 })

export const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0) // base on y = 0
const BUILDING = buildingShellGeometry()
export const CYL = new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0)
export const CONE = new THREE.ConeGeometry(1, 1, 12).translate(0, 0.5, 0)
export const CONE7 = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0)
export const BALL = new THREE.IcosahedronGeometry(1, 1)
export const SPHERE = new THREE.SphereGeometry(1, 16, 12)
export const HULL = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
export const WHEEL = new THREE.TorusGeometry(1, 0.28, 8, 16).rotateY(Math.PI / 2)
export const CAPSULE = new THREE.CapsuleGeometry(1, 1.5, 4, 10)
export const TAPER = new THREE.CylinderGeometry(2.6, 4.4, 52, 16).translate(0, 26, 0)
const FOLIAGE = foliageCrownGeometry()
const FOLIAGE_LIGHT = foliageCrownGeometry(1)

export function Box({ at = [0, 0, 0], size, color, m, rot = 0, shadow = false }) {
  return <mesh geometry={BOX} material={m ?? mat(color)} position={at} scale={size} rotation={[0, rot, 0]} castShadow={shadow} receiveShadow={shadow} />
}
export function Cyl({ at = [0, 0, 0], r, h, color, m, top, shadow = false }) {
  return <mesh geometry={top ? CONE : CYL} material={m ?? mat(color)} position={at} scale={[r, h, r]} castShadow={shadow} />
}
export function Ball({ at, r, color, m, shadow = false, flat }) {
  return <mesh geometry={flat ? BALL : SPHERE} material={m ?? mat(color, flat ? { flatShading: true } : undefined)} position={at} scale={Array.isArray(r) ? r : [r, r, r]} castShadow={shadow} />
}

// ── Painted façades ─────────────────────────────────────────────────────────

export const FACADES = new Map()
const facadeTexture = (canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
/** A façade texture (and a glow map of its lit windows), `floors` × `cols` windows. */
export function facade(wall, trim, floors, cols, style, dark = false) {
  const key = [wall, trim, floors, cols, style].join('|')
  if (FACADES.has(key)) return FACADES.get(key)
  if (typeof document === 'undefined') return {}
  const images = createFacadeImages([wall, trim, floors, cols, style], warmSceneImages.take(`facade:${key}`))
  images.prepare(dark)
  const map = facadeTexture(images.colour())
  let glow
  const out = {
    map,
    get glow() { return glow ??= facadeTexture(images.glow()) },
    release() {
      // Do not read the glow getter here: daytime worlds never allocate it.
      warmSceneImages.put(`facade:${key}`, images.snapshot(), 'facade')
      map.dispose(); glow?.dispose()
    },
  }
  FACADES.set(key, out)
  return out
}

export const FACADE_MATS = new Map()
const skyline = walkFacadeAtlas()
sceneAssets.register(() => {
  for (const material of MATS.values()) if (!material.userData.retiredForScene) material.dispose()
  for (const material of FACADE_MATS.values()) if (!material.userData.retiredForScene) material.dispose()
  for (const facade of FACADES.values()) facade.release()
  skyline.clear()
  MATS.clear(); FACADE_MATS.clear(); FACADES.clear()
})
export function facadeMat(wall, trim, floors, cols, style, dark, packed=false) {
  const key = [wall, trim, floors, cols, style, dark, packed].join('|')
  if (!FACADE_MATS.has(key)) {
    const painted = (packed ? skyline.tile : facade)(wall, trim, floors, cols, style, dark)
    FACADE_MATS.set(key, new THREE.MeshStandardMaterial({ map: painted.map, roughness: style === 'glass' ? 0.35 : 0.85, metalness: style === 'glass' ? 0.3 : 0, emissive: dark ? '#ffffff' : '#000000', emissiveMap: dark ? painted.glow : null, emissiveIntensity: dark ? 1.1 : 0 }))
  }
  return FACADE_MATS.get(key)
}

// ── Buildings ───────────────────────────────────────────────────────────────

export const STYLES = {
  hanoi: { walls: ['#e8cf8f', '#d9a46a', '#c9d3c1', '#e6b8a2', '#f0e2c0', '#e3c07a'], trims: ['#3f6f5c', '#2f5f7a', '#6b3a22'], w: [3, 4.2], h: [6, 11], roof: 'flat', look: 'balcony' },
  saigon: { walls: ['#f2e6d0', '#e9b8a0', '#cfe0d6', '#f0d27a', '#d6d0e6', '#e8e1d5'], trims: ['#2f6f9a', '#9c2f22', '#3f6f5c'], w: [3.6, 5], h: [7, 14], roof: 'flat', look: 'balcony' },
  hoian: { walls: ['#e9be4f', '#e8c35d', '#dfae45', '#e9cf7a'], trims: ['#3f6f5c', '#6b3a22', '#2f5f7a'], w: [4, 5.6], h: [3.4, 5.4], roof: 'tiles', look: 'wood' },
  hue: { walls: ['#ece0c0', '#e6d6b0', '#efe6cf'], trims: ['#6b3a22', '#3f6f5c'], w: [4.5, 6], h: [2.8, 3.4], roof: 'hip', look: 'wood' },
  coast: { walls: ['#e8f0f2', '#cfe3ea', '#f2e8d0', '#e9d3c8'], trims: ['#2f6f9a', '#3f8f86'], w: [4, 6], h: [3, 6.5], roof: 'flat', look: 'plain' },
}

/** A house of a town's own kind, front facing +z: tube house, shophouse, Hội An yellow house… */
// Stable clay colours, including older smoke-darkened tiles on the riverside.
const TILE_TINTS = ['#b2afb4','#d7d2c8','#b5cace','#edcfb7','#a39c9c','#d6ab94']
function usePackedFacade() {
  const scope = useContext(SceneCacheContext)
  const detailed = useContext(SceneryDetailContext)
  return !detailed && Boolean(scope)
}

export function House({ at, rot, w, d, h, wall, trim, style, look, dark, lanterns }) {
  const sceneryBudget = !useContext(SceneryDetailContext) && (style === STYLES.hoian || style === STYLES.hue)
  const floors = Math.max(1, Math.round(h / 2.6)), cols = Math.max(1, Math.round(w / 1.6))
  const face = facadeMat(wall, trim, floors, cols, look, dark, usePackedFacade())
  const roofTop = mat('#8d8a84')
  return (
    <group position={at} rotation={[0, rot, 0]}>
      <mesh geometry={BUILDING.walls} material={face} scale={[w, h, d]} receiveShadow />
      <mesh geometry={BUILDING.caps} material={roofTop} scale={[w, h, d]} receiveShadow />
      {style.roof === 'flat' && <>
        <Box at={[0, h, d / 2 - 0.1]} size={[w, 0.5, 0.2]} color={wall} />
        <Cyl at={[w * 0.25, h, -d * 0.2]} r={0.45} h={0.9} color="#c9ccd0" m={mat('#c9ccd0', { metalness: 0.7, roughness: 0.3 })} />
        <Box at={[-w * 0.25, h, 0]} size={[0.8, 0.5, 0.8]} color={PAL.leafDark} />
      </>}
      {style.roof === 'tiles' && <CurvedRoof sceneryBudget={sceneryBudget} width={w * 1.12} depth={d * 1.15} height={h * 0.32} lift={0.25} gable at={[0, h, 0]} color={TILE_TINTS[Math.floor(h * 19 + w * 7) % TILE_TINTS.length]} />}
      {style.roof === 'hip' && <CurvedRoof sceneryBudget={sceneryBudget} width={w * 1.15} depth={d * 1.15} height={1.4} lift={0.4} at={[0, h, 0]} color="#e8b4a0" />}
      {look === 'balcony' && h > 5 && <Box at={[0, 2.6, d / 2]} size={[w * 0.9, 0.12, 0.7]} color="#bdb5a8" />}
      {look !== 'glass' && <Box at={[0, 2.35, d / 2 + 0.35]} size={[w * 0.92, 0.1, 0.8]} color={trim} />}
      {lanterns && [-0.3, 0, 0.3].map((x, i) => <Lantern key={x} at={[x * w, 2.0, d / 2 + 0.55]} size={0.2} color={['#e4442b', '#f2b705', '#e86a2a'][i]} glow={dark ? 1.6 : 0.5} />)}
    </group>
  )
}

/** A ring (or arc) of houses facing the middle. */
export function HouseRing({ r, count, kind, dark, skip, seed = 3, from, to, lanterns = false }) {
  const style = STYLES[kind]
  const houses = useMemo(() => around(r, count, { skip, seed, from, to, jitter: 0.02 }).map((p) => {
    const w = style.w[0] + p.rand() * (style.w[1] - style.w[0]), h = style.h[0] + p.rand() * (style.h[1] - style.h[0])
    return { ...p, w, h, d: 5 + p.rand() * 2, wall: pick(p.rand, style.walls), trim: pick(p.rand, style.trims) }
  }), [r, count, skip, seed, from, to, style])
  return houses.map((p, i) => <House key={i} at={[p.x, 0, p.z]} rot={p.rot} w={p.w} d={p.d} h={p.h} wall={p.wall} trim={p.trim} style={style} look={style.look} dark={dark} lanterns={lanterns} />)
}

/** A straight row of houses: along x at `z` (fronts facing `facing`: +1 → +z), or along z at `x` (+1 → +x). */
export function HouseRow({ z, x, from, to, kind, facing = 1, dark, seed = 5, lanterns, gapAt }) {
  const style = STYLES[kind]
  const houses = useMemo(() => {
    const r = seeded(seed), out = []
    for (let x = from; x < to;) {
      const w = style.w[0] + r() * (style.w[1] - style.w[0])
      if (!gapAt || Math.abs(x + w / 2 - gapAt[0]) > gapAt[1]) out.push({ x: x + w / 2, w, h: style.h[0] + r() * (style.h[1] - style.h[0]), d: 5 + r() * 1.5, wall: pick(r, style.walls), trim: pick(r, style.trims) })
      x += w + 0.15
    }
    return out
  }, [from, to, style, seed, gapAt])
  if (x != null) return houses.map((p, i) => <House key={i} at={[x - facing * (p.d / 2), 0, p.x]} rot={facing > 0 ? Math.PI / 2 : -Math.PI / 2} w={p.w} d={p.d} h={p.h} wall={p.wall} trim={p.trim} style={style} look={style.look} dark={dark} lanterns={lanterns} />)
  return houses.map((p, i) => <House key={i} at={[p.x, 0, z - facing * (p.d / 2)]} rot={facing > 0 ? 0 : Math.PI} w={p.w} d={p.d} h={p.h} wall={p.wall} trim={p.trim} style={style} look={style.look} dark={dark} lanterns={lanterns} />)
}

/** Glass towers of a modern city, some lit at night; an optional tall tapered one with a helipad. */
export function Towers({ spots, dark, seed = 8 }) {
  const packed = usePackedFacade()
  const list = useMemo(() => {
    const r = seeded(seed)
    return spots.map(([x, z]) => ({ x, z, w: 6 + r() * 5, d: 6 + r() * 5, h: 14 + r() * 26, wall: pick(r, ['#9fb3c4', '#b8c4cc', '#8fa6b8', '#c9cfd4']), rot: (r() - 0.5) * 0.3 }))
  }, [spots, seed])
  return list.map((t, i) => {
    const floors = Math.round(t.h / 3), cols = Math.round(t.w / 2.2)
    const face = facadeMat(t.wall, t.wall, floors, cols, 'glass', dark, packed)
    return (
      <group key={i} position={[t.x, 0, t.z]} rotation={[0, t.rot, 0]}>
        <mesh geometry={BUILDING.walls} material={face} scale={[t.w, t.h, t.d]} />
        <mesh geometry={BUILDING.caps} material={mat('#7d8790')} scale={[t.w, t.h, t.d]} />
        <Box at={[0, t.h, 0]} size={[t.w * 0.6, 1.2, t.d * 0.6]} color="#8a9299" />
        {i % 3 === 0 && <Cyl at={[0, t.h + 1.2, 0]} r={0.08} h={4} color="#ccc" />}
        {i % 3 === 0 && <Ball at={[0, t.h + 5.3, 0]} r={0.25} m={glowMat('#ff3b30', dark)} />}
      </group>
    )
  })
}

export function FlagTexture() {
  return useMemo(() => {
    if (typeof document === 'undefined') return null
    const c = document.createElement('canvas'); c.width = 192; c.height = 128
    const g = c.getContext('2d')
    g.fillStyle = '#da251d'; g.fillRect(0, 0, 192, 128)
    g.fillStyle = '#ffde00'; g.beginPath()
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 17 : 42; g.lineTo(96 + Math.cos(a) * rr, 66 + Math.sin(a) * rr) }
    g.fill()
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
}

export function Flag({ at, height, size = 3, motion }) {
  const map = FlagTexture()
  const flag = useRef(null)
  useFrame(({ clock }) => { if (flag.current && motion) flag.current.rotation.y = Math.sin(clock.elapsedTime * 1.3) * 0.18 })
  return (
    <group position={at}>
      <Cyl r={0.12} h={height} color="#e6e6e6" />
      <group ref={flag} userData={DYNAMIC} position={[0, height - size * 0.35, 0]}>
        <mesh position={[size * 0.75, 0, 0]}><planeGeometry args={[size * 1.5, size]} /><meshStandardMaterial map={map} side={THREE.DoubleSide} /></mesh>
      </group>
    </group>
  )
}

// ── Nature ──────────────────────────────────────────────────────────────────

/** Branching trees with irregular foliage lobes; all static parts remain batchable. */
export function BigTree({ at, size = 1, crown = PAL.leaf, crown2 = PAL.leafDark, roots = false, shadow = false }) {
  const detail = useContext(SceneryDetailContext)
  return (
    <group position={at} scale={size}>
      <mesh geometry={CYL} scale={[0.35, 3, 0.35]} castShadow={shadow}><Painted kind="wood" rx={0.4} ry={1.3} color="#9a8066" roughness={1} /></mesh>
      {[-1, 1].map((side) => <mesh key={side} geometry={CYL} position={[0, 2.1, 0]} scale={[0.12, 2.1, 0.12]} rotation={[side * 0.2, side * 0.8, side * -0.6]} castShadow={shadow}><meshStandardMaterial color={PAL.trunk} roughness={1} /></mesh>)}
      {roots && [0, 1, 2, 3, 4, 5].map((i) => <Cyl key={i} at={[Math.cos(i) * 1.6, 0, Math.sin(i) * 1.6]} r={0.05} h={3.4} color="#7a5a3e" />)}
      {[[0, 4, 0, 2.1], [1.4, 3.5, 0.6, 1.5], [-1.3, 3.6, -0.5, 1.6], [0.2, 5, -0.4, 1.4], [-0.5, 3.4, 1.2, 1.3]].map(([x, y, z, r], i) => <mesh key={i} geometry={detail ? FOLIAGE : FOLIAGE_LIGHT} position={[x, y, z]} scale={[r * 1.1, r * 0.85, r]} rotation={[i * 0.31, i * 1.7, 0]} castShadow={shadow} receiveShadow={shadow}><meshStandardMaterial color={i % 2 ? crown : crown2} roughness={1} /></mesh>)}
    </group>
  )
}

export function Mountain({ at, r, h, color, snow }) {
  const seed = Math.round(at[0] + at[2])
  const geometry = useMemo(() => mountainGeometry(seed), [seed])
  return (
    <group position={at}>
      <mesh geometry={geometry} material={mat(color, { roughness: 1 })} scale={[r, h, r]} />
      {snow && <mesh geometry={geometry} material={mat('#a2aaa2', { roughness: 1 })} position={[r * 0.1, h * 0.81, 0]} scale={[r * 0.2, h * 0.2, r * 0.2]} />}
    </group>
  )
}

export function Birds({ motion, color = '#2b2b2b', count = 7, radius = 20, height = 14 }) {
  const g = useRef(null), bodies = useRef(null), wings = useRef(null)
  const flock = useMemo(() => {
    const matrix = new THREE.Matrix4()
    const positions = Array.from({ length: count }, (_, i) =>
      new THREE.Vector3(radius + (i % 3) * 1.4, height + (i % 4) * 0.8, (i - count / 2) * 1.3))
    const bounds = new THREE.Sphere().setFromPoints(positions)
    bounds.radius += 1 // include the full stroke without recomputing bounds every frame
    function flap(mesh, time) {
      for (let i = 0; i < count; i++) {
        const angle = time == null ? 0.3 : Math.sin(time * 6 + i) * 0.6
        const p = positions[i], c = Math.cos(angle), s = Math.sin(angle)
        for (let j = 0; j < 2; j++) {
          const side = j ? 1 : -1
          matrix.set(
            c * .7, side * s * .03, 0, p.x + side * c * .38,
            -side * s * .7, c * .03, 0, p.y - s * .38,
            0, 0, .22, p.z - .1,
            0, 0, 0, 1)
          mesh.setMatrixAt(2 * i + j, matrix)
        }
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    return { positions, bounds, matrix, flap }
  }, [count, radius, height])
  useLayoutEffect(() => {
    const { positions, bounds, matrix, flap } = flock
    bodies.current.boundingSphere = wings.current.boundingSphere = bounds
    positions.forEach((p, i) => bodies.current.setMatrixAt(i, matrix.makeScale(.12,.1,.3).setPosition(p)))
    bodies.current.instanceMatrix.needsUpdate = true
    wings.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    flap(wings.current, null)
  }, [flock,color])
  useFrame(({ clock }) => {
    if (!motion || !g.current) return
    g.current.rotation.y = clock.elapsedTime * .08
    flock.flap(wings.current, clock.elapsedTime)
  })
  return <group ref={g} userData={DYNAMIC}>
    <instancedMesh ref={bodies} args={[BALL, mat(color), count]} />
    <instancedMesh ref={wings} args={[BOX, mat(color), count * 2]} />
  </group>
}

// ── People ──────────────────────────────────────────────────────────────────

export const SKIN = '#e9c09a'
/** A local: 'visitor' | 'aodai' | 'monk' | 'vendor' (quang gánh) | 'hmong' | 'guard' | 'cham' | 'child'. */
export function Person({ look = 'visitor', color = '#3d6bd1', hat = 'nonla', seated = false }) {
  return <CharacterRig look={look} color={color} hat={hat} seated={seated} animated={false} detailed={false} />
}

/**
 * A walking (or standing) local. `path`: { ring: r, speed, phase } walks a
 * circle, { line: [[x,z],[x,z]], speed, phase } walks back and forth, { at, face } stands;
 * `y` lifts any of them onto an upper floor.
 */
export function Walker({ path, look, color, hat, motion }) {
  const g = useRef(null), detailed = useRef(null), simple = useRef(null)
  const movement = useRef({ distance: 0, speed: 0 })
  const previous = useRef(null)
  const fullQuality = useContext(SurfaceDetailContext)
  const detailQueue=useContext(WalkDetailQueueContext)
  const detailToken=useRef({}),desiredModel=useRef(null),pending=useRef(false)
  useEffect(()=>{const token=detailToken.current;return()=>{pending.current=false;detailQueue?.cancel(token)}},[detailQueue])
  const camera = useThree((state) => state.camera)
  const [models, setModels] = useState(() => {
    const p = sampleWalkRoute(path, 0), c = camera.position
    const near = characterDetail((p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2, false, fullQuality)
    // During continuous orbit the detail queue is intentionally paused.
    // Keep a baked model ready so close-up rigs never animate far away.
    return { detailed: near, simple: !near || !fullQuality }
  })
  const articulated = useRef(models.detailed)
  useFrame(({ clock, camera }, dt) => {
    const o = g.current
    if (!o) return
    const t = motion ? clock.elapsedTime : 0
    const p = sampleWalkRoute(path, t)
    const distance = previous.current ? Math.hypot(p.x - previous.current.x, p.z - previous.current.z) : 0
    movement.current.distance = distance; movement.current.speed = p.moving && motion ? Math.min(8, distance / Math.max(dt, 0.001)) : 0
    o.position.set(p.x, p.y, p.z)
    const heading = o.rotation.y
    o.rotation.y = previous.current ? turnTowards(heading, p.yaw, dt, motion) : p.yaw
    movement.current.turn = previous.current ? Math.atan2(Math.sin(o.rotation.y - heading), Math.cos(o.rotation.y - heading)) / Math.max(dt, 0.001) : 0
    previous.current = p
    const near = characterDetail(o.position.distanceToSquared(camera.position), articulated.current, fullQuality)
    articulated.current = near
    const wanted = near ? 'detailed' : 'simple'
    // A pending upgrade is stable until the distance band changes. Avoid
    // creating callbacks and touching the queue for every NPC on every frame.
    desiredModel.current=wanted
    if (!models[wanted] && !pending.current) {
      pending.current=true
      const upgrade=()=>{
        pending.current=false
        startTransition(()=>setModels(current=>{
          const selected=desiredModel.current
          return current[selected]?current:{...current,[selected]:true}
        }))
      }
      if(detailQueue)detailQueue.request(detailToken.current,upgrade)
      else upgrade()
    } else if (models[wanted] && pending.current) {
      pending.current=false
      detailQueue?.cancel(detailToken.current)
    }
    // Keep the existing model visible while React prepares its replacement.
    if (detailed.current) detailed.current.visible = near || !simple.current
    if (simple.current) simple.current.visible = !near || !detailed.current
  }, -2)
  return <group ref={g} userData={DYNAMIC}>
    {models.detailed && <group ref={detailed} visible={articulated.current || !models.simple}><CharacterRig look={look} color={color} hat={hat} detailed={false} movementRef={movement} motion={motion} /></group>}
    {models.simple && <group ref={simple} visible={!articulated.current || !models.detailed}><StaticBatch><Person look={look} color={color} hat={hat} /></StaticBatch></group>}
  </group>
}

export const CLOTHES = ['#3d6bd1', '#e4442b', '#2f8f6f', '#f2b705', '#7a5cd6', '#e889b0', '#f8f4ea', '#2b4f7a', '#d9643a']
export function Crowd({ people, motion }) {
  return people.map((p, i) => <Walker key={i} path={p} look={p.look ?? 'visitor'} color={p.color ?? CLOTHES[i % CLOTHES.length]} hat={p.hat ?? (i % 3 === 0 ? 'hair' : 'nonla')} motion={motion} />)
}

// ── Traffic and boats ───────────────────────────────────────────────────────

// These riders stay on the outer ring roads. Use rigid shapes instead of
// mounting dozens of articulated joints and per-character frame callbacks.
function RoadRider({ color }) {
  return <>
    <Box at={[0,.42,0]} size={[.38,.5,.29]} color={color} />
    <mesh geometry={BALL} position={[0,1.04,.035]} scale={[.16,.18,.16]} material={mat('#e9c09a')} />
    <mesh geometry={BALL} position={[0,1.15,.035]} scale={[.19,.13,.19]} material={mat('#324456')} />
    {[-1,1].map(side=><group key={side}>
      <Box at={[side*.16,.32,.16]} size={[.13,.15,.48]} color="#313340" />
      <Box at={[side*.16,.04,.33]} size={[.13,.33,.14]} color="#313340" />
      <Box at={[side*.2,.68,.15]} size={[.09,.1,.48]} color={color} />
    </group>)}
  </>
}

export function Moto({ color, dark, two, distant = false }) {
  const Rider = distant ? RoadRider : Person
  return (
    <group>
      {[-0.6, 0.6].map((z) => <mesh key={z} geometry={WHEEL} material={mat('#222')} position={[0, 0.3, z]} scale={0.26} />)}
      <Box at={[0, 0.3, -0.15]} size={[0.32, 0.38, 1.05]} color={color} />
      <Box at={[0, 0.68, -0.15]} size={[0.3, 0.1, 0.62]} color="#222" />
      <Box at={[0, 0.85, 0.52]} size={[0.62, 0.05, 0.05]} color="#333" />
      <Ball at={[0, 0.72, 0.68]} r={0.08} m={glowMat('#fff6d0', dark)} />
      <group position={[0, 0.24, -0.1]}><Rider look="visitor" color={color === '#e4442b' ? '#2b4f7a' : '#e4442b'} hat="helmet" seated /></group>
      {two && <group position={[0, 0.24, -0.55]} scale={0.92}><Rider look="visitor" color="#f8f4ea" hat="helmet" seated /></group>}
    </group>
  )
}
export function Car({ color, dark, bus }) {
  const L = bus ? 8 : 3.6, W = bus ? 2.3 : 1.7, H = bus ? 2.6 : 0.65
  return (
    <group>
      {[-1, 1].flatMap((s) => [-1, 1].map((f) => <mesh key={`${s}${f}`} geometry={WHEEL} material={mat('#1d1d1d')} position={[s * W * 0.5, 0.34, f * L * 0.32]} scale={[0.34, 0.34, 0.34]} />))}
      <Box at={[0, 0.3, 0]} size={[W, H, L]} color={color} />
      {bus ? <Box at={[0, 1.4, 0]} size={[W + 0.02, 0.8, L * 0.9]} m={dark ? glowMat('#ffe7a8', true) : mat('#2c3e4f', { metalness: 0.4, roughness: 0.2 })} />
        : <Box at={[0, 0.95, -0.2]} size={[W * 0.88, 0.55, L * 0.5]} m={mat('#2c3e4f', { metalness: 0.4, roughness: 0.2 })} />}
      {[-1, 1].map((s) => <Ball key={s} at={[s * W * 0.35, 0.6, L / 2]} r={0.1} m={glowMat('#fff6d0', dark)} />)}
    </group>
  )
}
export function Cyclo({ dark }) {
  return (
    <group>
      {[[-0.5, 0.6], [0.5, 0.6], [0, -0.7]].map(([x, z], i) => <mesh key={i} geometry={WHEEL} material={mat('#222')} position={[x, 0.32, z]} scale={0.3} />)}
      <Box at={[0, 0.45, 0.55]} size={[0.9, 0.45, 0.7]} color="#2f6f5c" />
      <Box at={[0, 0.9, 0.3]} size={[0.9, 0.6, 0.08]} color="#2f6f5c" />
      <group position={[0, 0.4, 0.6]} scale={0.95}><Person look="visitor" color="#e889b0" hat="nonla" seated /></group>
      <group position={[0, 0.5, -0.6]}><Person look="visitor" color="#f8f4ea" hat="helmet" seated /></group>
      <Ball at={[0.45, 0.6, 0.95]} r={0.06} m={glowMat('#fff6d0', dark)} />
    </group>
  )
}

/** Vehicles going round a ring road (`ring`) or along a straight road (`line`, wrapping far away in the fog). */
export function Traffic({ lanes, dark, motion, outerRoad = false }) {
  const refs = useRef([])
  const fullQuality = useContext(SurfaceDetailContext)
  const Fleet = fullQuality ? Fragment : MovingBatch, Parts = fullQuality ? StaticBatch : Fragment
  const all = useMemo(() => lanes.flatMap((lane, li) => lane.kinds.map((kind, i) => ({ lane, kind, phase: i / lane.kinds.length, key: `${li}-${i}`, color: pick(seeded(li * 97 + i * 13 + 1), lane.colors ?? ['#e4442b', '#2f6fb8', '#f8f4ea', '#222', '#f2b705', '#2f8f6f']) }))), [lanes])
  useFrame(({ clock }) => {
    const t = motion ? clock.elapsedTime : 0
    all.forEach((v, i) => {
      const o = refs.current[i]
      if (!o) return
      const { lane } = v
      if (lane.ring) {
        const a = v.phase * Math.PI * 2 + (t * lane.speed) / lane.ring
        o.position.set(Math.sin(a) * lane.ring, 0, Math.cos(a) * lane.ring)
        o.rotation.y = a + (lane.speed > 0 ? Math.PI / 2 : -Math.PI / 2)
      } else {
        const [[x1, z1], [x2, z2]] = lane.line
        const len = Math.hypot(x2 - x1, z2 - z1)
        const u = (((v.phase * len + t * lane.speed) % len) + len) % len / len
        o.position.set(x1 + (x2 - x1) * u, 0, z1 + (z2 - z1) * u)
        o.rotation.y = Math.atan2(x2 - x1, z2 - z1)
      }
    })
  }, -2)
  return <Fleet>{all.map((v, i) => (
    <group key={v.key} ref={(el) => { refs.current[i] = el }} userData={DYNAMIC}>
      <Parts>
        {v.kind === 'moto' && <Moto distant={outerRoad && !fullQuality} color={v.color} dark={dark} two={i % 3 === 0} />}
        {v.kind === 'car' && <Car color={v.color} dark={dark} />}
        {v.kind === 'taxi' && <Car color={i % 2 ? '#2f8f4f' : '#f8f4ea'} dark={dark} />}
        {v.kind === 'bus' && <Car color="#2f8f4f" dark={dark} bus />}
        {v.kind === 'cyclo' && <Cyclo dark={dark} />}
      </Parts>
    </group>
  ))}</Fleet>
}

export function Road({ ring, width, line, dark }) {
  const asphalt = mat(dark ? '#2e3236' : '#5c6066', { roughness: 0.95 })
  if (ring) {
    return (
      <group>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]} material={asphalt} receiveShadow><ringGeometry args={[ring - width / 2, ring + width / 2, 96]} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} material={mat('#c9c3b6')}><ringGeometry args={[ring + width / 2, ring + width / 2 + 1.6, 96]} /></mesh>
        {Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return <Box key={i} at={[Math.sin(a) * ring, 0.03, Math.cos(a) * ring]} size={[1, 0.01, 0.15]} color="#f1eee4" rot={a} /> })}
      </group>
    )
  }
  const [[x1, z1], [x2, z2]] = line
  const len = Math.hypot(x2 - x1, z2 - z1), rot = Math.atan2(x2 - x1, z2 - z1)
  return (
    <group position={[(x1 + x2) / 2, 0, (z1 + z2) / 2]} rotation={[0, rot, 0]}>
      <Box at={[0, 0.02, 0]} size={[width, 0.01, len]} m={asphalt} />
      {[-1, 1].map((s) => <Box key={s} at={[s * (width / 2 + 0.8), 0.02, 0]} size={[1.6, 0.03, len]} color="#c9c3b6" />)}
      {Array.from({ length: Math.floor(len / 4) }, (_, i) => <Box key={i} at={[0, 0.03, -len / 2 + i * 4]} size={[0.15, 0.01, 1.5]} color="#f1eee4" />)}
    </group>
  )
}

/** A boat: 'sampan' (rower in a nón lá), 'basket' (thúng chai), 'fishing' (blue Nha Trang boat), 'tour' (lit cruise boat). */
export function Boat({ kind, dark }) {
  if (kind === 'basket') return <group><mesh geometry={HULL} material={mat('#4a3a2a', { side: THREE.DoubleSide })} position={[0, 0.25, 0]} scale={[0.8, 0.45, 0.8]} /><group position={[0, 0.1, 0]} scale={0.9}><Person look="visitor" color="#2b4f7a" /></group></group>
  if (kind === 'tour') return (
    <group>
      <mesh geometry={HULL} material={mat('#f2f0ea', { side: THREE.DoubleSide })} position={[0, 0.4, 0]} scale={[1.2, 0.6, 3.8]} />
      <Box at={[0, 0.4, -0.3]} size={[1.9, 1.0, 4.2]} m={dark ? glowMat('#ffd27a', true) : mat('#d9e4ea')} />
      <Box at={[0, 1.4, -0.3]} size={[2.1, 0.1, 4.6]} color="#b8372a" />
      {Array.from({ length: 6 }, (_, i) => <Lantern key={i} at={[i % 2 ? 1.05 : -1.05, 1.25, -2 + Math.floor(i / 2) * 1.5]} size={0.14} color={['#e4442b', '#f2b705', '#e86a2a'][i % 3]} glow={dark ? 1.8 : 0.5} />)}
    </group>
  )
  const hull = kind === 'fishing' ? '#2f6fb8' : '#7a4a2a'
  return (
    <group>
      <mesh geometry={HULL} material={mat(hull, { side: THREE.DoubleSide })} position={[0, 0.3, 0]} scale={[0.6, 0.38, 2.1]} />
      {kind === 'fishing' && <><Box at={[0, 0.28, -0.1]} size={[1.22, 0.06, 3.6]} color="#b8372a" /><Box at={[0, 0.3, -0.6]} size={[0.9, 0.7, 1.0]} color="#e8e2d2" /></>}
      <group position={[0, 0.2, -1.2]}><Person look="visitor" color="#2b4f7a" hat="nonla" /></group>
      {kind === 'sampan' && <group position={[0, 0.05, 0.6]} scale={0.9}><Person look="visitor" color={CLOTHES[2]} hat="nonla" /></group>}
      {kind === 'sampan' && <Box at={[0.35, 0.6, -1.3]} size={[0.04, 0.04, 1.4]} color="#6b4a2e" rot={0.3} />}
    </group>
  )
}

/** Boats moving on a ring or along a line (wrapping), rocking gently. */
export function Boats({ lanes, dark, motion }) {
  const refs = useRef([])
  const fullQuality = useContext(SurfaceDetailContext)
  const Fleet = fullQuality ? Fragment : MovingBatch, Parts = fullQuality ? StaticBatch : Fragment
  const all = useMemo(() => lanes.flatMap((lane, li) => Array.from({ length: lane.count }, (_, i) => ({ lane, phase: i / lane.count, key: `${li}-${i}` }))), [lanes])
  useFrame(({ clock }) => {
    const t = motion ? clock.elapsedTime : 0
    all.forEach((b, i) => {
      const o = refs.current[i]
      if (!o) return
      const { lane } = b
      if (lane.ring) {
        const a = b.phase * Math.PI * 2 + (t * lane.speed) / lane.ring
        o.position.set(Math.sin(a) * lane.ring, 0, Math.cos(a) * lane.ring)
        o.rotation.y = a + (lane.speed > 0 ? Math.PI / 2 : -Math.PI / 2)
      } else if (lane.line) {
        const [[x1, z1], [x2, z2]] = lane.line
        const len = Math.hypot(x2 - x1, z2 - z1)
        const u = (((b.phase * len + t * lane.speed) % len) + len) % len / len
        o.position.set(x1 + (x2 - x1) * u, 0, z1 + (z2 - z1) * u)
        o.rotation.y = Math.atan2(x2 - x1, z2 - z1)
      }
      o.rotation.z = motion ? Math.sin(t * 1.4 + i) * 0.04 : 0
    })
  }, -2)
  return <Fleet>{all.map((b, i) => <group key={b.key} ref={(el) => { refs.current[i] = el }} userData={DYNAMIC}><Parts><Boat kind={b.lane.kind} dark={dark} /></Parts></group>)}</Fleet>
}

/** Paper lanterns drifting on a river (Hội An). */
export function RiverLanterns({ z0, z1, motion, along = 'x' }) {
  const meshes = useRef([])
  const groups = useMemo(() => {
    const r = seeded(17), rows = [[], [], [], [], []]
    for (let i=0;i<16;i++) {
      const item = { x:(r()-.5)*80, z:z0+r()*(z1-z0) }
      rows[0].push(item)
      rows[1+Math.floor(r()*4)].push(item)
    }
    const matrix = new THREE.Matrix4()
    function update(t) {
      rows.forEach((items, i) => {
        const mesh = meshes.current[i]
        if (!mesh) return
        if (i) matrix.makeScale(.16,.3,.16)
        else matrix.makeRotationX(-Math.PI/2)
        items.forEach((l,j) => {
          const v = ((l.x+t*.35+40)%80)-40
          matrix.setPosition(along==='x'?v:l.z,.05,along==='x'?l.z:v)
          mesh.setMatrixAt(j,matrix)
        })
        mesh.instanceMatrix.needsUpdate = true
      })
    }
    return { rows, update }
  }, [z0,z1,along])
  useLayoutEffect(()=>groups.update(0),[groups,motion])
  useFrame(({clock})=>{ if(motion) groups.update(clock.elapsedTime) })
  // One draw per emissive colour plus the petals. The lights drift across
  // the whole channel, so their initial bounds cannot cull later positions.
  const colors = [null,'#ffb347','#ff7a45','#ffd166','#ff5f6d']
  return <group userData={DYNAMIC}>
    {groups.rows.map((items,i)=>items.length>0 && <instancedMesh key={i}
      ref={el=>{meshes.current[i]=el}} frustumCulled={false}
      args={[i?CYL:undefined,i?glowMat(colors[i],true):mat(PAL.lotus,{side:THREE.DoubleSide}),items.length]}>
      {!i && <circleGeometry args={[.32,8]} />}
    </instancedMesh>)}
  </group>
}

export function Water({ size, at, color }) {
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={at} receiveShadow><planeGeometry args={size} /><Painted kind="water" rx={size[0] / 5} ry={size[1] / 5} color={color} metalness={0.12} /></mesh>
}

// ── Courtyard furniture (solid, see walk.js DECOR_SIZE) ─────────────────────

function BridgeGuardian({monkey}) {
  const stone='#bdb3a0', pale='#d5c8ae', detail='#544c40'
  return <group>
    <Box at={[0,.34,0]} size={[.66,.68,.66]} color={PAL.stoneDark}/>
    {[.08,.64].map(y=><Box key={y} at={[0,y,0]} size={[.74,.11,.74]} color={stone}/>)}
    <Ball at={[0,1,-.06]} r={[.23,.35,.22]} color={stone}/>
    <Ball at={[0,1.39,.04]} r={[.22,.22,.2]} color={pale}/>
    <Ball at={[0,1.33,.21]} r={[.135,.102,monkey?.08:.14]} color={stone}/>
    <Ball at={[0,1.36,monkey?.282:.34]} r={[.055,.033,.03]} color={detail}/>
    <Cyl at={[0,1.205,0]} r={.203} h={.068} color="#a73929"/>
    <Ball at={[0,1.15,.215]} r={.046} color="#d8a34e"/>
    {[-1,1].map(side=><group key={side}>
      {monkey?<Ball at={[side*.22,1.4,.015]} r={[.065,.092,.055]} color={stone}/>:
        <Cyl at={[side*.135,1.57,.02]} r={.093} h={.22} top color={stone}/>}
      <Ball at={[side*.088,1.44,.22]} r={[.028,.024,.021]} color={detail}/>
      <Ball at={[side*.194,.86,-.05]} r={[.122,.17,.2]} color={stone}/>
      <Ball at={[side*.13,.95,.16]} r={[.065,.237,.073]} color={pale}/>
      <Ball at={[side*.13,.749,.22]} r={[.079,.055,.116]} color={stone}/>
    </group>)}
  </group>
}

export function Decor({ kind, dark, motion, variant = 0 }) {
  switch (kind) {
    case 'cabinet': return <Cabinet />
    case 'basket': return <Vessel basket scale={1.05} color="#c0a783" />
    case 'lowtable': return <TeaTable />
    case 'pot': return <PottedPlant />
    case 'bench': return <GardenBench />
    case 'stele': return <group><Box size={[1.1, 0.35, 0.7]} color={PAL.stoneDark} /><Box at={[0, 0.35, 0]} size={[0.8, 1.5, 0.22]} color="#9a9285" /><Box at={[0, 1.85, 0]} size={[1.0, 0.18, 0.4]} color={PAL.tileDark} /></group>
    case 'lion': return <group><Box size={[0.8, 0.55, 1.1]} color={PAL.stone} /><Ball at={[0, 0.85, 0.05]} r={[0.32, 0.3, 0.42]} color="#bdb3a0" /><Ball at={[0, 1.2, 0.3]} r={0.28} color="#c8bea9" /><Ball at={[0, 1.25, 0.25]} r={[0.34, 0.3, 0.22]} color="#a99f8a" flat /></group>
    case 'cannon': return <group><Box at={[0, 0, 0]} size={[0.7, 0.4, 1.6]} color={PAL.wood} />{[-0.5, 0.5].map((z) => [-1, 1].map((s) => <mesh key={`${z}${s}`} geometry={WHEEL} material={mat(PAL.wood)} position={[s * 0.4, 0.3, z]} scale={0.3} />))}<mesh position={[0, 0.65, 0.1]} rotation={[Math.PI / 2 - 0.08, 0, 0]} material={mat('#5b4a2c', { metalness: 0.6, roughness: 0.4 })}><cylinderGeometry args={[0.16, 0.26, 2.3, 16]} /></mesh></group>
    case 'stall': return <group><Box size={[1.5, 0.85, 0.9]} color="#d9c9a3" /><Cyl at={[0, 0, 0]} r={0.04} h={2.3} color="#555" /><Cyl at={[0, 2.0, 0]} r={1.15} h={0.45} top color={['#e4442b', '#2f8f6f', '#f2b705', '#2f6fb8'][variant % 4]} />{[-0.45, -0.15, 0.15, 0.45].map((x, i) => <Ball key={x} at={[x, 0.95, 0.1]} r={0.14} color={['#e86a2a', '#7fb04e', '#f2b705', '#b8372a'][i]} />)}<group position={[0, 0, -0.75]} rotation={[0, 0, 0]}><Person look="visitor" color="#f8f4ea" hat="nonla" /></group></group>
    case 'cart': return <group>{[-0.45, 0.45].map((x) => <mesh key={x} geometry={WHEEL} material={mat('#222')} position={[x, 0.25, -0.2]} scale={0.24} />)}<Box at={[0, 0.3, 0]} size={[1.4, 0.6, 0.8]} color="#2f6fb8" /><Box at={[0, 0.9, 0]} size={[1.3, 0.55, 0.7]} m={mat('#dfeef2', { transparent: true, opacity: 0.5 })} /><Cyl at={[0.5, 0.9, 0]} r={0.2} h={0.3} color="#b0b4b8" /><Cyl at={[0, 0.9, -0.1]} r={0.03} h={1.4} color="#555" /><Cyl at={[0, 2.25, -0.1]} r={0.9} h={0.35} top color="#f2b705" /></group>
    case 'jar': return <group>{[[0, 0, 1.8], [0.4, 0.2, 1.4], [-0.35, 0.25, 1.2]].map(([x, z, s], i) => <Vessel key={i} at={[x, 0, z]} scale={s} textureKind="plaster" color={i ? '#ad8164' : '#9b765c'} />)}</group>
    case 'rock': return <group><Ball at={[0, 0.4, 0]} r={[0.9, 0.6, 0.7]} color="#8c8a80" flat /><Ball at={[0.6, 0.25, 0.3]} r={0.4} color="#9a978c" flat /></group>
    case 'haystack': return <group><Cyl r={0.6} h={1.0} color="#d8b23e" /><Cyl at={[0, 1.0, 0]} r={0.6} h={0.7} top color="#c9a233" /></group>
    case 'buffalo': return <Buffalo motion={motion} />
    case 'lanternstand': return <group><Box size={[1.2, 0.5, 1.0]} color={PAL.wood} />{[-0.5, 0.5].map((x) => <Cyl key={x} at={[x, 0, -0.4]} r={0.04} h={2.6} color={PAL.wood} />)}<Box at={[0, 2.5, -0.4]} size={[1.2, 0.05, 0.05]} color={PAL.wood} />{Array.from({ length: 9 }, (_, i) => <Lantern key={i} at={[-0.45 + (i % 3) * 0.45, 2.25 - Math.floor(i / 3) * 0.55, -0.4]} size={0.17} color={['#e4442b', '#f2b705', '#e86a2a', '#8f3aa8', '#2f8f6f'][i % 5]} glow={dark ? 1.8 : 0.6} />)}{[-0.3, 0.3].map((x, i) => <Lantern key={x} at={[x, 0.75, 0.1]} size={0.18} color={i ? '#2f6fb8' : '#e4442b'} glow={dark ? 1.8 : 0.6} />)}</group>
    case 'bigtree': return <BigTree size={1.25} roots shadow />
    case 'palm': return <Tree kind="palm" size={8} rotation={variant} />
    case 'table': return <group><Cyl at={[0, 0, 0]} r={0.08} h={0.75} color="#555" /><Cyl at={[0, 0.75, 0]} r={0.7} h={0.05} color="#e8e2d2" />{[0, 1, 2, 3].map((k) => <Cyl key={k} at={[Math.cos(k * 1.57) * 1.0, 0, Math.sin(k * 1.57) * 1.0]} r={0.22} h={0.45} color={['#e4442b', '#2f6fb8', '#2f8f6f', '#f2b705'][k]} />)}<Ball at={[0.2, 0.86, 0]} r={[0.2, 0.08, 0.2]} color="#f8f4ea" /></group>
    case 'monkey': case 'dog': return <BridgeGuardian monkey={kind==='monkey'}/>
    case 'carp': return <group><Cyl r={1.2} h={1.2} color={PAL.stone} /><Ball at={[0, 3.0, 0]} r={[0.9, 1.8, 0.8]} color="#f4f1ea" /><Cyl at={[0, 4.4, 0]} r={0.55} h={1.4} top color="#f4f1ea" />{[-1, 1].map((s) => <mesh key={s} position={[s * 0.8, 2.4, 0]} rotation={[0, 0, s * 0.8]} material={mat('#f4f1ea')}><coneGeometry args={[0.35, 1.2, 8]} /></mesh>)}</group>
    case 'pillar': return <group><Cyl r={0.42} h={3.2} m={mat(PAL.brick)} /><Cyl at={[0, 3.2, 0]} r={0.5} h={0.2} color={PAL.brickDark} /></group>
    case 'flametree': return <BigTree size={1.1} crown="#d8432a" crown2="#e8642f" shadow />
    case 'pond': return <group><Box size={[3.6, 0.25, 3.0]} color={PAL.stoneDark} /><Water size={[3.2, 2.6]} at={[0, 0.26, 0]} color="#3f8fa8" />{[[-0.9, -0.6, 1], [0.6, 0.5, 0], [0.2, -0.7, 1], [-0.4, 0.7, 0], [1.1, -0.3, 1]].map(([x, z, f], i) => <group key={i} position={[x, 0.28, z]}><mesh rotation={[-Math.PI / 2, 0, 0]} material={mat(PAL.leaf, { side: THREE.DoubleSide })}><circleGeometry args={[0.28, 12, 0.3, Math.PI * 1.85]} /></mesh>{f ? <Cyl at={[0.05, 0, 0]} r={0.1} h={0.25} top color={PAL.lotus} /> : null}</group>)}</group>
    case 'lamp': return <group><Cyl r={0.06} h={3} color="#2f2f2f" /><Ball at={[0, 3.1, 0]} r={0.22} m={glowMat('#fff2c2', dark)} /></group>
    default: return null
  }
}

export function Buffalo({ motion }) {
  const head = useRef(null)
  useFrame(({ clock }) => { if (head.current && motion) head.current.rotation.x = 0.35 + Math.sin(clock.elapsedTime * 0.7) * 0.25 })
  const hide = '#4a4a4f'
  return (
    <group>
      <Ball at={[0, 0.95, 0]} r={[0.55, 0.5, 1.0]} color={hide} />
      {[[-0.3, -0.6], [0.3, -0.6], [-0.3, 0.6], [0.3, 0.6]].map(([x, z]) => <Cyl key={`${x}${z}`} at={[x, 0, z]} r={0.11} h={0.75} color={hide} />)}
      <group ref={head} userData={DYNAMIC} position={[0, 1.1, 0.95]}>
        <Ball at={[0, 0, 0.3]} r={[0.28, 0.3, 0.42]} color="#55555b" />
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.35, 0.22, 0.1]} rotation={[0, 0, s * 0.3]} material={mat('#d9d0bd')}><torusGeometry args={[0.28, 0.05, 6, 12, Math.PI * 0.8]} /></mesh>)}
      </group>
    </group>
  )
}

