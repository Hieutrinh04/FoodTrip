import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Block, Column, CurvedRoof, Lantern, Lotus, PAL, Painted, Railing, Tree, Water } from './kit.jsx'
import { Beam, ChamRelief, DragonHead, TimberScreen } from './ArchitecturalDetails.jsx'
import { distantTerrace, karstGeometry, terraceContour, terraceSurfaces } from '../../lib/landmarkGeometry.js'
import StaticBatch from './StaticBatch.jsx'

const ANIMATED = { dynamic: true }

/*
 * The landmarks, built in code from the kit (kit.jsx): no downloaded 3D files,
 * no licences to track. Each stands on y = 0 within about 1.2 units of the
 * origin, front facing +z. Stylised and not to scale, but each keeps the
 * features people recognise it by.
 */

/** A deterministic random generator, so a rock or a terrace is the same on every visit. */
function seeded(seed) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

/** A flat sign with painted lettering. */
export function Sign({ text, at, width = 0.3, height = 0.08, bg = '#1f3f8a', fg = '#f8f4ea', rotation }) {
  const map = useMemo(() => {
    if (typeof document === 'undefined') return null
    const c = document.createElement('canvas')
    c.width = 512; c.height = Math.round((512 * height) / width)
    const g = c.getContext('2d')
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height)
    g.strokeStyle = PAL.gold; g.lineWidth = 10; g.strokeRect(6, 6, c.width - 12, c.height - 12)
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.font = `bold ${Math.round(c.height * 0.56)}px "Inter Variable", system-ui, sans-serif`
    g.fillText(text, c.width / 2, c.height / 2 + 2)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [text, width, height, bg, fg])
  return <mesh position={at} rotation={rotation}><planeGeometry args={[width, height]} /><meshStandardMaterial map={map} roughness={0.6} /></mesh>
}

/** A small wooden boat, optionally with someone rowing. */
function Boat({ at, rotation = 0, rower = true, color = '#7a4a2a' }) {
  return (
    <group position={at} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.02, 0]} scale={[1, 0.35, 0.32]} castShadow><sphereGeometry args={[0.12, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><meshStandardMaterial color={color} side={THREE.DoubleSide} /></mesh>
      {[-0.035, 0.04].map((x) => <Block key={x} size={[0.022, 0.009, 0.062]} at={[x, 0.018, 0]} color="#a98256" />)}
      {rower && <Beam from={[0.05, 0.07, 0.025]} to={[-0.05, 0.005, 0.15]} radius={0.004} color="#ad9067" />}
      {rower && <group position={[0.05, 0.03, 0]}>
        <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.012, 0.016, 0.07, 6]} /><meshStandardMaterial color="#2f4f7a" /></mesh>
        <mesh position={[0, 0.1, 0]}><sphereGeometry args={[0.013, 8, 8]} /><meshStandardMaterial color="#e0b48a" /></mesh>
        <mesh position={[0, 0.115, 0]}><coneGeometry args={[0.028, 0.02, 10]} /><meshStandardMaterial color="#e8d79a" /></mesh>
      </group>}
    </group>
  )
}

function Stairs({ from, to, width, steps = 6, color = PAL.stone }) {
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 0.5) / steps
    const y = from[1] + (to[1] - from[1]) * t, z = from[2] + (to[2] - from[2]) * t
    return <Block key={i} size={[width, Math.abs(to[1] - from[1]) / steps + 0.004, Math.abs(to[2] - from[2]) / steps + 0.01]} at={[from[0], y - Math.abs(to[1] - from[1]) / steps, z]} color={color} />
  })
}

