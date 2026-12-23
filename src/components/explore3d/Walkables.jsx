import { useContext, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Block, CurvedRoof, Lantern, Lotus, PAL, Painted } from './kit.jsx'
import { Karst, Sign } from './LandmarkModel.jsx'
import { Ball, Box, Cyl, DYNAMIC, Decor, Person, Water, glowMat, mat } from './parts.jsx'
import { RoofContext } from './roofs.js'
import StaticBatch from './StaticBatch.jsx'
import { ChamRelief, DoorSurround, DragonHead, TimberScreen } from './ArchitecturalDetails.jsx'
import { FloorMat, FlowerVase, TimberFrame, Vessel, WallLamp } from './RoomFurnishings.jsx'
import { SurfaceDetailContext } from './SurfaceDetailContext.js'
import { SCENES } from '../../data/landmarks.js'

const stairCount = (id, axis, low, high) => SCENES[id].floors.find(f => f.steps && (f.along ?? 'z') === axis && f.rect[axis === 'x' ? 0 : 1] === low && f.rect[axis === 'x' ? 2 : 3] === high).steps

/*
 * The landmarks at about life size, built to be walked into: one unit is
 * about 1.25 m. Each matches its layout in data/landmarks.js SCENES (floors,
 * walls, rooms), so what looks solid is solid and every stair can be climbed.
 * What covers a room sits in a <Roof>, lifted off while a visitor is inside so
 * the camera can see in.
 */

/** Hidden while the visitor is in a room under any of `names`. */
function Roof({ names, children }) {
  const detail = useContext(SurfaceDetailContext)
  const lifted = useContext(RoofContext)
  const g = useRef(null)
  useFrame(() => { if (g.current) g.current.visible = !names.includes(lifted.current) })
  // Its own batch, so lifting it off hides its merged meshes with it.
  return <group ref={g} userData={{ batch: true }}><StaticBatch detail={detail}>{children}</StaticBatch></group>
}

/** A railing from `from` to `to` (x, z) at height `y`: posts and a top bar. */
function Rail({ from, to, y = 0, h = 0.9, color = PAL.woodRed, every = 0.9 }) {
  const dx = to[0] - from[0], dz = to[1] - from[1]
  const len = Math.hypot(dx, dz), rot = Math.atan2(dx, dz)
  const n = Math.max(1, Math.round(len / every))
  return (
    <group position={[from[0], y, from[1]]} rotation={[0, rot, 0]}>
      <Box at={[0, h - 0.08, len / 2]} size={[0.12, 0.1, len]} color={color} />
      <Box at={[0, h * 0.4, len / 2]} size={[0.06, 0.06, len]} color={color} />
      {Array.from({ length: n + 1 }, (_, i) => <Box key={i} at={[0, 0, (len * i) / n]} size={[0.12, h, 0.12]} color={color} />)}
    </group>
  )
}

/** Steps from (x, z1, y1) to (x, z2, y2) along z (or along x when `alongX`), each a solid block down to `base`. */
function Steps({ x1, x2, z1, z2, y1, y2, n, tex = 'stone', color = '#d8cdb8', base = 0, alongX = false }) {
  return Array.from({ length: n }, (_, i) => {
    const t0 = i / n, t1 = (i + 1) / n
    const top = y1 + (y2 - y1) * (y2 > y1 ? t1 : t0)
    const a = alongX ? x1 + (x2 - x1) * t0 : z1 + (z2 - z1) * t0, b = alongX ? x1 + (x2 - x1) * t1 : z1 + (z2 - z1) * t1
    const lo = Math.min(a, b), hi = Math.max(a, b)
    const size = alongX ? [hi - lo + 0.01, top - base, Math.abs(z2 - z1)] : [Math.abs(x2 - x1), top - base, hi - lo + 0.01]
    const at = alongX ? [(lo + hi) / 2, base, (z1 + z2) / 2] : [(x1 + x2) / 2, base, (lo + hi) / 2]
    return <Block key={i} size={size} at={at} tex={tex} rx={size[0] / 2} ry={Math.max(0.3, size[1] / 2)} color={color} />
  })
}

/** A sloping slab, for ramps that are drawn smooth (a bridge's approach). */
function Slope({ x1, x2, z1, z2, y1, y2, thick = 0.4, color = '#9aa0a6' }) {
  const len = Math.hypot(z2 - z1, y2 - y1), angle = Math.atan2(y1 - y2, z2 - z1)
  return (
    <mesh position={[(x1 + x2) / 2, (y1 + y2) / 2 - thick / 2, (z1 + z2) / 2]} rotation={[angle, 0, 0]} material={mat(color)} receiveShadow castShadow>
      <boxGeometry args={[Math.abs(x2 - x1), thick, len]} />
    </mesh>
  )
}

/** A seated, gilded figure on a lotus throne, with a halo. */
function Statue({ at, scale = 1, gold = true, rot = 0 }) {
  const m = gold ? mat('#d9a43a', { metalness: 0.65, roughness: 0.3 }) : mat('#3a3430', { roughness: 0.6 })
  return (
    <group position={at} scale={scale} rotation={[0, rot, 0]}>
      <Cyl r={0.42} h={0.25} m={mat(PAL.lotus)} />
      <mesh material={m} position={[0, 0.55, 0]} scale={[0.32, 0.34, 0.26]}><capsuleGeometry args={[1, 1, 4, 12]} /></mesh>
      <Ball at={[0, 0.38, 0.12]} r={[0.42, 0.14, 0.3]} m={m} />
      <Ball at={[0, 1.18, 0]} r={0.17} m={m} />
      <Cyl at={[0, 1.3, 0]} r={0.07} h={0.12} m={m} />
      <mesh position={[0, 1.15, -0.12]} material={mat('#f2c85c', { metalness: 0.5, roughness: 0.3, side: THREE.DoubleSide })}><torusGeometry args={[0.32, 0.035, 8, 32]} /></mesh>
    </group>
  )
}

/** An altar table with candles, flowers and fruit. */
function Altar({ at, w = 1.8, d = 0.55, h = 0.9, dark }) {
  return (
    <group position={at}>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Block key={`${x}${z}`} size={[0.075, h, 0.075]} at={[x * (w / 2 - 0.06), 0, z * (d / 2 - 0.04)]} tex="wood" color="#aa7962" />))}
      <Block size={[w, h * 0.45, 0.035]} at={[0, h * 0.45, d / 2 - 0.02]} tex="wood" color="#a94c35" />
      <TimberScreen at={[0, h * 0.65, d / 2 + 0.005]} width={w * 0.75} height={h * 0.28} color="#c49d5a" />
      <Block at={[0, h, 0]} size={[w + 0.06, 0.05, d + 0.06]} tex="wood" />
      <Box at={[0, h - 0.025, d / 2 + 0.025]} size={[w, 0.035, 0.025]} color="#c49d5a" />
      {[-1, 1].map((s) => <group key={s} position={[s * w * 0.38, h + 0.06, 0]}><Cyl r={0.05} h={0.3} color="#f4efe2" /><Ball at={[0, 0.36, 0]} r={0.05} m={glowMat('#ffb347', true)} /></group>)}
      <Cyl at={[0, h + 0.06, 0.05]} r={0.12} h={0.14} color="#8a6a2a" />
      {[-1, 1].map((s) => <FlowerVase key={s} at={[s * w * 0.23, h + 0.06, -d * 0.1]} scale={0.45} />)}
      {[-0.13, 0.12].map((x, i) => <group key={x} position={[x, h + 0.06, d * 0.28]}>
        <Cyl r={0.1} h={0.018} color="#d9d5c3" />
        {[[-0.03, 0], [0.03, 0], [0, -0.03]].map(([px, pz], k) => <Ball key={k} at={[px, 0.05, pz]} r={0.04} color={i ? '#bca652' : '#bb764a'} />)}
      </group>)}
      {dark && <pointLight position={[0, h + 0.8, 0.6]} intensity={4} distance={5} color="#ffb35c" />}
    </group>
  )
}

