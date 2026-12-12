import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, Environment, Float, Lightformer, Line } from '@react-three/drei'
import LandmarkModel from './LandmarkModel.jsx'
import { ISLANDS, LANDMARKS, VIETNAM_OUTLINE } from '../../data/landmarks.js'
import { project } from '../../lib/geo3d.js'
import { mountainGeometry } from '../../lib/landmarkGeometry.js'
import { ArrowClockwise, ArrowCounterClockwise, House, Minus, Plus } from '@phosphor-icons/react'
import { useSceneAssets } from './useSceneAssets.js'

// Where each landmark's miniature stands: its real spot, moved by `display`, on a raised plinth.
const PLINTH_Y = 0.55
const MODEL_SCALE = 0.62
const STANDS = Object.fromEntries(LANDMARKS.map((l) => {
  const [x, z] = project(l.location)
  return [l.id, { ground: [x, 0.16, z], stand: [x + (l.display?.dx ?? 0), PLINTH_Y, z + (l.display?.dz ?? 0)] }]
}))

const OVERVIEW = { position: [7.5, 15, 12], target: [1.2, 0, 0.6] }
const OVERVIEW_PORTRAIT = { position: [3.5, 27, 13], target: [0.6, 0, 0.2] }

function palette(dark) {
  return dark
    ? { sea: '#16313a', land: '#4d7a5c', landSide: '#2f5240', plinth: '#2a3a36', ring: '#ffb27a', line: '#9bb8ae', island: '#5f8f6f', bg: '#101a18' }
    : { sea: '#a0bdbe', land: '#91a77b', landSide: '#718863', plinth: '#eee6d5', ring: '#d78450', line: '#6b7f78', island: '#8eaa7d', bg: '#eee6d7' }
}

function VietnamLand({ colors }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape(VIETNAM_OUTLINE.map(([lat, lng]) => { const [x, z] = project({ lat, lng }); return new THREE.Vector2(x, -z) }))
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 2, curveSegments: 1 })
    g.rotateX(-Math.PI / 2)
    return g
  }, [])
  return (
    <mesh geometry={geometry} receiveShadow castShadow>
      <meshStandardMaterial color={colors.land} roughness={0.95} />
    </mesh>
  )
}

/** Whether a (lat, lng) lies inside the outline (ray casting). */
function onLand(lat, lng) {
  let hit = false
  for (let i = 0, j = VIETNAM_OUTLINE.length - 1; i < VIETNAM_OUTLINE.length; j = i++) {
    const [ai, bi] = VIETNAM_OUTLINE[i], [aj, bj] = VIETNAM_OUTLINE[j]
    if ((ai > lat) !== (aj > lat) && lng < ((bj - bi) * (lat - ai)) / (aj - ai) + bi) hit = !hit
  }
  return hit
}

// The mountain ranges, roughly: Hoàng Liên Sơn and the north, then the Trường Sơn along the west.
const RANGES = [[22.3, 103.8, 0.8], [21.9, 104.9, 0.6], [22.6, 105.6, 0.5], [19.8, 104.9, 0.45], [18.3, 105.6, 0.45], [16.4, 107.1, 0.4], [15.0, 108.0, 0.45], [14.0, 108.0, 0.5], [12.2, 108.3, 0.45]]

/**
 * Forests and mountains over the land, as two instanced meshes (a few hundred
 * trees in one draw call), placed the same way on every visit.
 */