// ── Chùa Một Cột ────────────────────────────────────────────────────────────
function OnePillar() {
  const lotus = useMemo(() => { const r = seeded(7); return Array.from({ length: 14 }, () => [(r() - 0.5) * 1.25, (r() - 0.5) * 1.25, r() > 0.6]).filter(([x, z]) => Math.hypot(x, z) > 0.2) }, [])
  return (
    <group>
      <Block size={[1.62, 0.07, 1.62]} tex="stone" rx={3} ry={0.3} />
      <Water size={[1.44, 1.44]} at={[0, 0.07, 0]} color="#587d6c" />
      {[-1, 1].map((s) => <group key={s}>
        <Block size={[1.58, 0.045, 0.065]} at={[0, 0.07, s * 0.76]} tex="stone" rx={2} ry={0.2} />
        <Block size={[0.065, 0.045, 1.45]} at={[s * 0.76, 0.07, 0]} tex="stone" rx={0.2} ry={2} />
      </group>)}
      {lotus.map(([x, z, f], i) => <Lotus key={i} at={[x, 0.08, z]} flower={f} />)}
      <mesh position={[0, 0.38, 0]} castShadow><cylinderGeometry args={[0.075, 0.095, 0.62, 18]} /><Painted kind="stone" rx={2} ry={2} /></mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        return <mesh key={i} position={[Math.cos(a) * 0.14, 0.6, Math.sin(a) * 0.14]} rotation={[Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75]} castShadow><boxGeometry args={[0.03, 0.24, 0.03]} /><Painted kind="wood" /></mesh>
      })}
      <Block size={[0.64, 0.04, 0.64]} at={[0, 0.66, 0]} tex="wood" rx={2} ry={0.2} />
      {[-1, 1].map((s) => <Railing key={s} from={[s * 0.1, 0.3]} to={[s * 0.3, 0.3]} y={0.7} posts={3} />)}
      <Railing from={[-0.3, -0.3]} to={[0.3, -0.3]} y={0.7} posts={8} />
      <Railing from={[-0.3, -0.3]} to={[-0.3, 0.3]} y={0.7} posts={8} />
      <Railing from={[0.3, -0.3]} to={[0.3, 0.1]} y={0.7} posts={5} />
      <Block size={[0.4, 0.25, 0.025]} at={[0, 0.7, -0.19]} tex="wood" rx={1} ry={0.6} />
      {[-1, 1].map((s) => <group key={s}>
        <TimberScreen at={[s * 0.19, 0.82, 0]} width={0.33} height={0.2} rotation={[0, Math.PI / 2, 0]} />
        <TimberScreen at={[s * 0.145, 0.82, 0.2]} width={0.09} height={0.2} />
      </group>)}
      <Block size={[0.1, 0.1, 0.06]} at={[0, 0.7, -0.08]} color={PAL.gold} />
      <Sign text="DIÊN HỰU TỰ" at={[0, 0.92, 0.225]} width={0.24} height={0.045} bg="#392719" fg="#e2c579" />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <Column key={`${x}${z}`} at={[x * 0.22, 0.7, z * 0.22]} height={0.26} radius={0.018} />)}
      <CurvedRoof width={0.82} depth={0.82} height={0.27} lift={0.12} at={[0, 0.95, 0]} />
      <Lantern at={[0.3, 0.88, 0.3]} size={0.03} />
      <Lantern at={[-0.3, 0.88, 0.3]} size={0.03} />
      <Stairs from={[0, 0.07, 0.79]} to={[0, 0.69, 0.3]} width={0.16} steps={9} color={PAL.stoneDark} />
      {[-1, 1].map((s) => <Beam key={s} from={[s * 0.1, 0.16, 0.79]} to={[s * 0.1, 0.78, 0.3]} radius={0.012} color={PAL.stone} />)}
      <Tree at={[-0.95, 0, -0.75]} size={1.6} />
      <Tree at={[0.98, 0, -0.62]} size={1.3} kind="round" rotation={1} />
    </group>
  )
}

// ── Ngọ Môn, Huế ────────────────────────────────────────────────────────────
function ArchDoor({ at, w, h }) {
  return (
    <group position={at}>
      <Block size={[w, h - w / 2, 0.02]} color={PAL.dark} />
      <mesh position={[0, h - w / 2, 0.01]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[w / 2, w / 2, 0.02, 16, 1, false, -Math.PI / 2, Math.PI]} /><meshStandardMaterial color={PAL.dark} /></mesh>
    </group>
  )
}