/** Hanging red banners (cloth with gold edge). */
function Banners({ at, gap = 1, count = 2 }) {
  return Array.from({ length: count }, (_, i) => (
    <group key={i} position={[at[0] + (i - (count - 1) / 2) * gap, at[1], at[2]]}>
      <Box at={[0, -1.1, 0]} size={[0.32, 1.1, 0.03]} color="#b8372a" />
      <Box at={[0, -1.15, 0.02]} size={[0.22, 0.9, 0.01]} color={PAL.gold} />
    </group>
  ))
}

// ── Chùa Một Cột ────────────────────────────────────────────────────────────

function OnePillarPagoda({ dark }) {
  const lotus = useMemo(() => {
    let s = 7
    const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
    return Array.from({ length: 46 }, () => [(r() - 0.5) * 13, (r() - 0.5) * 13, r() > 0.6, 5 + r() * 4]).filter(([x, z]) => Math.hypot(x, z) > 1.4 && !(Math.abs(x) < 1.3 && z > 2))
  }, [])
  const wood = '#7a3a22'
  return (
    <group>
      {/* The square lotus pond and its stone rim. */}
      {[[0, -7.3, 15.2, 0.6], [0, 7.3, 15.2, 0.6]].map(([x, z, w, d], i) => <Block key={i} size={[w, 0.5, d]} at={[x, 0, z]} tex="stone" rx={8} ry={0.4} color="#d8cdb8" />)}
      {[[-7.3, 0], [7.3, 0]].map(([x, z], i) => <Block key={i} size={[0.6, 0.5, 14]} at={[x, 0, z]} tex="stone" rx={0.4} ry={8} color="#d8cdb8" />)}
      <Water size={[14, 14]} at={[0, 0.16, 0]} color={dark ? '#294e48' : '#597c6d'} />
      {lotus.map(([x, z, f, sc], i) => <Lotus key={i} at={[x, 0.18, z]} flower={f} scale={sc} />)}
      {/* The pillar, and the struts fanning out under the platform like a lotus stem's petals. */}
      <mesh position={[0, 1.7, 0]} castShadow><cylinderGeometry args={[0.62, 0.72, 3.4, 24]} /><meshStandardMaterial color="#b9b2a2" roughness={0.9} /></mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        return <mesh key={i} position={[Math.cos(a) * 1.1, 2.75, Math.sin(a) * 1.1]} rotation={[Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8]} castShadow material={mat(wood)}><boxGeometry args={[0.18, 1.6, 0.18]} /></mesh>
      })}
      <Block size={[5, 0.3, 5]} at={[0, 3.1, 0]} tex="wood" rx={3} ry={0.3} />
      {/* The railing round the platform, open at the stairs. */}
      <Rail from={[-2.42, -2.42]} to={[2.42, -2.42]} y={3.4} color={PAL.woodRed} />
      <Rail from={[-2.42, -2.42]} to={[-2.42, 2.42]} y={3.4} color={PAL.woodRed} />
      <Rail from={[2.42, -2.42]} to={[2.42, 2.42]} y={3.4} color={PAL.woodRed} />
      <Rail from={[-2.42, 2.42]} to={[-0.95, 2.42]} y={3.4} color={PAL.woodRed} />
      <Rail from={[0.95, 2.42]} to={[2.42, 2.42]} y={3.4} color={PAL.woodRed} />
      {/* The brick stairs from the pond's edge. */}
      <Steps x1={-0.9} x2={0.9} z1={9} z2={2.5} y1={0} y2={3.4} n={stairCount('chua-mot-cot','z',2.5,9)} tex="brick" color="#d08a6a" />
      {[-1, 1].map((s) => <Slope key={s} x1={s - 0.1} x2={s + 0.1} z1={9} z2={2.5} y1={0.8} y2={4.3} thick={0.8} color="#b05a3a" />)}
      {/* The shrine: lacquered walls, a door to the front, the Bodhisattva inside. */}
      {[[0, -1.425, 3, 0.15], [-1.425, 0, 0.15, 3], [1.425, 0, 0.15, 3]].map(([x, z, w, d], i) => <Block key={i} size={[w, 2.4, d]} at={[x, 3.4, z]} tex="wood" rx={2} ry={2} color="#c8553a" />)}
      {[-1, 1].map((s) => <Block key={s} size={[0.95, 2.4, 0.15]} at={[s * 1.025, 3.4, 1.425]} tex="wood" rx={1} ry={2} color="#c8553a" />)}
      <Block size={[1.1, 0.7, 0.15]} at={[0, 5.1, 1.425]} tex="wood" color="#c8553a" />
      <DoorSurround at={[0, 3.4, 1.52]} width={1.1} height={1.7} color="#703b28" />
      {[-1, 1].map((s) => <TimberScreen key={s} at={[s * 1.025, 4.65, 1.515]} width={0.7} height={1.35} color="#522e20" />)}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} at={[sx * 2.36, 3.4, sz * 2.36]} r={0.12} h={2.5} color={PAL.lacquer} />))}
      <Sign text="LIÊN HOA ĐÀI" at={[0, 5.55, 1.51]} width={1.3} height={0.32} bg="#2b1a10" fg="#f2c85c" />
      <Box at={[0, 3.4, -1.07]} size={[1.8, 0.9, 0.55]} color={PAL.lacquer} />
      <Statue at={[0, 4.3, -1.05]} scale={0.95} />
      <Banners at={[0, 5.7, -1.3]} gap={1.6} />
      <Altar at={[0, 3.4, -0.55]} w={1.2} d={0.3} h={0.55} dark={dark} />
      <FloorMat at={[0, 3.415, 0.75]} size={[0.8, 0.6]} color="#9e8566" />
      <Roof names={['shrine']}><TimberFrame at={[0, 5.65, 0]} width={2.85} depth={2.8} /></Roof>
      <pointLight position={[0, 5.2, 0.3]} intensity={dark ? 6 : 2.5} distance={4} color="#ffcf8a" />
      <Roof names={['shrine']}>
        <Box at={[0, 5.8, 0]} size={[3.1, 0.12, 3.1]} color="#5a2a18" />
        <CurvedRoof width={5.8} depth={5.8} height={1.7} lift={0.75} at={[0, 5.85, 0]} />
        {[[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]].map(([x, z]) => <Lantern key={`${x}${z}`} at={[x, 5.5, z]} size={0.18} glow={dark ? 1.8 : 0.6} />)}
      </Roof>
    </group>
  )
}

// ── Ngọ Môn, Huế ────────────────────────────────────────────────────────────

function TunnelArch({ x, w, z }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 3.4 - w / 2, 0]} material={mat('#7d7868')}><torusGeometry args={[w / 2 + 0.15, 0.22, 8, 24, Math.PI]} /></mesh>
    </group>
  )
}

