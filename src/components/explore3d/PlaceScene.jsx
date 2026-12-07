import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Painted, PAL, Lantern as HangingLantern } from './kit.jsx'
import Surroundings from './Surroundings.jsx'
import Walkable from './Walkables.jsx'
import { RoofContext } from './roofs.js'
import StaticBatch from './StaticBatch.jsx'
import { CAMERA_MARGIN, RUN_SPEED, WALK_SPEED, cameraReach, keyDirection, nearestSpot, roomAt, spawnOf, spotPosition, step, towards, worldOf } from '../../lib/walk.js'

/*
 * One landmark's walkable grounds (/explore/3d/<id>): the landmark at about
 * life size, to walk up and into (Walkables), its town or countryside around
 * (Surroundings), the activity spots, every visitor as a little traveller, and
 * the effects people trigger. Input comes from the page
 * (keys, the on-screen pad) and from the canvas (drag to look, click to walk).
 */

const SPOT_COLOURS = { incense: '#e2a93b', lantern: '#ff9a3d', fire: '#ff5a1f', drum: '#b8372a', food: '#2f8f6f', flute: '#7a5cd6', photo: '#3d6bd1' }

function Sky({ dark }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(dark ? '#0d1a26' : '#8fc3e8') }, bottom: { value: new THREE.Color(dark ? '#1d2b2a' : '#f6e7cf') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(bottom, top, smoothstep(-0.05, 0.55, vP.y)), 1.0); }',
  }), [dark])
  return <mesh material={material}><sphereGeometry args={[260, 32, 16]} /></mesh>
}

/** The grounds one may walk, paved or grassed, edged by a ring of lamps; what lies beyond is Surroundings. */
function Grounds({ scene, dark }) {
  const R = scene.radius
  if (scene.ground === 'water') return null
  const posts = Math.round(R * 1.2)
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <circleGeometry args={[R + 0.4, 96]} />
        <Painted kind={scene.ground === 'stone' ? 'stone' : 'plaster'} rx={R * 1.6} ry={R * 1.6} color={scene.ground === 'stone' ? '#e4dccb' : '#b9d69a'} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}><ringGeometry args={[R + 0.2, R + 0.6, 96]} /><meshStandardMaterial color={PAL.stoneDark} /></mesh>
      {Array.from({ length: posts }, (_, i) => {
        const a = ((i + 0.5) / posts) * Math.PI * 2
        return (
          <group key={i} position={[Math.cos(a) * (R + 0.1), 0, Math.sin(a) * (R + 0.1)]}>
            <mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.05, 0.07, 1.4, 8]} /><meshStandardMaterial color="#3d3d3d" /></mesh>
            <HangingLantern at={[0, 1.5, 0]} size={0.16} glow={dark ? 1.4 : 0.7} />
          </group>
        )
      })}
    </group>
  )
}

/** The sun, following the visitor so shadows stay sharp wherever they walk. */
function Sun({ selfPos, dark, low }) {
  const light = useRef(null)
  useFrame(() => {
    const l = light.current, p = selfPos.current
    if (!l) return
    l.position.set(p.x + 14, p.y + 22, p.z + 12)
    l.target.position.set(p.x, p.y, p.z)
    l.target.updateMatrixWorld()
  })
  return <directionalLight ref={light} intensity={dark ? 1.1 : 2} castShadow={!low} shadow-mapSize={[2048, 2048]}
    shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={22} shadow-camera-bottom={-22} shadow-camera-far={80} shadow-bias={-0.0004} />
}