function MeridianGate() {
  const cols = [-0.56, -0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42, 0.56]
  return (
    <group position={[0, 0, -0.1]}>
      <Block size={[2.1, 0.03, 1.6]} at={[0, 0, 0.15]} tex="stone" rx={6} ry={4} color="#d8cdb8" />
      <Block size={[1.6, 0.44, 0.5]} at={[0, 0.03, 0]} tex="stone" rx={6} ry={2} />
      {[-1, 1].map((s) => <Block key={s} size={[0.36, 0.44, 0.74]} at={[s * 0.62, 0.03, 0.52]} tex="stone" rx={1.5} ry={2} />)}
      <Block size={[1.64, 0.035, 0.54]} at={[0, 0.47, 0]} color={PAL.stoneDark} />
      {[-0.32, 0, 0.32].map((x) => <ArchDoor key={x} at={[x, 0.03, 0.251]} w={x === 0 ? 0.2 : 0.15} h={x === 0 ? 0.32 : 0.26} />)}
      {[-1, 1].map((s) => <ArchDoor key={s} at={[s * 0.62, 0.03, 0.891]} w={0.12} h={0.2} />)}
      <Block size={[1.3, 0.035, 0.46]} at={[0, 0.5, 0]} tex="wood" rx={3} ry={0.3} />
      {cols.map((x) => <Column key={`f${x}`} at={[x, 0.535, 0.19]} height={0.2} radius={0.016} />)}
      {cols.map((x) => <Column key={`b${x}`} at={[x, 0.535, -0.19]} height={0.2} radius={0.016} />)}
      <Block size={[1.16, 0.18, 0.3]} at={[0, 0.535, 0]} color="#b8372a" />
      {cols.slice(0, -1).map((x) => <Block key={`p${x}`} size={[0.1, 0.12, 0.004]} at={[x + 0.07, 0.56, 0.152]} color={PAL.gold} />)}
      <CurvedRoof width={1.5} depth={0.66} height={0.17} lift={0.08} gable tex="greenTiles" ridgeColor="#526956" at={[0, 0.73, 0]} />
      <Block size={[0.6, 0.12, 0.28]} at={[0, 0.8, 0]} color="#b8372a" />
      {[-0.26, -0.13, 0, 0.13, 0.26].map((x) => <Column key={`u${x}`} at={[x, 0.8, 0.14]} height={0.12} radius={0.013} />)}
      <CurvedRoof width={0.8} depth={0.46} height={0.15} lift={0.07} gable tex="goldTiles" ridgeColor="#c98f25" at={[0, 0.92, 0]} />
      {[-1, 1].map((s) => (
        <group key={s}>
          {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <Column key={`${x}${z}`} at={[s * 0.62 + x * 0.12, 0.47, 0.66 + z * 0.12]} height={0.14} radius={0.012} />)}
          <CurvedRoof width={0.38} depth={0.38} height={0.15} lift={0.07} tex="greenTiles" ridgeColor="#526956" at={[s * 0.62, 0.61, 0.66]} />
          <Railing from={[s * 0.62 - 0.17, 0.83]} to={[s * 0.62 + 0.17, 0.83]} y={0.48} color="#c4b69b" posts={5} />
        </group>
      ))}
      {[-0.45, -0.15, 0.15, 0.45].map((x) => <Lantern key={x} at={[x, 0.66, 0.27]} size={0.025} />)}
    </group>
  )
}

