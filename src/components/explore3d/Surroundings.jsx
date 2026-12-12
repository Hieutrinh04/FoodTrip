import { useEffect, useMemo } from 'react'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import { CurvedRoof, Lantern, PAL, Tree } from './kit.jsx'
import { HmongHouse, Karst, TerraceHill } from './LandmarkModel.jsx'
import {
  BigTree, Birds, Boat, Boats, Box, Buffalo, Clouds, Crowd, Cyl, Decor, Flag, HouseRing, HouseRow, Mountain, RiverLanterns, Road,
  TAPER, Towers, Traffic, Water, around, facadeMat, mat, seeded,
} from './parts.jsx'

/** Lantern cords are one-pixel scenery wires; no wide-line renderer needed. */
function SceneryWire({ points, color }) {
  const geometry = useMemo(() => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(points.flat(), 3))
    return geometry
  }, [points])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <line geometry={geometry}><lineBasicMaterial color={color} /></line>
}

/*
 * What lies around each landmark's walkable grounds, in world units (a
 * visitor is about 1.3 tall): the streets, houses and towers of its town, the
 * river and its boats, hills and fields, traffic, and local people going about
 * their day, some of them up on the landmark too. The grounds' furniture
 * (`scene.decor`) is solid, see walk.js; everything else lies beyond the
 * grounds or is scenery one passes through.
 */

// ── Hà Nội: Chùa Một Cột (grounds radius 20) ───────────────────────────────

const HANOI_PEOPLE = [
  { ring: 16.5, speed: 0.7, phase: 0.3, look: 'monk', hat: 'none' },
  { ring: 17.4, speed: -0.9, phase: 2.2, look: 'aodai', color: '#f8f4ea' },
  { ring: 16.8, speed: 0.8, phase: 4.1 },
  { at: [-2.6, 10.6], face: Math.PI, look: 'visitor', color: '#7a5cd6' },
  { at: [-3.2, 11.2], face: Math.PI, look: 'child', color: '#f2b705' },
  { at: [0.4, 1.9], y: 3.4, face: Math.PI, look: 'aodai', color: '#e889b0' },
  { ring: 26.6, speed: 1.0, phase: 0.5, look: 'vendor', color: '#2b4f7a' },
  { ring: 26.8, speed: -1.1, phase: 2.5 }, { ring: 26.6, speed: 1.2, phase: 3.6 }, { ring: 26.9, speed: -0.9, phase: 5.2, look: 'vendor', color: '#7a5cd6' },
]

function HanoiPagoda({ dark, motion }) {
  return (
    <group>
      {/* The temple compound's low wall, open at the gate behind the arriving visitor. */}
      {around(20.9, 60, { skip: [[-0.13, 0.13]] }).map((p, i) => <group key={i} position={[p.x, 0, p.z]} rotation={[0, p.rot + Math.PI / 2, 0]}><Box size={[2.25, 1.1, 0.4]} color="#e3d4b0" /><Box at={[0, 1.1, 0]} size={[2.3, 0.16, 0.6]} color={PAL.tileDark} /></group>)}
      {[-1, 1].map((x) => <group key={x} position={[x * 2.8, 0, 20.9]}><Box size={[0.8, 2.2, 0.8]} color="#e3d4b0" /><Lantern at={[0, 2.5, 0]} size={0.22} glow={dark ? 1.8 : 0.6} /></group>)}
      {/* Diên Hựu, the pagoda the One Pillar shrine belongs to, behind it. */}
      <group position={[0, 0, -30]}>
        <Box size={[16, 0.6, 9]} color={PAL.stone} />
        <Box at={[0, 0.6, 0]} size={[12, 3.2, 6]} color="#e3cf9f" />
        {[-5, -3, -1, 1, 3, 5].map((x) => <Cyl key={x} at={[x, 0.6, 3.1]} r={0.2} h={3.2} color={PAL.lacquer} />)}
        <CurvedRoof width={14} depth={8.6} height={2.6} lift={1} at={[0, 3.8, 0]} />
        <CurvedRoof width={8} depth={5} height={1.8} lift={0.7} at={[0, 5.8, 0]} />
        {[-3, 3].map((x) => <Lantern key={x} at={[x, 3.5, 3.4]} size={0.32} glow={dark ? 1.8 : 0.6} />)}
      </group>
      <Road ring={24.5} width={3.6} dark={dark} />
      <Traffic dark={dark} motion={motion} lanes={[
        { ring: 23.6, speed: 4, kinds: ['moto', 'moto', 'moto', 'car', 'moto', 'moto', 'cyclo', 'moto', 'moto', 'taxi', 'moto', 'moto'] },
        { ring: 25.4, speed: -3.6, kinds: ['moto', 'moto', 'car', 'moto', 'moto', 'moto', 'moto', 'taxi', 'moto', 'moto'] },
      ]} />
      {around(27.6, 22, { seed: 6 }).map((p, i) => <BigTree key={i} at={[p.x, 0, p.z]} size={0.75 + p.rand() * 0.25} />)}
      <HouseRing r={32} count={44} kind="hanoi" dark={dark} skip={[[2.8, 3.2], [-3.2, -2.8]]} />
      <Crowd people={HANOI_PEOPLE} motion={motion} />
      <Mountain at={[-40, 0, -90]} r={20} h={12} color={dark ? '#26332f' : '#8fae9a'} />
    </group>
  )
}