function MeridianGate({ dark }) {
  const stone = '#9d978a'
  const segs = [[-20, -6.8], [-4.2, -1.8], [1.8, 4.2], [6.8, 20]]
  const tunnels = [[-6.8, -4.2], [-1.8, 1.8], [4.2, 6.8]]
  return (
    <group>
      {/* The base: solid between three tunnels, and the two wings reaching forward. */}
      {segs.map(([a, b]) => <Block key={a} size={[b - a, 4.2, 8]} at={[(a + b) / 2, 0, -2]} tex="stone" rx={(b - a) / 3} ry={1.4} color={stone} />)}
      {[-16, 16].map((x) => <Block key={x} size={[8, 4.2, 10]} at={[x, 0, 7]} tex="stone" rx={2.6} ry={1.4} color={stone} />)}
      {tunnels.flatMap(([a, b]) => [2.02, -6.02].map((z) => <TunnelArch key={`${a}${z}`} x={(a + b) / 2} w={b - a} z={z} />))}
      {tunnels.map(([a, b]) => <Box key={a} at={[(a + b) / 2, 0.01, -2]} size={[b - a, 0.02, 8]} color="#b9b1a0" />)}
      {/* Stairs up, inside the citadel. */}
      {[[8, 10.5], [-10.5, -8]].map(([a, b]) => <group key={a}>
        <Steps x1={a} x2={b} z1={-14} z2={-6} y1={0} y2={4.2} n={stairCount('ngo-mon-hue','z',-14,-6)} color="#c9c1ad" />
        <Slope x1={a - 0.3} x2={a} z1={-14} z2={-6} y1={0.9} y2={5.1} thick={0.9} color={stone} />
        <Slope x1={b} x2={b + 0.3} z1={-14} z2={-6} y1={0.9} y2={5.1} thick={0.9} color={stone} />
      </group>)}
      <Roof names={['gate']}>
        {tunnels.map(([a, b]) => <Block key={a} size={[b - a, 0.8, 8]} at={[(a + b) / 2, 3.4, -2]} tex="stone" rx={1} ry={0.3} color={stone} />)}
        <Box at={[0, 4.18, -2]} size={[40, 0.04, 8]} color="#c9c1ad" />
        {[-16, 16].map((x) => <Box key={x} at={[x, 4.18, 7]} size={[8, 0.04, 10]} color="#c9c1ad" />)}
        {/* The balustrade round the top. */}
        {[[[-12, 1.92], [12, 1.92]], [[-20, 11.92], [-12, 11.92]], [[12, 11.92], [20, 11.92]], [[-12.07, 2], [-12.07, 12]], [[12.07, 2], [12.07, 12]],
          [[-19.92, -6], [-19.92, 12]], [[19.92, -6], [19.92, 12]], [[-20, -5.92], [-10.5, -5.92]], [[-8, -5.92], [8, -5.92]], [[10.5, -5.92], [20, -5.92]]].map(([a, b], i) => <Rail key={i} from={a} to={b} y={4.2} h={0.8} color="#c9c1ad" every={1.2} />)}
        {/* The two wing pavilions. */}
        {[-1, 1].map((s) => <group key={s}>
          {[[12.07, 2.1], [19.92, 2.1], [12.07, 11.92], [19.92, 11.92]].map(([x, z]) => <Cyl key={`${x}${z}`} at={[s * x, 4.2, z]} r={0.18} h={3} color={PAL.lacquer} />)}
          <CurvedRoof width={9.4} depth={11.4} height={1.6} lift={0.6} tex="greenTiles" ridgeColor="#526956" at={[s * 16, 7.2, 7]} />
        </group>)}
        {[-14, -6, 6, 14].map((x) => <group key={x} position={[x, 4.2, 1.6]}><Cyl r={0.05} h={4} color="#ccc" /><Box at={[0.45, 3.3, 0]} size={[0.9, 0.6, 0.02]} color="#f2b705" /></group>)}
      </Roof>
      {/* Lầu Ngũ Phụng, the Five Phoenix Pavilion, walked into on the top. */}
      <Block size={[22, 0.12, 6]} at={[0, 4.2, -2]} tex="wood" rx={10} ry={3} />
      {[-10, -6, -2, 2, 6, 10].flatMap((x) => [-4.5, 0.5].map((z) => <Cyl key={`${x}${z}`} at={[x, 4.2, z]} r={0.22} h={4} color={PAL.lacquer} shadow />))}
      <Roof names={['pavilion', 'gate']}>
        {[-8, -4, 0, 4, 8].map((x) => <Lantern key={x} at={[x, 7.6, 0.55]} size={0.22} glow={dark ? 1.8 : 0.6} />)}
      </Roof>
      <Banners at={[0, 8.1, -4.4]} gap={3} count={4} />
      <Box at={[0, 4.2, -4.6]} size={[3, 0.5, 0.6]} color={PAL.lacquer} />
      <Roof names={['pavilion', 'gate']}><TimberFrame at={[0, 7.95, -2]} width={21.8} depth={5.8} color="#ae735b" /></Roof>
      {[-8, -4, 0, 4, 8].map((x) => <TimberScreen key={x} at={[x, 6.15, -4.58]} width={2.5} height={1.45} color="#ad8b4e" />)}
      <FloorMat at={[0, 4.335, -2]} size={[3, 3]} color="#978065" />
      <Roof names={['pavilion', 'gate']}>
        <Box at={[0, 8.2, -2]} size={[22.4, 0.3, 6.4]} color={PAL.lacquer} />
        <CurvedRoof width={25} depth={8.6} height={1.8} lift={0.7} gable tex="greenTiles" ridgeColor="#526956" at={[0, 8.5, -2]} />
        <Box at={[0, 9.4, -2]} size={[12, 1.4, 3.6]} color="#b8372a" />
        <CurvedRoof width={14} depth={5.6} height={1.5} lift={0.6} gable tex="goldTiles" ridgeColor="#c98f25" at={[0, 10.8, -2]} />
        <Sign text="NGỌ MÔN" at={[0, 9.9, -0.18]} width={2.6} height={0.7} bg="#1f3f8a" fg="#f2c85c" />
      </Roof>
    </group>
  )
}

// ── Cầu Rồng, Đà Nẵng ───────────────────────────────────────────────────────