function LandDecor({ dark }) {
  const { trees, peaks } = useMemo(() => {
    let seed = 42
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
    const avoid = LANDMARKS.map((l) => project(l.location))
    const near = (x, z, r) => avoid.some(([ax, az]) => Math.hypot(ax - x, az - z) < r)
    const trees = [], peaks = []
    for (let n = 0; n < 4000 && trees.length < 360; n++) {
      const lat = 8.7 + rand() * 14.6, lng = 102.2 + rand() * 7.2
      if (!onLand(lat, lng)) continue
      const [x, z] = project({ lat, lng })
      if (!near(x, z, 0.28)) trees.push([x, z, 0.6 + rand() * 0.7, rand() * 6])
    }
    for (const [lat, lng, spread] of RANGES) {
      for (let k = 0; k < 7; k++) {
        const la = lat + (rand() - 0.5) * spread, ln = lng + (rand() - 0.5) * spread
        if (!onLand(la, ln)) continue
        const [x, z] = project({ lat: la, lng: ln })
        if (!near(x, z, 0.35)) peaks.push([x, z, 0.18 + rand() * 0.28])
      }
    }
    return { trees, peaks }
  }, [])
  const treeRef = useRef(null), trunkRef = useRef(null), peakRef = useRef(null)
  const mountain = useMemo(() => mountainGeometry(4).scale(0.2, 0.3, 0.2).translate(0, -0.15, 0), [])
  const trunk = useMemo(() => new THREE.CylinderGeometry(0.009, 0.013, 0.12, 5).translate(0, -0.04, 0), [])
  useEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
    trees.forEach(([x, z, s, r], i) => {
      m.compose(new THREE.Vector3(x, 0.18 + 0.1 * s, z), q.setFromEuler(e.set(0, r, 0)), new THREE.Vector3(s, s, s))
      treeRef.current?.setMatrixAt(i, m)
      trunkRef.current?.setMatrixAt(i, m)
      treeRef.current?.setColorAt(i, new THREE.Color(i % 3 === 0 ? '#71814c' : i % 3 === 1 ? '#526e43' : '#3f5a39'))
    })
    peaks.forEach(([x, z, h], i) => {
      m.compose(new THREE.Vector3(x, 0.18 + h / 2, z), q.setFromEuler(e.set(0, i, 0)), new THREE.Vector3(1, h / 0.3, 1))
      peakRef.current?.setMatrixAt(i, m)
    })
    if (treeRef.current) treeRef.current.instanceMatrix.needsUpdate = true
    if (treeRef.current?.instanceColor) treeRef.current.instanceColor.needsUpdate = true
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true
    if (peakRef.current) peakRef.current.instanceMatrix.needsUpdate = true
  }, [trees, peaks])
  return (
    <group>
      <instancedMesh ref={treeRef} args={[null, null, trees.length]} castShadow>
        <sphereGeometry args={[0.065, 8, 6]} />
        <meshStandardMaterial color={dark ? '#b4c5b2' : '#ffffff'} roughness={1} />
      </instancedMesh>
      <instancedMesh ref={trunkRef} args={[trunk, null, trees.length]}>
        <meshStandardMaterial color={dark ? '#4b4735' : '#756246'} roughness={1} />
      </instancedMesh>
      <instancedMesh ref={peakRef} args={[mountain, null, peaks.length]} castShadow receiveShadow>
        <meshStandardMaterial color={dark ? '#3d5f48' : '#7d8a69'} roughness={0.95} />
      </instancedMesh>
    </group>
  )
}

function Islands({ colors }) {
  return ISLANDS.map((island) => {
    const [x, z] = project(island)
    return (
      <group key={island.id} position={[x, 0, z]}>
        {(island.group ? [[0, 0], [0.28, 0.12], [-0.2, 0.22], [0.12, -0.25]] : [[0, 0]]).map(([dx, dz], i) => (
          <mesh key={i} position={[dx, 0.06, dz]} receiveShadow>
            <cylinderGeometry args={[island.r * (i ? 0.6 : 1), island.r * (i ? 0.7 : 1.1), 0.12, 18]} />
            <meshStandardMaterial color={colors.island} roughness={0.95} />
          </mesh>
        ))}
      </group>
    )
  })
}

function Landmark({ landmark, selected, hovered, onHover, onSelect, colors, motion }) {
  const { ground, stand } = STANDS[landmark.id]
  const ring = useRef(null)
  useFrame((_, dt) => { if (ring.current && motion) ring.current.rotation.z += dt * (hovered || selected ? 1.2 : 0.3) })
  const lifted = hovered || selected
  const body = (
    <group position={stand} scale={lifted ? 1.08 : 1}
      onPointerOver={(e) => { e.stopPropagation(); onHover(landmark.id); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { onHover(null); document.body.style.cursor = '' }}
      onClick={(e) => { e.stopPropagation(); onSelect(landmark.id) }}>
      <mesh position={[0, -0.05, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.78, 0.84, 0.1, 40]} />
        <meshStandardMaterial color={colors.plinth} roughness={0.6} />
      </mesh>
      <mesh ref={ring} position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, lifted ? 0.9 : 0.84, 48, 1, 0, Math.PI * 1.6]} />
        <meshBasicMaterial color={colors.ring} transparent opacity={lifted ? 0.95 : 0.45} />
      </mesh>
      <group scale={MODEL_SCALE}><LandmarkModel kind={landmark.model} motion={motion} /></group>
    </group>
  )
  return (
    <group>
      <Line points={[ground, [stand[0], stand[1] - 0.1, stand[2]]]} color={colors.line} lineWidth={1} dashed dashSize={0.08} gapSize={0.06} />
      <mesh position={ground}><sphereGeometry args={[0.06, 12, 12]} /><meshStandardMaterial color={colors.ring} /></mesh>
      {motion ? <Float speed={selected ? 0 : 1.6} rotationIntensity={0} floatIntensity={selected ? 0 : 0.35}>{body}</Float> : body}
    </group>
  )
}