// ── Cầu Rồng, Đà Nẵng ───────────────────────────────────────────────────────
function DragonBridge({ motion }) {
  const fire = useRef(null)
  const { body, crest } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 61 }, (_, i) => {
      const x = -0.98 + (1.94 * i) / 60
      return new THREE.Vector3(x, 0.34 + 0.2 * Math.abs(Math.sin((x + 0.98) * Math.PI * 1.32)), 0)
    }))
    return { body: new THREE.TubeGeometry(curve, 180, 0.045, 12, false), crest: Array.from({ length: 26 }, (_, i) => { const t = 0.04 + (i / 26) * 0.9; return { p: curve.getPoint(t), tan: curve.getTangent(t) } }) }
  }, [])
  useFrame(({ clock }) => {
    if (!fire.current) return
    const on = motion && Math.sin(clock.elapsedTime * 0.8) > 0.55
    fire.current.visible = on
    if (on) fire.current.scale.setScalar(0.8 + Math.sin(clock.elapsedTime * 18) * 0.15)
  })
  const gold = <meshStandardMaterial color={PAL.dragon} metalness={0.45} roughness={0.35} />
  return (
    <group>
      <Water size={[2.3, 1.3]} color="#527f88" />
      {[-1, 1].map((s) => <Block key={s} size={[2.3, 0.05, 0.22]} at={[0, 0, s * 0.62]} color={PAL.green} />)}
      {[-0.75, -0.38, 0, 0.38, 0.75].map((x) => <mesh key={x} position={[x, 0.15, 0]} castShadow><cylinderGeometry args={[0.035, 0.05, 0.3, 12]} /><Painted kind="stone" /></mesh>)}
      <Block size={[2.2, 0.045, 0.3]} at={[0, 0.28, 0]} color="#7f858c" />
      <Block size={[2.2, 0.012, 0.018]} at={[0, 0.326, 0]} color="#e6c880" />
      {Array.from({ length: 13 }, (_, i) => <Block key={i} size={[0.08, 0.006, 0.009]} at={[-1 + i / 6, 0.328, 0.065]} color="#e9e4d4" />)}
      {[-1, 1].map((s) => <group key={s}>
        <Block size={[2.2, 0.035, 0.025]} at={[0, 0.325, s * 0.152]} color="#c8c9bf" />
        <Railing from={[-1.1, s * 0.153]} to={[1.1, s * 0.153]} y={0.36} height={0.045} posts={22} color="#bac0b7" />
      </group>)}
      {[-0.9, -0.54, -0.18, 0.18, 0.54, 0.9].flatMap((x) => [-1, 1].map((s) => (
        <group key={`${x}${s}`} position={[x, 0.32, s * 0.13]}>
          <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.004, 0.004, 0.1, 4]} /><meshStandardMaterial color="#3d3d3d" /></mesh>
          <mesh position={[0, 0.1, 0]}><sphereGeometry args={[0.012, 8, 8]} /><meshStandardMaterial color="#fff2c2" emissive="#ffd27a" emissiveIntensity={1.2} /></mesh>
        </group>
      )))}
      <mesh geometry={body} castShadow>{gold}</mesh>
      {crest.map(({ p, tan }, i) => (
        <mesh key={i} position={[p.x, p.y + 0.05, p.z]} rotation={[0, 0, Math.atan2(tan.y, tan.x) - Math.PI / 2 + 0.4]} castShadow>
          <coneGeometry args={[0.018, 0.06, 4]} />{gold}
        </mesh>
      ))}
      <group position={[1.0, 0.42, 0]}>
        <DragonHead />
        <mesh ref={fire} userData={ANIMATED} position={[0.24, 0, 0]} rotation={[0, 0, -Math.PI / 2]} visible={false}><coneGeometry args={[0.05, 0.22, 12]} /><meshBasicMaterial color="#ff8a1e" transparent opacity={0.85} /></mesh>
      </group>
      <mesh position={[-1.04, 0.38, 0]} rotation={[0, 0, Math.PI / 2 - 0.4]} castShadow><coneGeometry args={[0.05, 0.18, 4]} />{gold}</mesh>
      <Boat at={[-0.5, 0, 0.36]} rotation={0.3} />
      <Boat at={[0.62, 0, -0.34]} rotation={2.6} color="#2f5f86" rower={false} />
    </group>
  )
}