function DragonBridge({ dark, motion }) {
  const { body, crest, head } = useMemo(() => {
    const pts = Array.from({ length: 81 }, (_, i) => {
      const u = i / 80
      return new THREE.Vector3(0, 3.3 + 6.4 * Math.abs(Math.sin(Math.PI * u * 2.5)) + (u > 0.9 ? (u - 0.9) * 4 : 0), -14.5 + 28 * u)
    })
    const curve = new THREE.CatmullRomCurve3(pts)
    const crestList = Array.from({ length: 60 }, (_, i) => { const t = 0.02 + (i / 60) * 0.94; return { p: curve.getPoint(t), tan: curve.getTangent(t) } })
    return { body: new THREE.TubeGeometry(curve, 300, 0.55, 14, false), crest: crestList, head: curve.getPoint(1) }
  }, [])
  const gold = mat('#f2b705', { metalness: 0.5, roughness: 0.35, emissive: '#f2b705', emissiveIntensity: dark ? 0.35 : 0 })
  const lights = useRef(null)
  useFrame(({ clock }) => {
    if (!lights.current || !motion || !dark) return
    lights.current.children.forEach((l, i) => { l.material = glowMat(['#ff5a5a', '#5ab0ff', '#7dff9a', '#f2b705'][Math.floor(clock.elapsedTime + i / 6) % 4], true) })
  })
  return (
    <group>
      {/* The deck over the river, its ramps down to both banks, piers into the water. */}
      <Box at={[0, 2.6, 0]} size={[8, 0.4, 28]} color="#8d949b" shadow />
      <Box at={[0, 3.0, 0]} size={[8, 0.01, 28]} color="#6d747b" />
      {[-2.2, 2.2].map((x) => Array.from({ length: 14 }, (_, i) => <Box key={`${x}${i}`} at={[x, 3.01, -13 + i * 2]} size={[0.12, 0.01, 1]} color="#f1eee4" />))}
      <Slope x1={-4} x2={4} z1={14} z2={22} y1={3} y2={0} color="#8d949b" />
      <Slope x1={-4} x2={4} z1={-22} z2={-14} y1={0} y2={3} color="#8d949b" />
      {[-10, -5, 0, 5, 10].flatMap((z) => [-2.6, 2.6].map((x) => <Cyl key={`${x}${z}`} at={[x, -0.5, z]} r={0.5} h={3.2} color="#9a9a94" />))}
      {[-1, 1].map((s) => <group key={s}>
        <Rail from={[s * 4.15, -14]} to={[s * 4.15, 14]} y={3} h={1.1} color="#d9dde0" every={2} />
        <Slope x1={s * 4.15 - 0.08} x2={s * 4.15 + 0.08} z1={14} z2={22} y1={4.1} y2={1.1} thick={1.1} color="#d9dde0" />
        <Slope x1={s * 4.15 - 0.08} x2={s * 4.15 + 0.08} z1={-22} z2={-14} y1={1.1} y2={4.1} thick={1.1} color="#d9dde0" />
      </group>)}
      <group ref={lights} userData={DYNAMIC}>{[-1, 1].flatMap((s) => [-12, -6, 0, 6, 12].map((z) => <mesh key={`${s}${z}`} position={[s * 4.15, 4.6, z]} material={glowMat('#fff2c2', dark)}><sphereGeometry args={[0.2, 10, 8]} /></mesh>))}</group>
      {[-1, 1].flatMap((s) => [-12, -6, 0, 6, 12].map((z) => <Cyl key={`p${s}${z}`} at={[s * 4.15, 3, z]} r={0.06} h={1.6} color="#555" />))}
      {/* The dragon, rising and dipping along the median, its head over the near bank. */}
      <Box at={[0, 3, 0]} size={[1, 0.5, 28]} color="#c9a233" />
      <mesh geometry={body} material={gold} castShadow />
      {crest.map(({ p, tan }, i) => <mesh key={i} position={[p.x, p.y + 0.6, p.z]} rotation={[Math.atan2(tan.y, tan.z) * -1 + 0.4, 0, 0]} material={gold}><coneGeometry args={[0.16, 0.6, 4]} /></mesh>)}
      <group position={[head.x, head.y, head.z]} rotation={[0, -Math.PI / 2, 0]} scale={10}><DragonHead /></group>
      <mesh position={[0, 3.9, -14.8]} rotation={[0.6, 0, 0]} material={gold}><coneGeometry args={[0.5, 1.8, 6]} /></mesh>
    </group>
  )
}

// ── Chùa Cầu, Hội An ────────────────────────────────────────────────────────

function JapaneseBridge({ dark }) {
  const colours = ['#e4442b', '#f2b705', '#e86a2a', '#8f3aa8', '#2f8f6f', '#2f6fb8']
  return (
    <group>
      {/* Stone embankments along the canal. */}
      {[-1, 1].map((s) => <Block key={s} size={[0.4, 0.35, 48]} at={[s * 4.2, 0, 0]} tex="stone" rx={0.2} ry={20} color="#a99f8a" />)}
      {/* Masonry under both ends, stone piers in the water, and the wooden floor. */}
      {[-1, 1].map((s) => <Block key={s} size={[3, 1.2, 3.6]} at={[s * 5.5, 0, 0]} tex="stone" rx={1.5} ry={0.6} color="#b8ad96" />)}
      {[-1.6, 1.6].map((x) => <Block key={x} size={[0.8, 1.2, 3.4]} at={[x, -0.2, 0]} tex="stone" rx={0.4} ry={0.6} color="#a99f8a" />)}
      <Block size={[14, 0.22, 3.6]} at={[0, 1.18, 0]} tex="wood" rx={8} ry={1} />
      <Block size={[4.4, 0.22, 3]} at={[0, 1.18, 3.3]} tex="wood" rx={3} ry={1} />
      {[-1.2, 1.2].map((x) => <Cyl key={x} at={[x, -0.2, 4.3]} r={0.22} h={1.4} color="#6b4a2e" />)}
      <Steps x1={-10} x2={-7} z1={-1.8} z2={1.8} y1={0} y2={1.4} n={stairCount('chua-cau','x',-10,-7)} alongX color="#cfc4b0" />
      <Steps x1={10} x2={7} z1={-1.8} z2={1.8} y1={0} y2={1.4} n={stairCount('chua-cau','x',7,10)} alongX color="#cfc4b0" />
      {/* Columns, railings, the temple's walls. */}
      {[-6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6].flatMap((x) => [-1.72, 1.72].map((z) => <Cyl key={`${x}${z}`} at={[x, 1.4, z]} r={0.13} h={2.7} color={PAL.lacquer} />))}
      <Rail from={[-7, -1.72]} to={[7, -1.72]} y={1.4} h={0.75} color={PAL.wood} />
      <Rail from={[-7, 1.72]} to={[-0.75, 1.72]} y={1.4} h={0.75} color={PAL.wood} />
      <Rail from={[0.75, 1.72]} to={[7, 1.72]} y={1.4} h={0.75} color={PAL.wood} />
      {[-5.5, -3.3, 3.3, 5.5].flatMap((x) => [-1, 1].map((s) => <TimberScreen key={`${x}${s}`} at={[x, 2.65, s * 1.74]} width={1.7} height={0.8} color="#67412c" />))}
      {[[-2.1, 3.3, 0.2, 3], [2.1, 3.3, 0.2, 3], [0, 4.7, 4.4, 0.2]].map(([x, z, w, d], i) => <Block key={i} size={[w, 2.8, d]} at={[x, 1.4, z]} tex="wood" rx={1} ry={1.5} color="#c8a080" />)}
      {[-1, 1].map((s) => <Block key={s} size={[1.4, 2.8, 0.2]} at={[s * 1.45, 1.4, 1.9]} tex="wood" rx={1} ry={1.5} color="#c8a080" />)}
      <Box at={[0, 1.4, 4.25]} size={[2, 1.2, 0.6]} color={PAL.lacquer} />
      <Statue at={[0, 2.6, 4.25]} scale={0.8} gold={false} />
      <Altar at={[0, 1.4, 3.7]} w={1.6} d={0.3} h={0.6} dark={dark} />
      <Roof names={['bridge']}><TimberFrame at={[0, 3.9, 0]} width={13.7} depth={3.4} color="#ad8063" /></Roof>
      <FloorMat at={[0, 1.415, 2.45]} size={[1.25, 0.7]} color="#8b7963" />
      <Banners at={[0, 4.0, 4.55]} gap={1.8} />
      <pointLight position={[0, 3.6, 3.2]} intensity={dark ? 5 : 2} distance={4} color="#ffcf8a" />
      <Sign text="CHÙA CẦU" at={[0, 3.55, 4.82]} width={1.8} height={0.42} bg="#2b1a10" fg="#f2c85c" />
      {[-1, 1].map((s) => <Sign key={s} text="LAI VIỄN KIỀU" at={[s * 7.05, 3.5, 0]} width={1.8} height={0.4} bg="#2b1a10" fg="#f2c85c" rotation={[0, s * Math.PI / 2, 0]} />)}
      {colours.concat(colours).map((c, i) => <Lantern key={i} at={[-6 + (i % 6) * 2.4, 3.6, i < 6 ? -1.9 : 1.9]} size={0.22} color={c} glow={dark ? 1.9 : 0.7} />)}
      <Roof names={['bridge']}>
        <Box at={[0, 4.1, 0]} size={[14.4, 0.15, 3.9]} color="#5a3a22" />
        <CurvedRoof width={16.5} depth={5.4} height={1.5} lift={0.45} gable at={[0, 4.15, 0]} color="#b7bec0" ridgeColor="#514034" />
        <CurvedRoof width={5.8} depth={4.2} height={1.4} lift={0.55} at={[0, 4.5, 3.3]} color="#cebbb0" ridgeColor="#594334" />
        <Box at={[0,5.69,0]} size={[15.9,0.1,0.3]} color="#bda884" />
        {[-1,1].map(side=><group key={side}>
          <Box at={[side*7.55,5.73,0]} size={[0.56,0.21,0.46]} color="#685446" />
          <Ball at={[side*7.55,6.04,0]} r={0.17} color="#c89146" />
        </group>)}
      </Roof>
    </group>
  )
}