// ── Huế: Ngọ Môn (radius 40) ───────────────────────────────────────────────

const HUE_PEOPLE = [
  { line: [[-10, 30], [10, 30]], speed: 0.8, look: 'aodai', color: '#7a4a9c' },
  { line: [[-12, 28], [12, 28]], speed: 0.7, phase: 0.5, look: 'aodai', color: '#f8f4ea' },
  { at: [3, 2.7], face: 0, look: 'guard' }, { at: [-3, 2.7], face: 0, look: 'guard' },
  { line: [[0, 24], [0, -20]], speed: 1.1, look: 'visitor', color: '#2f6fb8' },
  { line: [[-6, -4.5], [6, -4.5]], y: 4.2, speed: 0.6, look: 'aodai', color: '#e889b0' },
  { at: [10, 1.2], y: 4.2, face: 0, look: 'visitor', color: '#2f8f6f', hat: 'hair' },
  { line: [[-14, -12], [14, -12]], speed: 0.9, look: 'visitor', color: '#f2b705' },
  { line: [[-40, 50.2], [40, 50.2]], speed: 1.1, look: 'vendor', color: '#2b4f7a' },
  { line: [[40, 50.6], [-40, 50.6]], speed: 1.0, phase: 0.4, look: 'aodai', color: '#7a4a9c' },
]