// ── Chùa Cầu, Hội An ────────────────────────────────────────────────────────
function CoveredBridge() {
  const colours = ['#e4442b', '#f2b705', '#e86a2a', '#8f3aa8', '#e4442b', '#2f8f6f', '#f2b705', '#e86a2a']
  return (
    <group>
      <Water size={[2.1, 1.0]} color="#5a8f7a" />
      {[-1, 1].map((s) => <Block key={s} size={[2.1, 0.06, 0.2]} at={[0, 0, s * 0.55]} tex="stone" rx={5} ry={0.5} />)}
      <mesh position={[0, 0.03, 0]} castShadow><torusGeometry args={[0.5, 0.075, 10, 32, Math.PI]} /><Painted kind="stone" rx={4} /></mesh>
      {[-1, 1].map((s) => <Block key={s} size={[0.26, 0.48, 0.52]} at={[s * 0.8, 0.03, 0]} tex="stone" rx={1} ry={1.5} />)}
      <Block size={[1.56, 0.04, 0.44]} at={[0, 0.5, 0]} tex="wood" rx={4} ry={0.3} />
      {[-1, 1].map((s) => <group key={s}>
        <Block size={[1.46, 0.07, 0.025]} at={[0, 0.54, s * 0.2]} tex="wood" rx={2} ry={0.2} />
        {[-0.56, -0.28, 0, 0.28, 0.56].map((x) => <TimberScreen key={x} at={[x, 0.665, s * 0.2]} width={0.22} height={0.1} />)}
      </group>)}
      {[-0.7, -0.35, 0, 0.35, 0.7].map((x) => <Column key={x} at={[x, 0.54, 0.2]} height={0.21} radius={0.014} />)}
      <CurvedRoof width={1.72} depth={0.6} height={0.2} lift={0.09} gable at={[0, 0.75, 0]} />
      <Block size={[0.38, 0.3, 0.3]} at={[0, 0.5, 0.33]} tex="wood" rx={1} ry={1} />
      <CurvedRoof width={0.56} depth={0.5} height={0.2} lift={0.1} at={[0, 0.82, 0.34]} tex="tiles" color="#d9a090" />
      <Sign text="CHÙA CẦU" at={[0, 0.72, 0.481]} width={0.3} height={0.07} bg="#2b1a10" fg="#f2c85c" />
      {colours.map((c, i) => <Lantern key={i} at={[-0.74 + i * 0.21, 0.74, 0.27 + (i % 2) * 0.02]} size={0.03} color={c} glow={0.9} />)}
      <Tree at={[-1.0, 0, -0.62]} size={1.2} kind="bamboo" />
      <Tree at={[1.02, 0, 0.62]} size={1.1} />
    </group>
  )
}

// ── Tháp Bà Ponagar, Nha Trang ──────────────────────────────────────────────
function ChamTower({ height, base, at }) {
  const tiers = [0.42, 0.24, 0.17, 0.12]
  const parts = []
  let y = 0
  tiers.forEach((t, i) => {
    const h = height * t, w = base * (1 - i * 0.2)
    parts.push(<Block key={`t${i}`} size={[w, h, w]} at={[0, y, 0]} tex="brick" rx={w * 6} ry={h * 6} />)
    parts.push(<Block key={`c${i}`} size={[w * 1.1, h * 0.09, w * 1.1]} at={[0, y + h * 0.9, 0]} color={PAL.brickDark} />)
    if (i === 0) [-1, 1].forEach((s) => parts.push(<Block key={`pl${s}`} size={[w * 0.12, h * 0.85, 0.012]} at={[s * w * 0.32, y, w / 2 + 0.006]} color={PAL.brickDark} />))
    y += h
  })
  return (
    <group position={at}>
      {parts}
      <ChamRelief size={base} height={height} />
      <mesh position={[0, y + height * 0.05, 0]} castShadow><coneGeometry args={[base * 0.18, height * 0.1, 8]} /><meshStandardMaterial color={PAL.brickDark} /></mesh>
      <ArchDoor at={[0, 0, base / 2 + 0.004]} w={base * 0.32} h={height * 0.24} />
    </group>
  )
}

function ChamTowers() {
  return (
    <group>
      <mesh position={[0, 0.08, 0]} receiveShadow castShadow><cylinderGeometry args={[1.0, 1.1, 0.16, 40]} />
        <meshStandardMaterial attach="material-0" color="#827455" roughness={1} />
        <Painted attach="material-1" kind="grass" color="#9baa78" rx={2} ry={2} />
        <meshStandardMaterial attach="material-2" color="#827455" roughness={1} />
      </mesh>
      <Block size={[1.5, 0.05, 0.95]} at={[0, 0.16, -0.08]} tex="brick" rx={6} ry={0.4} />
      <ChamTower height={1.15} base={0.42} at={[0, 0.21, -0.12]} />
      <ChamTower height={0.78} base={0.32} at={[-0.5, 0.21, -0.02]} />
      <ChamTower height={0.62} base={0.28} at={[0.48, 0.21, 0.0]} />
      <ChamTower height={0.5} base={0.22} at={[0.22, 0.21, -0.5]} />
      {[-0.4, -0.2, 0, 0.2, 0.4].flatMap((x) => [0.55, 0.75].map((z) => <mesh key={`${x}${z}`} position={[x, 0.27, z]} castShadow><cylinderGeometry args={[0.03, 0.035, 0.22, 8]} /><Painted kind="brick" /></mesh>))}
      <Stairs from={[0, 0.0, 1.05]} to={[0, 0.16, 0.88]} width={0.3} steps={4} color={PAL.brickDark} />
      <Tree at={[-0.85, 0.16, 0.35]} kind="palm" size={1.4} />
      <Tree at={[0.82, 0.16, 0.42]} kind="palm" size={1.2} rotation={1.5} />
      <Tree at={[0.75, 0.16, -0.55]} size={1.1} />
    </group>
  )
}