// ── Tháp Bà Ponagar, Nha Trang ──────────────────────────────────────────────

/** A Cham tower: a square body of brick, then smaller tiers, then a finial; `open` gives it a real door and room. */
function ChamTower({ at, size, height, open = false, dark }) {
  const tiers = [[1, 0.5], [0.8, 0.17], [0.62, 0.14], [0.46, 0.1]]
  let y = 0
  const parts = []
  tiers.forEach(([w, h], i) => {
    const ww = size * w, hh = height * h
    const solid = !(open && i === 0)
    if (solid) parts.push(<Block key={i} size={[ww, hh, ww]} at={[0, y, 0]} tex="brick" rx={ww / 1.5} ry={hh / 1.5} />)
    parts.push(<Block key={`c${i}`} size={[ww * 1.08, hh * 0.08, ww * 1.08]} at={[0, y + hh * 0.92, 0]} color={PAL.brickDark} />)
    if (i > 0) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], k) => parts.push(<mesh key={`k${i}${k}`} position={[sx * ww * 0.5, y + hh, sz * ww * 0.5]} material={mat(PAL.brickDark)}><coneGeometry args={[ww * 0.07, hh * 0.6, 4]} /></mesh>))
    y += hh
  })
  return (
    <group position={at}>
      {parts}
      <ChamRelief size={size} height={height} />
      <mesh position={[0, y + height * 0.06, 0]} material={mat(PAL.brickDark)}><coneGeometry args={[size * 0.16, height * 0.12, 8]} /></mesh>
      {!open && <Box at={[0, 0, size / 2 + 0.01]} size={[size * 0.22, height * 0.22, 0.04]} color="#1a1210" />}
      {[-1, 1].map((s) => <Box key={s} at={[s * size * 0.32, 0, size / 2 + 0.02]} size={[size * 0.08, height * 0.42, 0.06]} color={PAL.brickDark} />)}
      {dark && !open && <pointLight position={[0, 1, size / 2 + 1]} intensity={2} distance={4} color="#ffb35c" />}
    </group>
  )
}

function Ponagar({ dark }) {
  return (
    <group>
      {/* The hill, its long stairs, and the pillar hall at its foot. */}
      <Block size={[28, 3, 19]} at={[0, 0, -6.5]} tex="stone" rx={10} ry={1.2} color="#a8977e" />
      <Box at={[0, 3, -6.5]} size={[27.8, 0.03, 18.8]} color={dark ? '#2f4a32' : '#8fae6a'} />
      <Steps x1={-2.5} x2={2.5} z1={10} z2={3} y1={0} y2={3} n={stairCount('thap-ba-ponagar','z',3,10)} tex="brick" color="#cf8a68" />
      {[-1, 1].map((s) => <Slope key={s} x1={s * 2.65 - 0.15} x2={s * 2.65 + 0.15} z1={10} z2={3} y1={0.8} y2={3.8} thick={0.8} color={PAL.brickDark} />)}
      {[-3.4, 3.4].flatMap((x) => [12, 14.5, 17, 19.5].map((z) => <group key={`${x}${z}`} position={[x, 0, z]}><Decor kind="pillar" /></group>))}
      {/* The Main Tower, walked into: the goddess Thiên Y A Na sits inside. */}
      <group position={[0, 3, -6]}>
        {[[0, -3.3, 8, 1.4], [-3.3, 0, 1.4, 8], [3.3, 0, 1.4, 8]].map(([x, z, w, d], i) => <Block key={i} size={[w, 3.4, d]} at={[x, 0, z]} tex="brick" rx={w / 1.5} ry={2} />)}
        {[-1, 1].map((s) => <Block key={s} size={[3.2, 3.4, 1.4]} at={[s * 2.4, 0, 3.3]} tex="brick" rx={2} ry={2} />)}
        <Box at={[0, 0.01, 0]} size={[5.2, 0.04, 5.2]} color="#6a4a3a" />
        <Box at={[0, 0, -1.95]} size={[2.4, 1.3, 1.3]} color="#5a3a2a" />
        <group position={[0, 1.3, -2.0]} scale={1.3}>
          <Statue at={[0, 0, 0]} gold={false} />
          {[-1, 1].flatMap((s) => [0.3, 0.6, 0.9].map((a) => <mesh key={`${s}${a}`} position={[s * 0.38, 0.75, 0.05]} rotation={[0, 0, s * (0.6 + a)]} material={mat('#3a3430')}><capsuleGeometry args={[0.05, 0.45, 3, 6]} /></mesh>))}
          <Box at={[0, 0.2, 0.08]} size={[0.75, 0.6, 0.35]} color="#e2a93b" />
        </group>
        <Altar at={[0, 0, -1.2]} w={1.6} d={0.3} h={0.6} dark={dark} />
        <FloorMat at={[0, 0.055, 0.5]} size={[1.5, 1.6]} color="#9c7e66" />
        {[-1, 1].map((s) => <group key={s} rotation={[0, s * Math.PI / 2, 0]}><WallLamp at={[0, 2.15, -2.53]} dark={dark} /></group>)}
        <pointLight position={[0, 3, -0.5]} intensity={dark ? 6 : 3} distance={6} color="#ffb35c" />
        <Roof names={['tower']}>
          <group position={[0, 3.4, 0]}>
            {[[0, -3.3, 8, 1.4], [-3.3, 0, 1.4, 8], [3.3, 0, 1.4, 8], [0, 3.3, 8, 1.4]].map(([x, z, w, d], i) => <Block key={i} size={[w, 5.6, d]} at={[x, 0, z]} tex="brick" rx={w / 1.5} ry={3} />)}
            <Box at={[0, 5.2, 0]} size={[5.2, 0.4, 5.2]} color="#5a3a2a" />
            <ChamTower at={[0, 5.6, 0]} size={6.4} height={10} />
          </group>
          <mesh position={[0, 3.9, 4.05]} material={mat(PAL.brickDark)}><coneGeometry args={[1.3, 1.6, 3]} /></mesh>
        </Roof>
        {[-1, 1].map((s) => <Box key={s} at={[s * 1.15, 0, 4.02]} size={[0.3, 3.4, 0.1]} color={PAL.brickDark} />)}
      </group>
      <ChamTower at={[-9, 3, -8]} size={5} height={12} dark={dark} />
      <ChamTower at={[8.5, 3, -7]} size={4} height={9.5} dark={dark} />
      <ChamTower at={[8, 3, -13.5]} size={4} height={7.5} dark={dark} />
    </group>
  )
}

// ── Chợ Bến Thành ───────────────────────────────────────────────────────────