/** Moves the camera to the overview or to a landmark (smoothly, unless motion is off). */
function CameraRig({ selectedId, motion, controlsRef, resetKey }) {
  const { size } = useThree()
  const wide = size.width >= 768
  const portrait = size.height > size.width * 1.15
  useEffect(() => {
    const c = controlsRef.current
    if (!c) return
    if (!selectedId) {
      // A tall phone screen needs the camera further back to fit the whole country.
      const view = portrait ? OVERVIEW_PORTRAIT : OVERVIEW
      c.setFocalOffset(0, 0, 0, motion)
      c.setLookAt(...view.position, ...view.target, motion)
      return
    }
    const [x, y, z] = STANDS[selectedId].stand
    // The panel covers the right (desktop) or the bottom (phone): shift the view so the model shows beside it.
    if (wide) {
      c.setFocalOffset(0.75, 0, 0, motion)
      c.setLookAt(x + 1.6, y + 1.5, z + 2.4, x, y + 0.35, z, motion)
    } else {
      c.setFocalOffset(0, 1.25, 0, motion)
      c.setLookAt(x + 2.2, y + 2.8, z + 3.7, x, y + 0.35, z, motion)
    }
  }, [selectedId, motion, controlsRef, wide, portrait, resetKey])
  return null
}

function ContextGuard({ onError }) {
  const { gl } = useThree()
  useEffect(() => {
    const canvas = gl.domElement
    const lost = (event) => { event.preventDefault(); onError?.() }
    canvas.addEventListener('webglcontextlost', lost)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [gl, onError])
  return null
}

/** Reduced motion can render on demand; keep Bến Thành's real clock current. */
function ClockPulse({ motion }) {
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    if (motion) return undefined
    const timer = setInterval(invalidate, 1000)
    return () => clearInterval(timer)
  }, [motion, invalidate])
  return null
}

/** Where each explorer stands: spread along the front of their landmark's plinth. */
function placeExplorers(explorers) {
  const byLandmark = {}
  for (const e of explorers) if (e.landmark && STANDS[e.landmark]) (byLandmark[e.landmark] ??= []).push(e)
  const placed = []
  for (const [id, group] of Object.entries(byLandmark)) {
    const [x, y, z] = STANDS[id].stand
    group.forEach((e, i) => {
      const a = Math.PI / 2 + (i - (group.length - 1) / 2) * 0.42
      placed.push({ ...e, at: [x + Math.cos(a) * 0.6, y + 0.0, z + Math.sin(a) * 0.6] })
    })
  }
  return placed
}