// ── Chợ Bến Thành, TP. Hồ Chí Minh ─────────────────────────────────────────
function Clock({ at }) {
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
    <group position={at} userData={ANIMATED}>
      <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.1, 0.1, 0.015, 36]} /><meshStandardMaterial color={PAL.white} /></mesh>
      <mesh position={[0, 0, 0.009]}><torusGeometry args={[0.1, 0.008, 6, 36]} /><meshStandardMaterial color={PAL.gold} metalness={0.25} roughness={0.65} /></mesh>
      {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[Math.sin((i / 12) * Math.PI * 2) * 0.082, Math.cos((i / 12) * Math.PI * 2) * 0.082, 0.009]}><boxGeometry args={[0.008, 0.008, 0.002]} /><meshStandardMaterial color={PAL.dark} /></mesh>)}
      <group ref={hour} position={[0, 0, 0.011]}><mesh position={[0, 0.025, 0]}><boxGeometry args={[0.012, 0.05, 0.003]} /><meshStandardMaterial color={PAL.dark} /></mesh></group>
      <group ref={minute} position={[0, 0, 0.013]}><mesh position={[0, 0.036, 0]}><boxGeometry args={[0.007, 0.072, 0.003]} /><meshStandardMaterial color={PAL.dark} /></mesh></group>
    </group>
  )
}

function Umbrella({ at, color }) {
  return (
    <group position={at}>
      <mesh position={[0, 0.07, 0]}><cylinderGeometry args={[0.004, 0.004, 0.14, 4]} /><meshStandardMaterial color="#555" /></mesh>
      <mesh position={[0, 0.15, 0]}><coneGeometry args={[0.09, 0.05, 8]} /><meshStandardMaterial color={color} side={THREE.DoubleSide} /></mesh>
      <Block size={[0.08, 0.05, 0.05]} at={[0, 0, 0]} color="#d9c9a3" />
    </group>
  )
}

function BenThanh() {
  return (
    <group>
      <Block size={[2.0, 0.035, 1.3]} tex="stone" rx={7} ry={4} color="#d8cdb8" />
      <Block size={[1.6, 0.32, 0.86]} at={[0, 0.035, -0.08]} tex="plaster" rx={4} ry={1} />
      {[-0.66, -0.5, -0.34, 0.34, 0.5, 0.66].map((x) => <ArchDoor key={x} at={[x, 0.07, 0.351]} w={0.09} h={0.2} />)}
      <Block size={[1.66, 0.04, 0.92]} at={[0, 0.355, -0.08]} color="#c9b48d" />
      {[-0.22, 0.22].map((z) => <CurvedRoof key={z} width={1.6} depth={0.44} height={0.15} lift={0.01} gable ridge={false} at={[0, 0.395, -0.08 + z]} />)}
      <Block size={[0.38, 0.74, 0.32]} at={[0, 0.035, 0.32]} tex="plaster" rx={1} ry={2} />
      <ArchDoor at={[0, 0.035, 0.481]} w={0.18} h={0.3} />
      <Sign text="BẾN THÀNH" at={[0, 0.4, 0.482]} width={0.32} height={0.07} />
      <Clock at={[0, 0.58, 0.482]} />
      {[-1, 1].map((s) => <group key={s} position={[s * 0.192, 0.58, 0.32]} rotation={[0, s * Math.PI / 2, 0]}><Clock at={[0, 0, 0]} /></group>)}
      {[-0.62, -0.42, 0.42, 0.62].map((x) => <TimberScreen key={x} at={[x, 0.29, 0.358]} width={0.12} height={0.075} color="#807862" />)}
      <Block size={[0.42, 0.05, 0.36]} at={[0, 0.775, 0.32]} color="#c9b48d" />
      <CurvedRoof width={0.4} depth={0.34} height={0.2} lift={0.02} at={[0, 0.825, 0.32]} />
      <mesh position={[0, 1.13, 0.32]}><cylinderGeometry args={[0.004, 0.004, 0.14, 4]} /><meshStandardMaterial color="#666" /></mesh>
      <mesh position={[0.045, 1.17, 0.32]}><planeGeometry args={[0.08, 0.05]} /><meshStandardMaterial color="#da251d" side={THREE.DoubleSide} /></mesh>
      {[['#e4442b', -0.55], ['#2f8f6f', -0.3], ['#f2b705', 0.36], ['#2f6fb8', 0.6]].map(([c, x]) => <Umbrella key={x} at={[x, 0.035, 0.62]} color={c} />)}
      <Tree at={[-0.9, 0.035, 0.45]} size={1.3} />
      <Tree at={[0.92, 0.035, 0.4]} size={1.2} rotation={2} />
    </group>
  )
}