const GOODS = ['#e4442b', '#2f6fb8', '#f2b705', '#2f8f6f', '#e889b0', '#7a5cd6', '#e86a2a', '#f8f4ea']
function StallBlock({ rect, i }) {
  const detail = useContext(SurfaceDetailContext)
  const [x1, z1, x2, z2] = rect
  const w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2
  const kind = i % 3
  return (
    <group position={[cx, 0, cz]}>
      <Block size={[w, 0.9, d]} tex="wood" rx={2} ry={0.5} color="#c4a789" />
      <Block at={[0, 0.9, 0]} size={[w + 0.1, 0.06, d + 0.1]} tex="wood" rx={2} ry={1} />
      {kind === 0 && Array.from({ length: 8 }, (_, k) => <group key={k} position={[-w / 2 + 0.4 + (k % 4) * (w - 0.8) / 3, 0.96, k < 4 ? -d / 4 : d / 4]}>
        {[0, 1, 2].map((layer) => <Block key={layer} at={[layer % 2 * 0.025, layer * 0.11, 0]} size={[0.6 - layer * 0.025, 0.1, 0.5]} tex="woven" rx={0.5} ry={0.5} color={GOODS[(k + i + layer) % GOODS.length]} />)}
      </group>)}
      {kind === 1 && [-1, 1].map((s) => <group key={s} position={[0, 0.96, s * d / 4]}>
        <Block at={[0, 0, 0]} size={[w - 0.3, 0.045, 0.65]} tex="wood" color="#ad9470" />
        {[-1, 1].map((side) => <Block key={side} at={[0, 0.04, side * 0.3]} size={[w - 0.3, 0.11, 0.045]} tex="wood" color="#c7ad82" />)}
      </group>)}
      {kind === 1 && Array.from({ length: 12 }, (_, k) => <Ball flat={!detail} key={k} at={[-w / 2 + 0.45 + (k % 6) * (w - 0.9) / 5, 1.08, k < 6 ? -d / 4 : d / 4]} r={0.2} color={['#e86a2a', '#7fb04e', '#f2b705', '#b8372a'][(k + i) % 4]} />)}
      {kind === 2 && Array.from({ length: 6 }, (_, k) => <group key={k} position={[-w / 2 + 0.6 + (k % 3) * (w - 1.2) / 2, 0.96, k < 3 ? -d / 4 : d / 4]}>
        <Vessel basket segments={detail ? 20 : 12} scale={1.25} color="#c7b48d" />
        <mesh position={[0, 0.37, 0]} scale={[0.285, 0.075, 0.285]}><sphereGeometry args={detail ? [1, 12, 8] : [1, 10, 5]} /><meshStandardMaterial color={['#b6a575', '#a35f35', '#647648'][k % 3]} roughness={1} /></mesh>
      </group>)}
      {kind === 0 && [-0.7, 0.7].map((x) => <group key={x}>
        {[0, 1, 2].map((layer) => <Block key={layer} at={[x, 0.96 + layer * 0.08, -d * 0.1]} size={[0.6, 0.08, 0.45]} tex="woven" color={GOODS[(i + layer + 2) % GOODS.length]} />)}
      </group>)}
      {kind === 2 && [-0.7, 0.7].map((x) => <Vessel key={x} at={[x, 0.96, d * 0.25]} scale={1.3} basket segments={detail ? 20 : 12} color="#c7b48d" />)}
      {[-1, 1].map((s) => <Cyl key={s} at={[s * (w / 2 - 0.1), 0.9, 0]} r={0.04} h={1.5} color="#555" />)}
      <Box at={[0, 2.4, 0]} size={[w, 0.05, d * 0.6]} color={GOODS[i % GOODS.length]} />
      <Sign text={['VẢI & THỔ CẨM', 'TRÁI CÂY', 'TRÀ & GIA VỊ'][kind]} at={[0, 2.15, d * 0.3 + 0.015]} width={Math.min(w - 0.3, 2.5)} height={0.32} bg="#514334" fg="#eee2c1" />
      <Ball at={[0, 2.25, 0]} r={0.12} m={glowMat('#fff2c2', true)} />
      <group position={[0, 0, d / 2 + 0.45]} rotation={[0, Math.PI, 0]}><Person look={i % 4 === 0 ? 'aodai' : 'visitor'} color={GOODS[(i + 3) % GOODS.length]} hat={i % 2 ? 'hair' : 'nonla'} /></group>
      
    </group>
  )
}

// The opaque market roof covers the stalls in the wide overview. Keep
// the interior mounted for instant zoom-in, but skip its entire matrix tree.
function MarketStalls() {
  const root = useRef(null)
  const detail = useContext(SurfaceDetailContext)
  useFrame(({camera}) => {
    const group = root.current
    if (!group) return
    const visible = !camera.userData.distantOrbit
    if (visible === group.visible) return
    group.visible = visible
    if (visible) delete group.updateMatrixWorld
    else group.updateMatrixWorld = () => {}
  })
  return <group ref={root}>
    <StaticBatch own detail={detail} cacheKey="market-stalls-v2">
      {MARKET_RECTS.map((r, i) => <StallBlock key={i} rect={r} i={i} />)}
    </StaticBatch>
  </group>
}

function BenThanhMarket({ dark }) {
  const wall = '#ead9a6'
  return (
    <group>
      <Block at={[0, 0.005, -11]} size={[36, 0.02, 26]} tex="paving" rx={9} ry={6.5} />
      {[-20, -10, 0].map((z) => <group key={z}>
        <Roof names={['market']}>
          <TimberFrame at={[0, 4.65, z]} width={34} depth={3.8} color="#bb9b7a" />
          <WallLamp at={[0, 4.4, z]} dark={dark} />
        </Roof>
        <pointLight position={[0, 4.2, z]} intensity={dark ? 5 : 2} distance={9} decay={2} color="#ffe2af" />
      </group>)}
      {/* Outer walls, the side doors, the back. */}
      {[[-11, 1.8, 14, 0.4], [11, 1.8, 14, 0.4], [0, -23.8, 36, 0.4]].map(([x, z, w, d], i) => <Block key={i} size={[w, 5.5, d]} at={[x, 0, z]} tex="plaster" rx={w / 2} ry={2} color={wall} />)}
      {[-1, 1].flatMap((s) => [[-18, 12], [-3.5, 11]].map(([z, len]) => <Block key={`${s}${z}`} size={[0.4, 5.5, len]} at={[s * 17.8, 0, z]} tex="plaster" rx={len / 2} ry={2} color={wall} />))}
      {[-1, 1].map((s) => <Box key={`l${s}`} at={[s * 17.8, 3.4, -10.5]} size={[0.4, 2.1, 3]} color={wall} />)}
      {[-15, -11, -7, 7, 11, 15].map((x) => <Box key={x} at={[x, 1.6, 2.02]} size={[1.6, 2.4, 0.04]} color="#2c3e4f" />)}
      <MarketStalls />
      {/* The clock tower over the south gate. */}
      {[-1, 1].map((s) => <Block key={s} size={[2.2, 10, 5]} at={[s * 2.9, 0, 4.5]} tex="plaster" rx={1.5} ry={5} color={wall} />)}
      <Roof names={['market']}>
        <Block size={[3.6, 5.8, 5]} at={[0, 4.2, 4.5]} tex="plaster" rx={1.5} ry={3} color={wall} />
        <Box at={[0, 4.2, 2.1]} size={[3.6, 0.15, 0.3]} color="#c9b48d" />
        <Sign text="BẾN THÀNH" at={[0, 6.8, 7.03]} width={6.4} height={1.2} bg="#1f3f8a" fg="#f8f4ea" />
        <Block size={[7, 4, 4.4]} at={[0, 10, 4.5]} tex="plaster" rx={2} ry={2} color={wall} />
        <group position={[0, 12, 6.75]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mat('#f8f4ea')}><cylinderGeometry args={[1.3, 1.3, 0.1, 36]} /></mesh>
          <mesh position={[0, 0, 0.02]} material={mat(PAL.gold)}><torusGeometry args={[1.3, 0.1, 6, 36]} /></mesh>
          <ClockHands />
        </group>
        <CurvedRoof width={8} depth={5.4} height={2.4} lift={0.3} at={[0, 14, 4.5]} />
        <group position={[0, 16.4, 4.5]}><Cyl r={0.06} h={3} color="#999" /><Box at={[0.6, 2.2, 0]} size={[1.2, 0.8, 0.02]} color="#da251d" /></group>
        {[-17.25, -4.75].map((z) => <CurvedRoof key={z} width={37} depth={13.4} height={2.6} lift={0.2} gable at={[0, 5.5, z]} color="#e8b4a0" />)}
      </Roof>
    </group>
  )
}