/** What stands on each activity spot. */
function SpotProp({ kind }) {
  if (kind === 'incense') return (
    <group>
      <mesh position={[0, 0.35, 0]} castShadow><cylinderGeometry args={[0.32, 0.24, 0.7, 20]} /><meshStandardMaterial color="#8a6a2a" metalness={0.6} roughness={0.35} /></mesh>
      {[-0.08, 0, 0.08].map((x) => <mesh key={x} position={[x, 0.95, 0]}><cylinderGeometry args={[0.012, 0.012, 0.5, 5]} /><meshStandardMaterial color="#b8372a" emissive="#ff6a2a" emissiveIntensity={0.4} /></mesh>)}
    </group>
  )
  if (kind === 'drum') return (
    <group position={[0, 0.9, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.55, 0.55, 0.6, 24]} /><meshStandardMaterial color="#9c2f22" /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[0, 0, s * 0.31]}><circleGeometry args={[0.52, 24]} /><meshStandardMaterial color="#e9d6a0" side={THREE.DoubleSide} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={`l${s}`} position={[s * 0.5, -0.45, 0]}><boxGeometry args={[0.06, 0.9, 0.06]} /><meshStandardMaterial color={PAL.wood} /></mesh>)}
    </group>
  )
  if (kind === 'food') return (
    <group>
      <mesh position={[0, 0.45, 0]} castShadow><boxGeometry args={[1.2, 0.8, 0.6]} /><meshStandardMaterial color="#d9c9a3" /></mesh>
      <mesh position={[0, 1.5, 0]}><coneGeometry args={[0.9, 0.4, 8]} /><meshStandardMaterial color="#e4442b" side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 1.1, 0]}><cylinderGeometry args={[0.03, 0.03, 0.8, 6]} /><meshStandardMaterial color="#555" /></mesh>
      {[-0.35, 0, 0.35].map((x) => <mesh key={x} position={[x, 0.9, 0]}><cylinderGeometry args={[0.13, 0.08, 0.1, 16]} /><meshStandardMaterial color={PAL.white} /></mesh>)}
    </group>
  )
  if (kind === 'flute') return <mesh position={[0, 0.25, 0]} castShadow><dodecahedronGeometry args={[0.5, 0]} /><meshStandardMaterial color="#8c8a80" flatShading /></mesh>
  if (kind === 'photo') return (
    <group position={[0, 1.1, 0]}>
      <mesh><torusGeometry args={[0.6, 0.05, 8, 4]} /><meshStandardMaterial color={PAL.gold} metalness={0.4} roughness={0.4} /></mesh>
      <mesh position={[0, -0.75, 0]}><cylinderGeometry args={[0.04, 0.05, 0.9, 8]} /><meshStandardMaterial color="#3d3d3d" /></mesh>
    </group>
  )
  if (kind === 'lantern' || kind === 'fire') return <mesh position={[0, 0.06, 0]} receiveShadow><boxGeometry args={[1.3, 0.12, 0.7]} /><Painted kind="wood" rx={2} /></mesh>
  return null
}

function Spot({ spot, near }) {
  const ring = useRef(null)
  const w = spotPosition(spot)
  useFrame(({ clock }) => { if (ring.current) { ring.current.rotation.z = clock.elapsedTime * 0.6; ring.current.material.opacity = near ? 0.95 : 0.55 + Math.sin(clock.elapsedTime * 2) * 0.15 } })
  return (
    <group position={[w.x, w.y, w.z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}><ringGeometry args={[0.95, near ? 1.15 : 1.05, 40, 1, 0, Math.PI * 1.7]} /><meshBasicMaterial color={SPOT_COLOURS[spot.kind] ?? '#e8532f'} transparent /></mesh>
      <SpotProp kind={spot.kind} />
    </group>
  )
}

/** A traveller in a nón lá; walks with a bob and a sway when moving. */
function Traveller({ color, objectRef, movingRef }) {
  const body = useRef(null)
  useFrame(({ clock }) => {
    if (!body.current) return
    const m = movingRef.current
    body.current.position.y = m ? Math.abs(Math.sin(clock.elapsedTime * 10)) * 0.08 : 0
    body.current.rotation.z = m ? Math.sin(clock.elapsedTime * 10) * 0.06 : 0
  })
  return (
    <group ref={objectRef}>
      <group ref={body}>
        <mesh position={[0, 0.42, 0]} castShadow><capsuleGeometry args={[0.24, 0.36, 6, 14]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>
        <mesh position={[0, 0.98, 0]} castShadow><sphereGeometry args={[0.2, 18, 14]} /><meshStandardMaterial color="#f0c9a0" roughness={0.7} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.07, 1.0, 0.18]}><sphereGeometry args={[0.025, 8, 8]} /><meshStandardMaterial color="#2b221c" /></mesh>)}
        <mesh position={[0, 1.16, 0]} castShadow><coneGeometry args={[0.38, 0.2, 24]} /><meshStandardMaterial color="#e9d6a0" roughness={0.8} /></mesh>
      </group>
    </group>
  )
}