function HueCitadel({ dark, motion }) {
  return (
    <group>
      {/* The citadel wall runs out from both sides of the gate. */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box at={[s * 65, 0, -2]} size={[90, 5.2, 3]} color="#8f8a78" />
          <Box at={[s * 65, 5.2, -2]} size={[90, 0.2, 3.2]} color="#6f6a5a" />
          {Array.from({ length: 28 }, (_, i) => <Box key={i} at={[s * (21 + i * 1.6), 5.4, -0.6]} size={[0.8, 0.6, 0.4]} color="#7d7868" />)}
        </group>
      ))}
      {/* Thái Hòa palace and its side halls, inside the wall. */}
      <group position={[0, 0, -54]}>
        <Box size={[22, 1.2, 12]} color={PAL.stone} />
        <Box at={[0, 1.2, 0]} size={[17, 3.6, 8]} color="#b8372a" />
        <CurvedRoof width={20} depth={11} height={2.8} lift={1.1} tex="goldTiles" ridgeColor="#c98f25" at={[0, 4.8, 0]} />
        <CurvedRoof width={12} depth={7} height={2} lift={0.8} tex="goldTiles" ridgeColor="#c98f25" at={[0, 7, 0]} />
      </group>
      {[-1, 1].map((s) => <group key={s} position={[s * 24, 0, -46]} rotation={[0, s * Math.PI / 2, 0]}><Box size={[12, 3, 5]} color="#b8372a" /><CurvedRoof width={13} depth={6.4} height={1.8} lift={0.6} gable tex="goldTiles" ridgeColor="#c98f25" at={[0, 3, 0]} /></group>)}
      {around(44, 16, { from: Math.PI * 0.55, to: Math.PI * 1.45, seed: 9 }).map((p, i) => <Tree key={i} at={[p.x, 0, p.z]} size={6 + p.rand() * 2} kind={i % 2 ? 'pine' : 'round'} />)}
      {/* In front: flame trees, the road, the Flag Tower. */}
      {[-38, -31, -24, -17, -10, 10, 17, 24, 31, 38].map((x) => <BigTree key={x} at={[x, 0, 43]} size={0.95} crown="#d8432a" crown2="#e8642f" />)}
      <Road line={[[-150, 48], [150, 48]]} width={4} dark={dark} />
      <Traffic dark={dark} motion={motion} lanes={[
        { line: [[-110, 47], [110, 47]], speed: 3.2, kinds: ['cyclo', 'moto', 'moto', 'cyclo', 'moto', 'car', 'moto', 'moto'] },
        { line: [[110, 49], [-110, 49]], speed: 3.4, kinds: ['moto', 'moto', 'cyclo', 'moto', 'moto', 'taxi', 'moto'] },
      ]} />
      <group position={[0, 0, 68]}>
        <Box size={[16, 2.8, 11]} color="#8f8a78" />
        <Box at={[0, 2.8, 0]} size={[11.5, 2.4, 7.5]} color="#9a957f" />
        <Box at={[0, 5.2, 0]} size={[7.5, 2, 5]} color="#a5a08a" />
        <Flag at={[0, 7.2, 0]} height={20} size={5} motion={motion} />
      </group>
      <HouseRow z={56} from={-90} to={-10} kind="hue" facing={-1} dark={dark} />
      <HouseRow z={56} from={10} to={90} kind="hue" facing={-1} dark={dark} seed={8} />
      <Crowd people={HUE_PEOPLE} motion={motion} />
      <Mountain at={[-30, 0, -110]} r={30} h={16} color={dark ? '#26332f' : '#86a68a'} />
      <Mountain at={[35, 0, -115]} r={24} h={12} color={dark ? '#26332f' : '#94b496'} />
    </group>
  )
}

// ── Đà Nẵng: Cầu Rồng (radius 38) ──────────────────────────────────────────

const DANANG_PEOPLE = [
  { line: [[-14, 18.5], [14, 18.5]], speed: 0.9 },
  { line: [[14, 21], [-14, 21]], speed: 1.0, phase: 0.3, look: 'visitor', color: '#e889b0', hat: 'hair' },
  { at: [-6.2, 24], face: Math.PI, look: 'visitor', color: '#f2b705' },
  { at: [-5.6, 24.4], face: Math.PI, look: 'child', color: '#2f8f6f' },
  { line: [[-2.2, -12], [-2.2, 12]], y: 3, speed: 1.0, look: 'visitor', color: '#2b4f7a', hat: 'hair' },
  { line: [[2.2, 12], [2.2, -12]], y: 3, speed: 0.8, phase: 0.4, look: 'aodai', color: '#f8f4ea' },
  { line: [[-30, -20], [30, -20]], speed: 1.1 },
]