// ── Tràng An, Ninh Bình ─────────────────────────────────────────────────────
export function Karst({ at, height, radius, seed, distant = false }) {
  const geometry = useMemo(() => karstGeometry(height, radius, seed, distant), [height, radius, seed, distant])
  return <mesh geometry={geometry} position={at} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.96} /></mesh>
}

function TrangAn() {
  return (
    <group>
      <Water size={[2.3, 1.7]} color="#587e6b" />
      <Karst at={[-0.62, 0, -0.35]} height={1.55} radius={0.32} seed={3} />
      <Karst at={[-0.1, 0, -0.55]} height={1.15} radius={0.28} seed={11} />
      <Karst at={[0.55, 0, -0.42]} height={1.35} radius={0.3} seed={21} />
      <Karst at={[0.82, 0, 0.32]} height={0.8} radius={0.22} seed={5} />
      <Karst at={[-0.85, 0, 0.42]} height={0.75} radius={0.2} seed={9} />
      <mesh position={[0.02, 0.02, -0.18]} castShadow><torusGeometry args={[0.16, 0.07, 8, 20, Math.PI]} /><meshStandardMaterial color="#7d8071" roughness={1} /></mesh>
      <mesh position={[0.02, 0.02, -0.17]}><circleGeometry args={[0.115, 16, 0, Math.PI]} /><meshBasicMaterial color="#101a16" /></mesh>
      <Boat at={[0.05, 0, 0.25]} rotation={0.4} />
      <Boat at={[-0.35, 0, 0.55]} rotation={-0.5} />
      <Boat at={[0.45, 0, 0.62]} rotation={2.4} />
      <group position={[-0.25, 0, 0.05]}>
        <mesh position={[0, 0.03, 0]}><cylinderGeometry args={[0.16, 0.18, 0.06, 14]} /><meshStandardMaterial color="#7f8a6e" /></mesh>
        <Block size={[0.14, 0.1, 0.12]} at={[0, 0.06, 0]} tex="wood" />
        <CurvedRoof width={0.24} depth={0.2} height={0.1} lift={0.05} at={[0, 0.16, 0]} />
      </group>
    </group>
  )
}