/** Another visitor, eased towards the last position they sent. */
function Peer({ peer, positions, register, spawn }) {
  const obj = useRef(null)
  const moving = useRef(false)
  useEffect(() => { register(peer.key, obj.current); return () => register(peer.key, null) }, [peer.key, register])
  useFrame((_, dt) => {
    const o = obj.current
    if (!o) return
    const p = positions.current.get(peer.key) ?? { x: spawn.x, y: spawn.y, z: spawn.z, r: 0, moving: false }
    const k = 1 - Math.exp(-dt * 10)
    o.position.x += (p.x - o.position.x) * k
    o.position.y += ((p.y ?? 0) - o.position.y) * k
    o.position.z += (p.z - o.position.z) * k
    const diff = Math.atan2(Math.sin(p.r - o.rotation.y), Math.cos(p.r - o.rotation.y))
    o.rotation.y += diff * k
    moving.current = p.moving
  })
  return <Traveller color={peer.color ?? '#3d6bd1'} objectRef={obj} movingRef={moving} />
}

/**
 * This visitor: moves from keys, the pad or a clicked target, up stairs and
 * into rooms; the camera follows behind, and comes in closer and higher while
 * indoors (the room's roof is lifted off meanwhile).
 */
function Self({ scene, input, color, onMove, onNear, register, motion, selfPos, roof }) {
  const obj = useRef(null)
  const moving = useRef(false)
  const { camera } = useThree()
  const world = useMemo(() => worldOf(scene), [scene])
  const pos = useRef(spawnOf(scene))
  const nearRef = useRef(null)
  const look = useMemo(() => new THREE.Vector3(), [])
  const reach = scene.radius + CAMERA_MARGIN
  useEffect(() => { register('self', obj.current); return () => register('self', null) }, [register])
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const o = obj.current
    if (!o) return
    const keyDir = keyDirection(input.current.keys, input.current.yaw)
    if (keyDir) input.current.target = null
    const dir = keyDir ?? towards(pos.current, input.current.target)
    if (!dir && input.current.target) input.current.target = null
    moving.current = Boolean(dir)
    if (dir) {
      const speed = input.current.keys.run ? RUN_SPEED : WALK_SPEED
      // Small sub-steps, so a fast frame never skips a wall or a stair.
      let next = pos.current
      const n = Math.ceil((speed * dt) / 0.12)
      for (let k = 0; k < n; k++) next = step(world, next, dir, (speed * dt) / n)
      if (next.x === pos.current.x && next.z === pos.current.z) input.current.target = null // walked into something: stop
      pos.current = next
      o.rotation.y = Math.atan2(dir.x, dir.z)
    }
    const p = pos.current
    selfPos.current = p
    // Climbing follows the stairs; a drop off a ledge falls quickly rather than jumping.
    const fall = 1 - Math.exp(-dt * 14)
    o.position.set(p.x, p.y >= o.position.y ? p.y : o.position.y + (p.y - o.position.y) * fall, p.z)
    onMove(p.x, p.z, o.rotation.y, moving.current, p.y)

    const spot = nearestSpot(p, scene)
    if ((spot?.id ?? null) !== nearRef.current) { nearRef.current = spot?.id ?? null; onNear(spot) }
    const room = roomAt(p, scene)
    roof.current = room?.roof ?? null

    // Third-person camera: behind, above, turned by dragging; eased unless motion is off.
    // It stays near the grounds, so the town around never gets between it and the visitor.
    const indoors = Boolean(room)
    const yaw = input.current.yaw
    const pitch = indoors ? Math.max(input.current.pitch, 0.95) : input.current.pitch
    const distance = indoors ? Math.min(input.current.distance, 6) : input.current.distance
    const d = cameraReach(p, Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), distance, reach)
    const cx = p.x + Math.sin(yaw) * Math.cos(pitch) * d
    const cz = p.z + Math.cos(yaw) * Math.cos(pitch) * d
    const cy = o.position.y + Math.max(1.2, 1.2 + Math.sin(pitch) * d)
    const k = motion ? 1 - Math.exp(-dt * 6) : 1
    camera.position.x += (cx - camera.position.x) * k
    camera.position.y += (cy - camera.position.y) * k
    camera.position.z += (cz - camera.position.z) * k
    look.set(p.x, o.position.y + 1.1, p.z)
    camera.lookAt(look)
  })
  return <Traveller color={color} objectRef={obj} movingRef={moving} />
}