function DaNang({ dark, motion }) {
  const backTowers = useMemo(() => { const r = seeded(4); return Array.from({ length: 20 }, (_, i) => [-110 + i * 11 + r() * 3, -56 - r() * 14]) }, [])
  const frontTowers = useMemo(() => { const r = seeded(7); return Array.from({ length: 16 }, (_, i) => [-90 + i * 12 + r() * 3, 56 + r() * 12]) }, [])
  return (
    <group>
      {/* The Hàn river, the dragon bridge crossing it. */}
      <Water size={[320, 28]} at={[0, 0.013, 0]} color={dark ? '#1f4f6a' : '#3a86ad'} />
      {[-1, 1].map((s) => <Box key={s} at={[0, 0, s * 14.15]} size={[320, 0.4, 0.3]} color="#d9d3c4" />)}
      <Boats dark={dark} motion={motion} lanes={[{ line: [[-120, -6], [120, -6]], speed: 2.4, count: 5, kind: 'tour' }, { line: [[120, 6], [-120, 6]], speed: 2.8, count: 4, kind: 'fishing' }]} />
      {[-1, 1].flatMap((s) => [-80, -66, -52, -40, 40, 52, 66, 80].map((x) => <Tree key={`${s}${x}`} at={[x, 0, s * 16]} kind="palm" size={8} rotation={x} />))}
      <Road line={[[-150, 44], [150, 44]]} width={4.5} dark={dark} />
      <Road line={[[-150, -44], [150, -44]]} width={4.5} dark={dark} />
      <Traffic dark={dark} motion={motion} lanes={[
        { line: [[-110, 43], [110, 43]], speed: 4.5, kinds: ['moto', 'car', 'moto', 'moto', 'taxi', 'moto', 'bus', 'moto', 'moto'] },
        { line: [[110, 45], [-110, 45]], speed: 4.2, kinds: ['moto', 'moto', 'taxi', 'moto', 'car', 'moto', 'moto'] },
        { line: [[110, -43], [-110, -43]], speed: 4.5, kinds: ['moto', 'car', 'moto', 'moto', 'moto', 'taxi', 'moto'] },
      ]} />
      <Towers spots={backTowers} dark={dark} />
      <Towers spots={frontTowers} dark={dark} seed={12} />
      <Mountain at={[90, 0, -120]} r={40} h={24} color={dark ? '#22302c' : '#6f9a7a'} />
      <Crowd people={DANANG_PEOPLE} motion={motion} />
    </group>
  )
}

// ── Hội An: Chùa Cầu (radius 24) ───────────────────────────────────────────

const HOIAN_PEOPLE = [
  { line: [[-8.5, -20], [-8.5, 20]], speed: 0.7, look: 'aodai', color: '#e4442b' },
  { line: [[-10, 20], [-10, -20]], speed: 0.8, phase: 0.3, look: 'visitor', color: '#f8f4ea', hat: 'hair' },
  { line: [[8.5, 20], [8.5, -20]], speed: 0.75, look: 'vendor', color: '#2f6fb8' },
  { line: [[10.2, -20], [10.2, 20]], speed: 0.9, phase: 0.6, look: 'aodai', color: '#2f8f6f' },
  { line: [[-6.5, -0.8], [6.5, -0.8]], y: 1.4, speed: 0.6, look: 'aodai', color: '#f2b705' },
  { at: [-11.6, -12], face: Math.PI / 2, look: 'visitor', color: '#7a5cd6' },
  { at: [11.4, -8], face: -Math.PI / 2, look: 'vendor', color: '#e86a2a' },
]

const LANTERN_COLOURS = ['#e4442b', '#f2b705', '#e86a2a', '#8f3aa8', '#2f8f6f', '#2f6fb8']