// ── Ruộng bậc thang Sa Pa ───────────────────────────────────────────────────
export function TerraceHill({ at, radius, steps, seed, batch = false, distant = false }) {
  const layers = useMemo(() => {
    return Array.from({ length: steps }, (_, i) => {
      const t = i / steps
      if (batch && distant) {
        const outer = radius * (1 - t * .85)
        const inner = i+1 === steps ? 0 : radius * (1 - (i+1)/steps * .85)
        return { surfaces:distantTerrace(outer,seed,inner/outer), y:i*.04, ripe:(i+seed)%3!==0 }
      }
      const shape = new THREE.Shape(terraceContour(radius, seed, 1 - t * 0.85))
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 1 })
      g.rotateX(-Math.PI / 2)
      return { g, surfaces: batch ? terraceSurfaces(g) : null, y: i * 0.04, ripe: (i + seed) % 3 !== 0 }
    })
  }, [radius, steps, seed, batch, distant])
  return (
    <group position={at}>
      {layers.map((l, i) => l.surfaces ? <group key={i} position={[0,l.y,0]}>
        <mesh geometry={l.surfaces[0]} castShadow receiveShadow>
          <Painted kind="rice" color={l.ripe ? '#e3ce7a' : '#88ad59'} rx={2} ry={2} />
        </mesh>
        <mesh geometry={l.surfaces[1]} castShadow receiveShadow>
          <meshStandardMaterial color="#776548" roughness={1} />
        </mesh>
      </group> : <mesh key={i} geometry={l.g} position={[0, l.y, 0]} castShadow receiveShadow>
        <Painted attach="material-0" kind="rice" color={l.ripe ? '#e3ce7a' : '#88ad59'} rx={2} ry={2} />
        <meshStandardMaterial attach="material-1" color="#776548" roughness={1} />
      </mesh>)}
    </group>
  )
}

export function HmongHouse({ at, rotation = 0 }) {
  return (
    <group position={at} rotation={[0, rotation, 0]}>
      <Block size={[0.19, 0.012, 0.14]} tex="stone" rx={0.5} ry={0.2} />
      <Block size={[0.16, 0.08, 0.11]} tex="wood" />
      <Block size={[0.035, 0.058, 0.004]} at={[-0.025, 0.012, 0.057]} color="#302a23" />
      <TimberScreen at={[0.04, 0.049, 0.058]} width={0.035} height={0.027} />
      <CurvedRoof width={0.22} depth={0.17} height={0.07} lift={0.01} gable at={[0, 0.08, 0]} tex="wood" color="#8a7a6a" ridge={false} />
    </group>
  )
}

function SapaTerraces({ motion }) {
  const cloud = useRef(null)
  useFrame(({ clock }) => { if (cloud.current && motion) cloud.current.position.x = Math.sin(clock.elapsedTime * 0.15) * 0.5 })
  return (
    <group>
      <mesh position={[0, 0.02, 0]} receiveShadow><cylinderGeometry args={[1.15, 1.2, 0.04, 40]} /><Painted kind="grass" color="#829265" rx={2} ry={2} /></mesh>
      <TerraceHill at={[-0.35, 0.04, -0.2]} radius={0.75} steps={9} seed={2} />
      <TerraceHill at={[0.55, 0.04, 0.25]} radius={0.55} steps={7} seed={5} />
      <HmongHouse at={[0.35, 0.04, -0.75]} rotation={0.4} />
      <HmongHouse at={[0.65, 0.04, -0.55]} rotation={-0.3} />
      <HmongHouse at={[-0.8, 0.04, 0.6]} rotation={1.2} />
      {[[-0.95, -0.55], [0.95, -0.2], [-0.2, 0.85], [0.2, -0.95], [-0.6, 0.8]].map(([x, z], i) => <Tree key={i} at={[x, 0.04, z]} kind="pine" size={1.4 + (i % 2) * 0.3} rotation={i} />)}
      <group ref={cloud} userData={ANIMATED} position={[0, 0.65, -0.1]} scale={[1.8, 0.28, 0.8]}>
        {[[0, 0, 0, 0.16], [0.17, -0.02, 0.03, 0.12], [-0.16, -0.03, -0.02, 0.12], [0.06, 0.07, 0, 0.1]].map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]}><sphereGeometry args={[r, 14, 12]} /><meshStandardMaterial color="#ffffff" transparent opacity={0.22} depthWrite={false} roughness={1} /></mesh>)}
      </group>
    </group>
  )
}

const MODELS = { onePillar: OnePillar, meridianGate: MeridianGate, dragonBridge: DragonBridge, coveredBridge: CoveredBridge, chamTowers: ChamTowers, benThanh: BenThanh, trangAn: TrangAn, sapaTerraces: SapaTerraces }

/** One landmark model by its kind (see data/landmarks.js `model`). */
export default function LandmarkModel({ kind, motion = true }) {
  const Model = MODELS[kind]
  return Model ? <StaticBatch><Model motion={motion} /></StaticBatch> : null
}