// ── Effects people trigger ──────────────────────────────────────────────────

function Smoke({ at, born }) {
  const g = useRef(null)
  useFrame(() => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    g.current.children.forEach((puff, i) => {
      const local = (t * 0.6 + i / 6) % 1
      puff.position.set(Math.sin(local * 6 + i) * 0.15, 1.2 + local * 2.6, Math.cos(local * 5 + i) * 0.1)
      puff.scale.setScalar(0.15 + local * 0.5)
      puff.material.opacity = (1 - local) * 0.45 * Math.min(1, (10 - t) / 2)
    })
  })
  return <group ref={g} position={at}>{Array.from({ length: 6 }, (_, i) => <mesh key={i}><sphereGeometry args={[0.5, 10, 8]} /><meshStandardMaterial color="#efeae0" transparent opacity={0.4} depthWrite={false} /></mesh>)}</group>
}

function FloatingLantern({ at, born, angle, dir = [0, -1], water = 0.2 }) {
  const g = useRef(null)
  useFrame(() => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    // Set down on the water just beyond the spot, then drifting away (`dir`), spread a little by `angle`.
    const dx = dir[0] + Math.sin(angle) * Math.abs(dir[1]) * 0.6, dz = dir[1] + Math.sin(angle) * Math.abs(dir[0]) * 0.6
    g.current.position.set(at[0] + dir[0] * 1.6 + dx * t * 0.3, water + Math.sin(t * 2) * 0.03, at[2] + dir[1] * 1.6 + dz * t * 0.3)
    g.current.scale.setScalar(Math.max(0, Math.min(1, (20 - t) / 3)))
  })
  return (
    <group ref={g}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.3, 8]} /><meshStandardMaterial color={PAL.lotus} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 0.18, 0]}><cylinderGeometry args={[0.12, 0.1, 0.25, 12]} /><meshStandardMaterial color="#ffb347" emissive="#ff8a1e" emissiveIntensity={1.8} transparent opacity={0.95} /></mesh>
    </group>
  )
}

function Ripples({ at, born }) {
  const g = useRef(null)
  useFrame(() => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    g.current.children.forEach((ring, i) => {
      const local = Math.max(0, t - i * 0.35)
      ring.scale.setScalar(1 + local * 4)
      ring.material.opacity = Math.max(0, 0.8 - local * 0.4)
    })
  })
  return <group ref={g} position={[at[0], at[1] + 1.0, at[2]]}>{[0, 1, 2].map((i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.5, 0.58, 40]} /><meshBasicMaterial color="#e2a93b" transparent side={THREE.DoubleSide} /></mesh>)}</group>
}

function DragonFire({ at, born }) {
  const g = useRef(null)
  useFrame(({ clock }) => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    g.current.visible = t < 3
    g.current.scale.set(1 + Math.sin(clock.elapsedTime * 30) * 0.08, 1, 1 + Math.sin(clock.elapsedTime * 27) * 0.08)
  })
  return (
    <group ref={g} position={at} rotation={[Math.PI / 2, 0, 0]} scale={2.2}>
      <mesh position={[0, 0.9, 0]}><coneGeometry args={[0.45, 1.8, 16, 1, true]} /><meshBasicMaterial color="#ffb02e" transparent opacity={0.85} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 0.6, 0]}><coneGeometry args={[0.25, 1.2, 12, 1, true]} /><meshBasicMaterial color="#fff1a8" transparent opacity={0.9} side={THREE.DoubleSide} /></mesh>
      <pointLight color="#ff8a1e" intensity={30} distance={10} />
    </group>
  )
}