/** A small traveller in a nón lá, in the visitor's colour. */
function Avatar({ at, color, motion, phase }) {
  const g = useRef(null)
  useFrame(({ clock }) => { if (g.current && motion) g.current.position.y = at[1] + Math.abs(Math.sin(clock.elapsedTime * 2.2 + phase)) * 0.035 })
  return (
    <group ref={g} position={at}>
      <mesh position={[0, 0.07, 0]} castShadow><capsuleGeometry args={[0.04, 0.06, 6, 12]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>
      <mesh position={[0, 0.16, 0]} castShadow><sphereGeometry args={[0.035, 14, 12]} /><meshStandardMaterial color="#f0c9a0" roughness={0.7} /></mesh>
      <mesh position={[0, 0.2, 0]} castShadow><coneGeometry args={[0.065, 0.04, 18]} /><meshStandardMaterial color="#e9d6a0" roughness={0.8} /></mesh>
    </group>
  )
}

const EMOJI_TEXTURES = new Map()
function emojiTexture(emoji) {
  if (EMOJI_TEXTURES.has(emoji)) return EMOJI_TEXTURES.get(emoji)
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  g.font = '96px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText(emoji, 64, 70)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  EMOJI_TEXTURES.set(emoji, t)
  return t
}

/** An emoji that rises from a landmark and fades in about three seconds. */
function Reaction({ reaction, motion }) {
  const sprite = useRef(null)
  const map = useMemo(() => emojiTexture(reaction.emoji), [reaction.emoji])
  const [x, y, z] = STANDS[reaction.landmark]?.stand ?? [0, 0, 0]
  useFrame(() => {
    const sp = sprite.current
    if (!sp) return
    const t = (performance.now() - reaction.born) / 1000
    sp.position.set(x + reaction.dx, y + 0.75 + (motion ? t * 0.18 : 0.15), z + reaction.dz)
    sp.material.opacity = Math.max(0, Math.min(1, (3.2 - t) / 1.2))
    sp.scale.setScalar(0.15 * Math.min(1, 0.4 + t * 2.5))
  })
  return <sprite ref={sprite}><spriteMaterial map={map} transparent depthWrite={false} /></sprite>
}

const LANTERN_LIFE_MS = 9000

/** One paper lantern rising from a landmark, swaying, glowing, then fading out. */
function Lantern({ lantern, motion }) {
  const group = useRef(null)
  const glow = useRef(null)
  const [x, y, z] = STANDS[lantern.landmark]?.stand ?? [0, 0, 0]
  useFrame(() => {
    const g = group.current
    if (!g) return
    const t = (performance.now() - lantern.born) / 1000
    const rise = motion ? t * 0.2 : 0.3
    g.position.set(x + lantern.dx + (motion ? Math.sin(t * 1.3 + lantern.dx * 9) * 0.12 : 0), y + 0.45 + rise, z + lantern.dz)
    const fade = Math.max(0, Math.min(1, (LANTERN_LIFE_MS / 1000 - t) / 2.5))
    g.scale.setScalar(0.45 * Math.min(1, t * 3) * (0.8 + fade * 0.2))
    if (glow.current) glow.current.opacity = 0.35 * fade
    g.children.forEach((child) => { if (child.material && child.material !== glow.current) child.material.opacity = fade })
  })
  return (
    <group ref={group}>
      <mesh><cylinderGeometry args={[0.09, 0.075, 0.18, 14]} /><meshStandardMaterial color="#ff9a3d" emissive="#ff7a1a" emissiveIntensity={1.6} transparent /></mesh>
      <mesh position={[0, 0.1, 0]}><cylinderGeometry args={[0.05, 0.09, 0.03, 14]} /><meshStandardMaterial color="#b4532f" transparent /></mesh>
      <mesh><sphereGeometry args={[0.22, 16, 16]} /><meshBasicMaterial ref={glow} color="#ffb347" transparent opacity={0.35} depthWrite={false} /></mesh>
    </group>
  )
}

/**
 * Keeps the HTML labels over their 3D spots: one plain DOM layer (no React
 * root per label), moved every frame, at a fixed readable size.
 */
function LabelProjector({ items, refs }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    for (const item of items) {
      const el = refs.current.get(item.id)
      if (!el) continue
      v.set(...item.at).project(camera)
      const hidden = v.z < -1 || v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2
      el.style.opacity = hidden ? '0' : ''
      el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`
    }
  })
  return null
}

/**
 * The 3D explorer: Việt Nam as a raised map in the sea, the landmarks on
 * floating plinths joined to their real place, and a camera that flies to
 * whichever is chosen. Labels are HTML, so they stay sharp and readable.
 */
export default function Explore3DScene({ selectedId, onSelect, dark, motion, lang, onError, lanterns = [], explorers = [], selfKey = null, reactions = [] }) {
  useSceneAssets()
  const colors = palette(dark)
  const [hovered, setHovered] = useState(null)
  const controls = useRef(null)
  const [resetKey, setResetKey] = useState(0)
  useEffect(() => () => { document.body.style.cursor = '' }, [])
  const c = lang === 'vi'
    ? { controls: 'Điều khiển bản đồ', zoomIn: 'Phóng to', zoomOut: 'Thu nhỏ', left: 'Xoay trái', right: 'Xoay phải', reset: 'Đặt lại góc nhìn' }
    : { controls: 'Map controls', zoomIn: 'Zoom in', zoomOut: 'Zoom out', left: 'Rotate left', right: 'Rotate right', reset: 'Reset view' }
  const labelRefs = useRef(new Map())
  const placed = useMemo(() => placeExplorers(explorers), [explorers])
  const labels = useMemo(() => [
    ...LANDMARKS.map((l) => { const [x, y, z] = STANDS[l.id].stand; return { id: l.id, at: [x, y + 0.95, z], text: l.name, landmark: true } }),
    ...ISLANDS.map((i) => { const [x, z] = project(i); return { id: i.id, at: [x, 0.2, z + 0.35], text: i.name } }),
    ...placed.map((e) => ({ id: `who-${e.key}`, at: [e.at[0], e.at[1] + 0.3, e.at[2]], person: true, self: e.key === selfKey, color: e.color,
      text: e.key === selfKey ? { vi: 'Bạn', en: 'You' } : (e.name ? { vi: e.name, en: e.name } : e.fallback ?? { vi: 'Lữ khách', en: 'Traveller' }) })),
  ], [placed, selfKey])
  return (
    <div className="relative h-full w-full">
    <Canvas shadows="percentage" frameloop={motion || lanterns.length > 0 || reactions.length > 0 ? 'always' : 'demand'} dpr={[1, 1.75]} camera={{ position: OVERVIEW.position, fov: 40, near: 0.1, far: 200 }} gl={{ antialias: true }}
      onPointerMissed={() => onSelect(null)} aria-label={lang === 'vi' ? 'Bản đồ 3D Việt Nam' : '3D map of Việt Nam'}>
      <color attach="background" args={[colors.bg]} />
      <fog attach="fog" args={[colors.bg, 26, 60]} />
      <hemisphereLight args={['#fff6e5', dark ? '#1d2a26' : '#8fb5a6', dark ? 0.6 : 0.9]} />
      <directionalLight position={[8, 14, 6]} color={dark ? '#cfdaef' : '#fff0d6'} intensity={dark ? 1.2 : 1.8} castShadow shadow-mapSize={[2048, 2048]} shadow-radius={3}
        shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} shadow-bias={-0.0005} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2, -0.02, 0]} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color={colors.sea} roughness={0.35} metalness={0.05} />
      </mesh>
      <Suspense fallback={null}>
        <VietnamLand colors={colors} />
        <LandDecor dark={dark} />
        <Environment resolution={64} frames={1}>
          <Lightformer intensity={dark ? 0.6 : 1.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color="#fff4dd" />
          <Lightformer intensity={dark ? 0.4 : 0.8} position={[-6, 2, 4]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} color="#ffd9b0" />
          <Lightformer intensity={0.5} position={[6, 2, -4]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} color="#cfe8ff" />
        </Environment>
        <Islands colors={colors} />
        {LANDMARKS.map((l) => (
          <Landmark key={l.id} landmark={l} selected={selectedId === l.id} hovered={hovered === l.id} onHover={setHovered} onSelect={onSelect} colors={colors} motion={motion} />
        ))}
        {lanterns.map((lantern) => <Lantern key={lantern.id} lantern={lantern} motion={motion} />)}
        {placed.map((e, i) => <Avatar key={e.key} at={e.at} color={e.color ?? '#e8532f'} motion={motion} phase={i * 1.7} />)}
        {reactions.map((r) => <Reaction key={r.id} reaction={r} motion={motion} />)}
      </Suspense>
      <CameraControls ref={controls} makeDefault minDistance={2} maxDistance={30} maxPolarAngle={Math.PI * 0.46} smoothTime={0.6} />
      <CameraRig selectedId={selectedId} motion={motion} controlsRef={controls} resetKey={resetKey} />
      <ContextGuard onError={onError} />
      <ClockPulse motion={motion} />
      <LabelProjector items={labels} refs={labelRefs} />
    </Canvas>
    {/* Labels: hidden while a landmark is open (its panel names it). */}
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {labels.map((label) => (
        <span key={label.id} ref={(el) => { if (el) labelRefs.current.set(label.id, el); else labelRefs.current.delete(label.id) }}
          style={label.person ? { borderColor: label.color } : undefined}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full font-utility font-bold shadow-soft transition-[opacity,background-color,color] duration-300 will-change-transform ${selectedId && label.landmark ? '!opacity-0' : ''} ${label.person ? `border-2 px-1.5 py-0.5 text-[10px] ${label.self ? 'bg-ink text-paper' : 'bg-surface text-ink'}` : label.landmark ? `px-2.5 py-1 text-[11px] ${hovered === label.id ? 'bg-chili text-chili-ink' : 'bg-surface text-ink'}` : 'bg-surface/85 px-2 py-0.5 text-[10px] text-ink-muted'}`}>
          {label.text[lang]}
        </span>
      ))}
    </div>
    <div role="group" aria-label={c.controls} className={`explore-3d-controls ${selectedId ? 'is-selected' : ''}`}>
      {[
        [Plus, c.zoomIn, () => controls.current?.dolly(1.5, motion)],
        [Minus, c.zoomOut, () => controls.current?.dolly(-1.5, motion)],
        [ArrowCounterClockwise, c.left, () => controls.current?.rotate(-Math.PI / 6, 0, motion)],
        [ArrowClockwise, c.right, () => controls.current?.rotate(Math.PI / 6, 0, motion)],
        [House, c.reset, () => setResetKey((key) => key + 1)],
      ].map(([Icon, label, action]) => <button key={label} type="button" title={label} aria-label={label} onClick={action}><Icon size={18} /></button>)}
    </div>
    </div>
  )
}