function HoiAn({ dark, motion }) {
  // Strings of silk lanterns across the streets, sagging between the house fronts.
  const strings = useMemo(() => [-20, -14, -8, 8, 14, 20].map((z) => {
    const a = [-13, 3.9, z], b = [13, 3.9, z + 1.5]
    return Array.from({ length: 19 }, (_, i) => { const t = i / 18; return [a[0] + (b[0] - a[0]) * t, a[1] - Math.sin(t * Math.PI) * 0.7, a[2] + (b[2] - a[2]) * t] })
  }), [])
  return (
    <group>
      {/* The canal under the bridge, with boats tied up and paper lanterns drifting. */}
      <Water size={[8, 320]} at={[0, 0.013, 0]} color={dark ? '#1f4a40' : '#5a8f7a'} />
      {[[-2.6, 9, 0.2], [2.4, 15, 3.1], [-2.5, -10, -0.1], [2.6, -17, 3.0], [-2.4, 28, 0], [2.5, -30, 3.1]].map(([x, z, r], i) => <group key={i} position={[x, 0, z]} rotation={[0, r, 0]}><Boat kind="sampan" dark={dark} /></group>)}
      <RiverLanterns z0={-2.4} z1={2.4} along="z" motion={motion} />
      {strings.map((pts, i) => (
        <group key={i}>
          <SceneryWire points={pts} color="#3a2a1a" />
          {pts.slice(1, -1).map((p, k) => <Lantern key={k} at={[p[0], p[1] - 0.3, p[2]]} size={0.2} color={LANTERN_COLOURS[(k + i) % LANTERN_COLOURS.length]} glow={dark ? 1.8 : 0.6} />)}
        </group>
      ))}
      {/* Yellow merchant houses along both streets. */}
      <HouseRow x={-13} from={-90} to={90} kind="hoian" facing={1} dark={dark} lanterns />
      <HouseRow x={13} from={-90} to={90} kind="hoian" facing={-1} dark={dark} seed={9} lanterns />
      <HouseRow x={-26} from={-90} to={90} kind="hoian" facing={1} dark={dark} seed={13} />
      <HouseRow x={26} from={-90} to={90} kind="hoian" facing={-1} dark={dark} seed={17} />
      <Crowd people={HOIAN_PEOPLE} motion={motion} />
    </group>
  )
}

// ── Nha Trang: Tháp Bà Ponagar (radius 30) ─────────────────────────────────

const NHATRANG_PEOPLE = [
  { at: [-6, 23], face: 0.4, look: 'cham' }, { at: [-5, 24], face: 0.2, look: 'cham' },
  { line: [[-12, 18], [12, 18]], speed: 0.8, look: 'visitor', color: '#f8f4ea' },
  { line: [[12, 21], [-12, 21]], speed: 0.7, look: 'visitor', color: '#e4442b', hat: 'hair' },
  { line: [[-12, 0], [-5, 0]], y: 3, speed: 0.6, look: 'aodai', color: '#2f6fb8' },
  { line: [[-50, 34.2], [50, 34.2]], speed: 1.0, look: 'vendor', color: '#2f8f6f' },
]

function NhaTrang({ dark, motion }) {
  return (
    <group>
      {/* The Cái river behind the hill, its boats, and the sea beyond. */}
      <Water size={[320, 10]} at={[0, 0.03, -42]} color={dark ? '#1f4f6a' : '#3f93bd'} />
      <Water size={[360, 120]} at={[0, 0.02, -122]} color={dark ? '#173a55' : '#2f7fb0'} />
      <Box at={[0, 0, -60]} size={[360, 0.05, 4]} color="#e8d7a8" />
      <Boats dark={dark} motion={motion} lanes={[{ line: [[-110, -40], [110, -40]], speed: 1.2, count: 6, kind: 'fishing' }, { line: [[110, -44], [-110, -44]], speed: 0.8, count: 5, kind: 'basket' }]} />
      {[[-30, -100], [15, -110], [50, -95]].map(([x, z], i) => <Mountain key={i} at={[x, 0, z]} r={14 + i * 3} h={9 + i * 3} color={dark ? '#22302c' : '#7da07f'} />)}
      {around(32.5, 34, { seed: 3, jitter: 0.1 }).map((p, i) => <Tree key={i} at={[p.x, 0, p.z]} kind="palm" size={8 + p.rand() * 3} rotation={p.rand() * 6} />)}
      <Road line={[[-150, 36], [150, 36]]} width={4} dark={dark} />
      <Traffic dark={dark} motion={motion} lanes={[
        { line: [[-110, 35], [110, 35]], speed: 4, kinds: ['moto', 'moto', 'taxi', 'moto', 'bus', 'moto', 'moto'] },
        { line: [[110, 37], [-110, 37]], speed: 3.8, kinds: ['moto', 'car', 'moto', 'moto', 'moto', 'moto'] },
      ]} />
      <HouseRow z={42} from={-90} to={90} kind="coast" facing={-1} dark={dark} />
      <HouseRow z={-48} from={-90} to={90} kind="coast" facing={1} dark={dark} seed={14} />
      <Crowd people={NHATRANG_PEOPLE} motion={motion} />
    </group>
  )
}