const EMOJI = new Map()
function emojiMap(e) {
  if (EMOJI.has(e)) return EMOJI.get(e)
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'); g.font = '96px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 70)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; EMOJI.set(e, t); return t
}
function RisingEmoji({ emoji, at, born, count = 4 }) {
  const g = useRef(null)
  const map = useMemo(() => emojiMap(emoji), [emoji])
  useFrame(() => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    g.current.children.forEach((sp, i) => {
      const local = Math.max(0, t - i * 0.35)
      sp.position.set(Math.sin(local * 2 + i) * 0.6, 1.6 + local * 0.9, Math.cos(local * 2 + i) * 0.3)
      sp.material.opacity = Math.max(0, 1 - local / 3)
    })
  })
  return <group ref={g} position={at}>{Array.from({ length: count }, (_, i) => <sprite key={i} scale={0.6}><spriteMaterial map={map} transparent depthWrite={false} /></sprite>)}</group>
}

function Effect({ effect, scene }) {
  const spot = scene.spots.find((s) => s.id === effect.spot)
  if (!spot) return null
  const w = spotPosition(spot)
  const at = [w.x, w.y, w.z]
  if (spot.kind === 'incense') return <Smoke at={at} born={effect.born} />
  if (spot.kind === 'lantern') return <FloatingLantern at={at} born={effect.born} angle={effect.angle} dir={spot.dir} water={scene.ground === 'water' ? 0.1 : 0.22} />
  if (spot.kind === 'drum') return <Ripples at={at} born={effect.born} />
  if (spot.kind === 'fire') return <DragonFire at={scene.fireAt ?? [w.x, w.y + 3, w.z]} born={effect.born} />
  if (spot.kind === 'flute') return <RisingEmoji emoji="🎵" at={at} born={effect.born} />
  if (spot.kind === 'food') return <RisingEmoji emoji="🍜" at={at} born={effect.born} count={3} />
  return null
}