function ClockHands() {
  const hour = useRef(null), minute = useRef(null)
  useFrame(() => {
    // Real Việt Nam time (UTC+7), whatever the visitor's own time zone.
    const now = new Date(Date.now() + 7 * 3600e3)
    const m = now.getUTCMinutes() + now.getUTCSeconds() / 60
    const h = (now.getUTCHours() % 12) + m / 60
    if (minute.current) minute.current.rotation.z = -(m / 60) * Math.PI * 2
    if (hour.current) hour.current.rotation.z = -(h / 12) * Math.PI * 2
  })
  return (
    <group position={[0, 0, 0.08]}>
      <group ref={hour} userData={DYNAMIC}><Box at={[0, 0, 0]} size={[0.12, 0.6, 0.03]} color={PAL.dark} /></group>
      <group ref={minute} userData={DYNAMIC}><Box at={[0, 0, 0.02]} size={[0.07, 0.95, 0.03]} color={PAL.dark} /></group>
    </group>
  )
}

// Matches SCENES['cho-ben-thanh'] stalls.
const MARKET_RECTS = [[-15.8, -11.8], [-9.6, -5.6], [5.6, 9.6], [11.8, 15.8]].flatMap(([x1, x2]) => [[-22.6, -18.6], [-16.4, -12.4], [-8.8, -4.8], [-2.6, 0.2]].map(([z1, z2]) => [x1, z1, x2, z2]))

// ── Tràng An ────────────────────────────────────────────────────────────────

function CaveSurface({ side }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(14, 3.7, 28, 10)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, -0.03 - Math.abs(Math.sin(p.getX(i) * 2.8 + p.getY(i)) * Math.cos(p.getY(i) * 3)) * 0.14)
    g.computeVertexNormals()
    return g
  }, [])
  return <mesh geometry={geometry} position={[side * 1.6, 1.95, -9]} rotation={[0, -side * Math.PI / 2, 0]} receiveShadow>
    <Painted kind="caveRock" rx={3} ry={1} side={THREE.DoubleSide} />
  </mesh>
}

function CaveRib({ z }) {
  const group = useRef(null)
  const roof = useContext(RoofContext)
  const { camera } = useThree()
  const geometry = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.65, 2.2, 0), new THREE.Vector3(-1.3, 3.4, 0),
    new THREE.Vector3(0, 3.7, 0), new THREE.Vector3(1.3, 3.4, 0), new THREE.Vector3(1.65, 2.2, 0),
  ]), 24, 0.18, 8, false), [])
  useFrame(() => {
    if (group.current) group.current.visible = roof.current !== 'cave' || Math.hypot(camera.position.x, camera.position.z - z) > 4.6
  })
  return <group ref={group} position={[0, 0, z]} userData={{ batch: true }}><StaticBatch>
    <mesh geometry={geometry} receiveShadow><Painted kind="caveRock" rx={2} ry={0.5} /></mesh>
    {Array.from({ length: 6 }, (_, i) => {
      const x = (i - 2.5) * 0.38, length = 0.25 + (i * 13 % 7) / 10
      return <mesh key={i} position={[x, 3.65 - Math.abs(x) * 0.12 - length / 2, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.14, length, 12]} /><Painted kind="caveRock" /></mesh>
    })}
  </StaticBatch></group>
}

function TrangAnCave({ dark }) {
  const plank = '#8a6a4a'
  return (
    <group>
      {/* The landing, the boardwalk and its arch over the boats' channel, the island. */}
      <Block size={[18, 0.4, 14]} at={[0, 0, 25]} tex="stone" rx={8} ry={6} color="#c9c1ad" />
      <Box at={[0, 0, 11.5]} size={[2.6, 0.4, 13]} color={plank} shadow />
      <Box at={[0, -0.2, 0.5]} size={[2.6, 0.6, 5]} color={plank} />
      <Slope x1={-1.3} x2={1.3} z1={8.5} z2={11} y1={1.6} y2={0.4} color={plank} />
      <Box at={[0, 1.2, 7]} size={[2.6, 0.4, 3]} color={plank} />
      <Slope x1={-1.3} x2={1.3} z1={3} z2={5.5} y1={0.4} y2={1.6} color={plank} />
      {[-1.35, 1.35].map((x) => <Rail key={x} from={[x, 11]} to={[x, 18]} y={0.4} h={0.8} color="#6b4a2e" every={1.2} />)}
      {[-1.35, 1.35].map((x) => <Rail key={`b${x}`} from={[x, -2]} to={[x, 3]} y={0.4} h={0.8} color="#6b4a2e" every={1.2} />)}
      {[-1.2, 1.2].flatMap((x) => [2, 6, 9, 13, 17].map((z) => <Cyl key={`${x}${z}`} at={[x, -0.8, z]} r={0.1} h={1.2} color="#5a4030" />))}
      <Block size={[16, 0.4, 14]} at={[0, 0, -23]} tex="stone" rx={6} ry={6} color="#8fae6a" />
      {/* The cave: its rock walls, the stalactites, lanterns along the way. */}
      {[-1, 1].map((s) => <CaveSurface key={s} side={s} />)}
      <Block at={[0, 0.28, -9]} size={[3.2, 0.12, 14]} tex="stone" rx={1} ry={5} color="#9c9d8d" />
      {[-1, 1].map((s) => <Water key={s} at={[s * 1.45, 0.405, -9]} size={[0.16, 14]} color="#4a6059" />)}
      {[-14, -10, -6, -2.5].map((z) => <CaveRib key={z} z={z} />)}
      {[-14, -10, -6, -3].map((z, i) => <group key={z}><Lantern at={[i % 2 ? 1.5 : -1.5, 2.6, z]} size={0.2} glow={1.8} />{i === 1 && <pointLight position={[0, 2.4, z]} intensity={dark ? 8 : 5} distance={9} color="#ffb35c" />}</group>)}
      <Roof names={['cave']}>
        <Karst at={[0, 0, -9]} height={24} radius={6.5} seed={13} />
        <Box at={[0, 3.6, -9]} size={[4.2, 0.4, 14]} color="#3d3a34" />
        <mesh position={[0, 0.4, -1.2]} material={mat('#100c0a')}><circleGeometry args={[2.1, 20, 0, Math.PI]} /></mesh>
        <mesh position={[0, 0.4, -16.8]} rotation={[0, Math.PI, 0]} material={mat('#100c0a')}><circleGeometry args={[2.1, 20, 0, Math.PI]} /></mesh>
      </Roof>
      {/* Đền Trình, the temple one greets first, on the island. */}
      {[[0, -26.9, 6, 0.2], [-2.9, -24, 0.2, 6], [2.9, -24, 0.2, 6]].map(([x, z, w, d], i) => <Block key={i} size={[w, 3.2, d]} at={[x, 0.4, z]} tex="plaster" rx={w / 2} ry={1.5} color="#e3cf9f" />)}
      {[-1, 1].map((s) => <Block key={s} size={[2.2, 3.2, 0.2]} at={[s * 1.9, 0.4, -21.1]} tex="plaster" rx={1} ry={1.5} color="#e3cf9f" />)}
      {[-2.9, -1, 1, 2.9].map((x) => <Cyl key={x} at={[x, 0.4, -20.7]} r={0.14} h={3.2} color={PAL.lacquer} />)}
      <Box at={[0, 0.4, -26.3]} size={[2.4, 1, 1]} color={PAL.lacquer} />
      <Statue at={[0, 1.4, -26.3]} scale={0.85} />
      <Altar at={[0, 0.4, -25.4]} w={1.6} d={0.3} h={0.6} dark={dark} />
      <Roof names={['temple']}><TimberFrame at={[0, 3.4, -24]} width={5.5} depth={5.5} color="#a87454" /></Roof>
      <FloorMat at={[0, 0.415, -23.4]} size={[1.3, 1.3]} color="#8b7963" />
      <Banners at={[0, 3.3, -26.7]} gap={2} />
      <pointLight position={[0, 3, -24]} intensity={dark ? 5 : 2} distance={5} color="#ffcf8a" />
      <Sign text="ĐỀN TRÌNH" at={[0, 3.1, -20.95]} width={2} height={0.42} bg="#2b1a10" fg="#f2c85c" />
      <Roof names={['temple']}>
        <Box at={[0, 3.6, -24]} size={[6.2, 0.15, 6.2]} color="#5a3a22" />
        <CurvedRoof width={8.4} depth={8} height={1.8} lift={0.7} at={[0, 3.7, -24]} />
      </Roof>
    </group>
  )
}