// ── TP. Hồ Chí Minh: Chợ Bến Thành (radius 42) ─────────────────────────────

const SAIGON_PEOPLE = [
  { ring: 34, speed: 0.9, phase: 0.5 }, { ring: 35.5, speed: -0.8, phase: 2.0, look: 'aodai', color: '#f8f4ea' },
  { ring: 34.5, speed: 1.0, phase: 3.4, hat: 'hair' }, { ring: 36, speed: -1.1, phase: 4.6, look: 'vendor', color: '#2f6fb8' },
  { line: [[-1.1, 0.5], [-1.1, -22]], speed: 0.8, look: 'visitor', color: '#e889b0', hat: 'hair' },
  { line: [[10.7, -22], [10.7, 0.5]], speed: 0.7, look: 'aodai', color: '#e4442b' },
  { line: [[-10.7, 0.5], [-10.7, -22]], speed: 0.9, look: 'visitor', color: '#2f8f6f' },
  { ring: 52.2, speed: 1.1, phase: 0.2 }, { ring: 52.4, speed: -1.0, phase: 1.6, look: 'vendor', color: '#7a5cd6' },
  { ring: 52.2, speed: 1.2, phase: 3.0, hat: 'hair' }, { ring: 52.4, speed: -1.2, phase: 4.4 },
]

function Saigon({ dark, motion }) {
  const far = useMemo(() => around(80, 26, { seed: 21, jitter: 0.15 }).map((p) => [p.x + (p.rand() - 0.5) * 10, p.z + (p.rand() - 0.5) * 10]), [])
  return (
    <group>
      <Road ring={48.5} width={5.6} dark={dark} />
      <Traffic dark={dark} motion={motion} lanes={[
        { ring: 46.9, speed: 4.5, kinds: ['moto', 'moto', 'moto', 'moto', 'taxi', 'moto', 'moto', 'moto', 'car', 'moto', 'moto', 'moto', 'bus', 'moto', 'moto', 'moto'] },
        { ring: 48.5, speed: 3.8, kinds: ['moto', 'moto', 'moto', 'moto', 'moto', 'moto', 'moto', 'moto', 'moto', 'moto', 'moto', 'moto', 'moto', 'moto'] },
        { ring: 50.1, speed: -4, kinds: ['moto', 'moto', 'car', 'moto', 'moto', 'taxi', 'moto', 'moto', 'moto', 'moto', 'moto', 'bus', 'moto', 'moto', 'moto'] },
      ]} />
      {around(53, 26, { seed: 2 }).map((p, i) => <BigTree key={i} at={[p.x, 0, p.z]} size={1.1 + p.rand() * 0.3} />)}
      {around(53.6, 10, { seed: 7, jitter: 0.3 }).map((p, i) => <group key={`c${i}`} position={[p.x, 0, p.z]} rotation={[0, p.rot, 0]}><Decor kind="cart" dark={dark} variant={i} /></group>)}
      <HouseRing r={60} count={56} kind="saigon" dark={dark} seed={11} />
      <Towers spots={far} dark={dark} />
      {/* A tall tapered tower with a helipad, the skyline everyone knows from afar. */}
      <group position={[-34, 0, -96]}>
        <mesh geometry={TAPER} material={facadeMat('#9fb3c4', '#9fb3c4', 17, 6, 'glass', dark)} />
        <mesh position={[3.2, 36, 0]} rotation={[0, 0, -0.08]}><cylinderGeometry args={[2.6, 2.6, 0.3, 24]} /><meshStandardMaterial color="#6d757c" /></mesh>
        <Cyl at={[0, 52, 0]} r={0.1} h={6} color="#ccc" />
      </group>
      <Crowd people={SAIGON_PEOPLE} motion={motion} />
    </group>
  )
}