/** Name tags, chat bubbles and emoji over each traveller, as one DOM layer moved every frame. */
function TagProjector({ objects, tags }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    for (const [key, el] of tags.current) {
      const o = objects.current.get(key)
      if (!o || !el) { if (el) el.style.opacity = '0'; continue }
      o.getWorldPosition(v); v.y += 1.55
      v.project(camera)
      const hidden = v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1
      el.style.opacity = hidden ? '0' : '1'
      el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`
    }
  })
  return null
}

/** Click on the ground (not a drag) → walk there. */
function GroundClick({ input, selfPos }) {
  const { camera, gl } = useThree()
  useEffect(() => {
    const el = gl.domElement
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2()
    let down = null
    const onDown = (e) => { down = { x: e.clientX, y: e.clientY, yaw: input.current.yaw, pitch: input.current.pitch }; el.setPointerCapture?.(e.pointerId) }
    const onMove = (e) => {
      if (!down) return
      input.current.yaw = down.yaw - (e.clientX - down.x) * 0.006
      input.current.pitch = Math.max(0.12, Math.min(1.2, down.pitch + (e.clientY - down.y) * 0.004))
    }
    const onUp = (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
        const r = el.getBoundingClientRect()
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(ndc, camera)
        plane.constant = -(selfPos.current?.y ?? 0)
        if (ray.ray.intersectPlane(plane, hit)) input.current.target = { x: hit.x, z: hit.z }
      }
      down = null
    }
    const onWheel = (e) => { input.current.distance = Math.max(4, Math.min(14, input.current.distance + Math.sign(e.deltaY) * 0.8)); e.preventDefault() }
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('wheel', onWheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('wheel', onWheel) }
  }, [camera, gl, input, selfPos])
  return null
}

/** In development, the renderer's load (draw calls, triangles, frame time) on the canvas element, for profiling. */
function PerfProbe() {
  const { gl } = useThree()
  const acc = useRef({ t: 0, n: 0 })
  useEffect(() => { gl.info.autoReset = false }, [gl])
  useFrame((_, dt) => {
    const a = acc.current
    a.t += dt; a.n += 1
    if (a.t > 1) {
      const r = gl.info.render
      Object.assign(gl.domElement.dataset, { calls: Math.round(r.calls / a.n), tris: Math.round(r.triangles / a.n), fps: Math.round(a.n / a.t), geos: gl.info.memory.geometries, progs: gl.info.programs?.length ?? 0 })
      a.t = 0; a.n = 0
      gl.info.reset()
    }
  })
  return null
}

/**
 * The walkable scene. `input` is a ref the page shares: { keys, yaw, pitch,
 * distance, target }. Tags (name, bubble) are DOM elements the page renders;
 * the scene only moves them.
 */
// A machine that could not keep up once is started on the light settings next time.
const LOW_KEY = 'foodtrip.3d.low'
const startsLow = () => { try { return localStorage.getItem(LOW_KEY) === '1' } catch { return false } }

export default function PlaceScene({ landmark, scene, dark, motion, input, selfColor, peers, positions, effects, onMove, onNear, nearSpotId, tagRefs, objectRefs, onCanvas }) {
  const spawn = useMemo(() => spawnOf(scene), [scene])
  const selfPos = useRef(spawn)
  const roof = useRef(null)
  const register = useMemo(() => (key, obj) => { if (obj) objectRefs.current.set(key, obj); else objectRefs.current.delete(key) }, [objectRefs])
  const R = scene.radius
  // Light settings when frames drop: native resolution and no sun shadows (the shadow pass draws the scene twice).
  const [low, setLow] = useState(startsLow)
  const goLow = () => { setLow(true); try { localStorage.setItem(LOW_KEY, '1') } catch { /* private mode */ } }
  const goHigh = () => { setLow(false); try { localStorage.removeItem(LOW_KEY) } catch { /* private mode */ } }
  return (
    <Canvas shadows="percentage" dpr={low ? 1 : [1, 1.75]} camera={{ position: [spawn.x, spawn.y + 6, spawn.z + 9], fov: 50, near: 0.1, far: 600 }} gl={{ antialias: true, preserveDrawingBuffer: true }}
      onCreated={({ gl }) => onCanvas?.(gl.domElement)} aria-label={landmark.name.vi}>
      <fog attach="fog" args={[dark ? '#16242a' : '#efe6d4', R + 25, R + 140]} />
      <Sky dark={dark} />
      <hemisphereLight args={['#fff6e5', dark ? '#1d2a26' : '#8fb5a6', dark ? 0.55 : 0.85]} />
      <PerformanceMonitor onDecline={goLow} onIncline={goHigh} onFallback={goLow} flipflops={3} />
      <Sun selfPos={selfPos} dark={dark} low={low} />
      <RoofContext.Provider value={roof}>
        <Suspense fallback={null}>
          <Environment resolution={64} frames={1}>
            <Lightformer intensity={dark ? 0.6 : 1.2} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} color="#fff4dd" />
            <Lightformer intensity={0.6} position={[-10, 3, 6]} rotation-y={Math.PI / 2} scale={[10, 4, 1]} color="#ffd9b0" />
          </Environment>
          {/* Everything that stands still, drawn as a few merged meshes; rebuilt when the theme changes. */}
          <StaticBatch key={`${landmark.id}-${dark}-${motion}`} detail>
            <Surroundings id={landmark.id} scene={scene} dark={dark} motion={motion} />
            <Grounds scene={scene} dark={dark} />
            <Walkable id={landmark.id} dark={dark} motion={motion} />
          </StaticBatch>
          {scene.spots.map((s) => <Spot key={s.id} spot={s} near={nearSpotId === s.id} />)}
          {effects.map((e) => <Effect key={e.id} effect={e} scene={scene} />)}
          <Self scene={scene} input={input} color={selfColor} onMove={onMove} onNear={onNear} register={register} motion={motion} selfPos={selfPos} roof={roof} />
          {peers.map((p) => <Peer key={p.key} peer={p} positions={positions} register={register} spawn={spawn} />)}
        </Suspense>
      </RoofContext.Provider>
      <GroundClick input={input} selfPos={selfPos} />
      <TagProjector objects={objectRefs} tags={tagRefs} />
      {import.meta.env.DEV && <PerfProbe />}
    </Canvas>
  )
}