// ── Ruộng bậc thang Sa Pa ───────────────────────────────────────────────────

/** One terrace: an ellipse from the ground up to its height, cut by the stairway (|x| < half, z > stopZ) when `cut`. */
function terraceGeometry(rx, rz, cz, y, cut) {
  const pts = []
  const n = 96
  if (cut) {
    const { half, stopZ } = cut
    const a0 = Math.asin(Math.min(1, half / rx))
    // Round the back from the stairway's right edge to its left, then in along the cut and out again.
    for (let k = 0; k <= n; k++) { const a = a0 + ((Math.PI * 2 - 2 * a0) * k) / n; pts.push([Math.sin(a) * rx, cz + Math.cos(a) * rz]) }
    pts.push([-half, stopZ], [half, stopZ])
  } else {
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; pts.push([Math.sin(a) * rx, cz + Math.cos(a) * rz]) }
  }
  const shape = new THREE.Shape()
  pts.forEach(([x, z], k) => (k ? shape.lineTo(x, -z) : shape.moveTo(x, -z)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: y, bevelEnabled: false, curveSegments: 1 })
  g.rotateX(-Math.PI / 2)
  return g
}

function SapaHillside({ dark, motion }) {
  const levels = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const y = 0.9 * (i + 1)
    return { g: terraceGeometry(24 - i * 3.6, 18 - i * 2.6, -12, y, i < 5 ? { half: 1.2, stopZ: -7 } : null), y, ripe: i % 2 === 0, flooded: i === 1 }
  }), [])
  const earth = mat('#7a5a3a', { roughness: 1 })
  return (
    <group>
      {levels.map((l, i) => {
        return <mesh key={i} geometry={l.g} receiveShadow castShadow>
          <Painted attach="material-0" kind={l.flooded ? 'water' : 'rice'} rx={6} ry={5} color={l.flooded ? (dark ? '#2a4a50' : '#7b9f99') : (l.ripe ? '#dec775' : '#85a955')} metalness={l.flooded ? 0.12 : 0} />
          <primitive attach="material-1" object={earth} />
        </mesh>
      })}
      <Steps x1={-1.2} x2={1.2} z1={7} z2={-7} y1={0} y2={5.4} n={stairCount('ruong-bac-thang-sa-pa','z',-7,7)} color="#9a958a" />
      <Block at={[0, 5.28, -7.29]} size={[2.4, 0.12, 0.62]} tex="stone" rx={1} ry={1} color="#9a958a" />
      {/* A H'Mông house on the top terrace: plank walls, a shingle roof, the hearth inside. */}
      <Block at={[0, 5.4, -13.5]} size={[5, 0.025, 3.8]} tex="wood" rx={2} ry={2} color="#c0a487" />
      {[[0, -15.4, 5.2, 0.2], [-2.5, -13.5, 0.2, 4], [2.5, -13.5, 0.2, 4]].map(([x, z, w, d], i) => <Block key={i} size={[w, 2.4, d]} at={[x, 5.4, z]} tex="wood" rx={w / 1.2} ry={1.5} color="#8a6a52" />)}
      {[-1, 1].map((s) => <Block key={s} size={[1.9, 2.4, 0.2]} at={[s * 1.65, 5.4, -11.6]} tex="wood" rx={1.5} ry={1.5} color="#8a6a52" />)}
      <DoorSurround at={[0, 5.4, -11.47]} width={1.4} height={2.15} color="#a58a69" />
      <group position={[0, 5.4, -13.7]}>
        {Array.from({ length: 7 }, (_, k) => <Ball key={k} at={[Math.cos(k) * 0.5, 0.12, Math.sin(k) * 0.5]} r={0.16} color="#6d6a62" flat />)}
        <Fire motion={motion} />
        <Cyl at={[0, 0.45, 0]} r={0.3} h={0.35} color="#2b2b2b" />
      </group>
      {[-1.6, -0.8, 0, 0.8, 1.6].map((x) => <Cyl key={x} at={[x, 6.9, -14.6]} r={0.09} h={0.6} color="#e9b847" />)}
      <FloorMat at={[0, 5.44, -12.3]} size={[1.3, 0.9]} color="#6a7a94" />
      <Roof names={['house']}><TimberFrame at={[0, 7.58, -13.5]} width={4.7} depth={3.6} color="#9f8c73" /></Roof>
      <WallLamp at={[1.9, 7.1, -15.15]} dark={dark} />
      <Box at={[-1.8, 6.4, -15.2]} size={[0.9, 1.1, 0.05]} color="#2c3557" />
      <pointLight position={[0, 6.4, -13.7]} intensity={dark ? 6 : 3} distance={5} color="#ff8a3d" />
      <Roof names={['house']}>
        <Box at={[0, 7.8, -13.5]} size={[5.4, 0.12, 4.4]} color="#4a3626" />
        <CurvedRoof width={7.2} depth={5.8} height={1.8} lift={0.2} gable ridge={false} tex="wood" color="#9a8a7a" at={[0, 7.8, -13.5]} />
      </Roof>
    </group>
  )
}

function Fire({ motion }) {
  const f = useRef(null)
  useFrame(({ clock }) => { if (f.current) f.current.scale.setScalar(motion ? 0.85 + Math.sin(clock.elapsedTime * 7) * 0.1 : 0.9) })
  return <group ref={f} userData={DYNAMIC}><mesh position={[0, 0.3, 0]} material={mat('#ff8a1e', { emissive: '#ff6a1e', emissiveIntensity: 2 })}><coneGeometry args={[0.28, 0.6, 8]} /></mesh></group>
}

const BUILDINGS = {
  'chua-mot-cot': OnePillarPagoda, 'ngo-mon-hue': MeridianGate, 'cau-rong': DragonBridge, 'chua-cau': JapaneseBridge,
  'thap-ba-ponagar': Ponagar, 'cho-ben-thanh': BenThanhMarket, 'trang-an': TrangAnCave, 'ruong-bac-thang-sa-pa': SapaHillside,
}

/** The landmark `id` at life size, to walk into. */
export default function Walkable({ id, dark, motion }) {
  const Building = BUILDINGS[id]
  return Building ? <Building dark={dark} motion={motion} /> : null
}