// ── Ninh Bình: Tràng An (radius 34, all water but the walks) ───────────────

const TRANGAN_PEOPLE = [
  { at: [-6.4, 24], y: 0.4, face: 0.3, look: 'visitor', color: '#2f6fb8' },
  { at: [-5.6, 24.4], y: 0.4, face: 0.1, look: 'child', color: '#f2b705' },
  { line: [[-7, 30], [7, 30]], y: 0.4, speed: 0.7, look: 'aodai', color: '#f8f4ea' },
  { line: [[-6, -18], [6, -18]], y: 0.4, speed: 0.6, look: 'visitor', color: '#e4442b' },
]

function TrangAnBasin({ dark, motion }) {
  const karsts = useMemo(() => around(62, 30, { seed: 31, jitter: 0.2 }).map((p, i) => ({ x: p.x * (0.6 + p.rand() * 0.8), z: p.z * (0.6 + p.rand() * 0.8), h: 18 + p.rand() * 28, r: 5 + p.rand() * 7, seed: i * 7 + 3 })).filter((k) => Math.hypot(k.x, k.z) - k.r > 38), [])
  const paddies = useMemo(() => around(40, 12, { seed: 8, jitter: 0.3 }).map((p) => ({ ...p, w: 5 + p.rand() * 4, d: 3 + p.rand() * 3, ripe: p.rand() > 0.5 })), [])
  return (
    <group>
      {paddies.map((p, i) => <Box key={i} at={[p.x, 0, p.z]} size={[p.w, 0.12, p.d]} rot={p.rot} color={p.ripe ? '#d8b23e' : '#7fb04e'} />)}
      {karsts.map((k, i) => <Karst key={i} at={[k.x, 0, k.z]} height={k.h} radius={k.r} seed={k.seed} />)}
      {[[-4, 17.4, 0.1], [4.2, 17.2, -0.1], [6.6, 17.6, 0.2], [-6.8, 17.3, -0.2]].map(([x, z, r], i) => <group key={i} position={[x, 0, z]} rotation={[0, r + Math.PI / 2, 0]}><Boat kind="sampan" dark={dark} /></group>)}
      <Boats dark={dark} motion={motion} lanes={[{ ring: 44, speed: -1, count: 8, kind: 'sampan' }, { ring: 50, speed: 0.8, count: 6, kind: 'sampan' }]} />
      <Birds motion={motion} color="#f4f1ea" count={6} radius={30} height={16} />
      <Crowd people={TRANGAN_PEOPLE} motion={motion} />
    </group>
  )
}

// ── Sa Pa: ruộng bậc thang (radius 30) ─────────────────────────────────────

const SAPA_PEOPLE = [
  { line: [[-14, 14], [-4, 20]], speed: 0.6, look: 'hmong' }, { line: [[14, 15], [4, 20]], speed: 0.7, phase: 0.5, look: 'hmong' },
  { at: [-12, 9], face: 1.2, look: 'hmong' }, { at: [-11.4, 9.6], face: 1.4, look: 'child', color: '#d8437a' },
  { at: [-3.5, -9.5], y: 5.4, face: 0.4, look: 'hmong' },
  { line: [[-20, 22], [20, 22]], speed: 0.8, look: 'visitor', color: '#2f6fb8' },
]

function Sapa({ dark, motion }) {
  const hills = useMemo(() => around(52, 14, { seed: 41, jitter: 0.25 }).map((p, i) => ({ x: p.x * (0.8 + p.rand() * 0.5), z: p.z * (0.8 + p.rand() * 0.5), r: 10 + p.rand() * 8, steps: 10 + Math.floor(p.rand() * 5), seed: i + 2 })).filter((h) => Math.hypot(h.x, h.z) - h.r > 33), [])
  const houses = useMemo(() => around(37, 10, { seed: 12, jitter: 0.3 }), [])
  return (
    <group>
      {hills.map((h, i) => <group key={i} position={[h.x, 0, h.z]} scale={[1, 9, 1]}><TerraceHill at={[0, 0, 0]} radius={h.r} steps={h.steps} seed={h.seed} /></group>)}
      {houses.map((p, i) => <group key={i} position={[p.x, 0, p.z]} rotation={[0, p.rot, 0]} scale={18}><HmongHouse at={[0, 0, 0]} /></group>)}
      {around(34, 36, { seed: 19, jitter: 0.15 }).map((p, i) => <Tree key={i} at={[p.x * (1 + p.rand() * 0.3), 0, p.z * (1 + p.rand() * 0.3)]} kind="pine" size={8 + p.rand() * 4} rotation={i} />)}
      {[[-34, 20], [30, 26], [36, -14]].map(([x, z], i) => <group key={i} position={[x, 0, z]} rotation={[0, i * 2, 0]}><Buffalo motion={motion} /></group>)}
      {[[0, -120, 45, 70, true], [-60, -105, 36, 52, false], [60, -108, 40, 58, true], [-105, -60, 32, 42, false], [105, -60, 36, 46, false], [-90, 45, 30, 34, false], [90, 60, 32, 38, false]].map(([x, z, r, h, snow], i) => <Mountain key={i} at={[x, 0, z]} r={r} h={h} color={dark ? '#24312f' : '#5f7f74'} snow={snow} />)}
      <Clouds dark={dark} motion={motion} low radius={70} />
      <Crowd people={SAPA_PEOPLE} motion={motion} />
    </group>
  )
}

const COMPOSITIONS = {
  'chua-mot-cot': { Scene: HanoiPagoda, ground: '#a9b89a', groundDark: '#2a3a30' },
  'ngo-mon-hue': { Scene: HueCitadel, ground: '#9fbf7f', groundDark: '#24382e' },
  'cau-rong': { Scene: DaNang, ground: '#c9c3b6', groundDark: '#2c3234' },
  'chua-cau': { Scene: HoiAn, ground: '#c4b796', groundDark: '#33302a' },
  'thap-ba-ponagar': { Scene: NhaTrang, ground: '#b9c07f', groundDark: '#2c3a2c' },
  'cho-ben-thanh': { Scene: Saigon, ground: '#bdb6a8', groundDark: '#2c3032' },
  'trang-an': { Scene: TrangAnBasin, ground: '#3f8f86', groundDark: '#1f4a45', water: true },
  'ruong-bac-thang-sa-pa': { Scene: Sapa, ground: '#5f8f45', groundDark: '#1f3324' },
}

/** Everything around landmark `id`: the land, its town or countryside, and the grounds' furniture. */
export default function Surroundings({ id, scene, dark, motion }) {
  const c = COMPOSITIONS[id]
  if (!c) return null
  const { Scene } = c
  const R = scene?.radius ?? 20
  const color = dark ? c.groundDark : c.ground
  const groundMat = c.water ? mat(color, { roughness: 0.15, metalness: 0.25 }) : mat(color, { roughness: 1 })
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow material={groundMat}><circleGeometry args={[240, 64]} /></mesh>
      <Scene dark={dark} motion={motion} />
      {(scene?.decor ?? []).map(([kind, x, z, rot = 0, y = 0], i) => <group key={i} position={[x, y, z]} rotation={[0, rot, 0]}><Decor kind={kind} dark={dark} motion={motion} variant={i} /></group>)}
      <Clouds dark={dark} motion={motion} radius={R + 50} />
      {id !== 'trang-an' && <Birds motion={motion} radius={R + 6} height={R * 0.5 + 10} />}
    </group>
  )
}
