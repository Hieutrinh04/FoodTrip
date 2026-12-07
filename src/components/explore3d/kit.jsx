/* oxlint-disable react/only-export-components -- a kit of small 3D parts and their textures, used together */
import { useMemo } from 'react'
import * as THREE from 'three'

/*
 * The parts the landmark models are built from: textures painted in code
 * (no image files), Vietnamese curved roofs whose eaves turn up at the
 * corners, columns, railings, lanterns, trees and lotus. Everything is small
 * geometry, so the whole set stays light.
 */

export const PAL = {
  tile: '#a4432a', tileDark: '#7f2f1d', gold: '#e2a93b', goldTile: '#e0ad3f', wood: '#6e3a22', woodRed: '#9c2f22', lacquer: '#b8372a',
  stone: '#cfc4b0', stoneDark: '#8c7d6c', water: '#3f93bd', brick: '#b4532f', brickDark: '#8a3a21',
  cream: '#efe3c6', dragon: '#f2b705', dark: '#2b221c', white: '#f8f4ea', green: '#6fa35d', leaf: '#4f8a43', leafDark: '#3b6e35', trunk: '#6b4a2e',
  lotus: '#e889b0', lantern: '#e4442b',
}

function canvas2d(w, h) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return [c, c.getContext('2d')]
}

/** A small deterministic random source, so every visit paints the same walls. */
function rng(seed) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/**
 * Paints a colour map and, on a second canvas, its relief (light = raised),
 * used as a bump map: mortar sinks, tiles round over, wood grain ripples.
 */
function paint(w, h, seed, draw) {
  if (typeof document === 'undefined') return null
  const [c, g] = canvas2d(w, h), [bc, b] = canvas2d(w, h)
  b.fillStyle = '#808080'; b.fillRect(0, 0, w, h)
  draw(g, b, w, h, rng(seed))
  const map = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(bc)
  map.colorSpace = THREE.SRGBColorSpace
  for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8 }
  return { map, bump }
}

/** Speckles of grime, lichen or wear over a whole texture. */
function grime(g, w, h, r, count, colour, size = 3) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colour(r())
    const x = r() * w, y = r() * h, s = 0.5 + r() * size
    g.beginPath(); g.ellipse(x, y, s, s * (0.6 + r() * 0.8), r() * 3, 0, Math.PI * 2); g.fill()
  }
}

/** Rain streaks running down a wall from its top. */
function streaks(g, w, h, r, count, alpha) {
  for (let i = 0; i < count; i++) {
    const x = r() * w, len = h * (0.2 + r() * 0.7), grad = g.createLinearGradient(0, 0, 0, len)
    grad.addColorStop(0, `rgba(70,55,35,${alpha})`); grad.addColorStop(1, 'rgba(70,55,35,0)')
    g.fillStyle = grad; g.fillRect(x, 0, 1 + r() * 3, len)
  }
}

const PAINTERS = {
  // Âm dương roof tiles: rows of half-round tiles, each lit on its crown and shadowed in its trough, with moss in the joints.
  tiles: (g, b, w, h, r, glaze = null) => {
    const cols = 16, rows = 16, tw = w / cols, th = h / rows
    g.fillStyle = glaze ? '#9b6a18' : '#6f2a17'; g.fillRect(0, 0, w, h)
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const x = col * tw, y = row * th, v = r()
      const base = glaze ? [226 + v * 20, 168 + v * 30, 50 + v * 25] : [150 + v * 45, 62 + v * 22, 38 + v * 14]
      const grad = g.createLinearGradient(x, 0, x + tw, 0)
      grad.addColorStop(0, `rgb(${base.map((c) => c * 0.55).join(',')})`)
      grad.addColorStop(0.45, `rgb(${base.map((c) => Math.min(255, c * 1.12)).join(',')})`)
      grad.addColorStop(1, `rgb(${base.map((c) => c * 0.6).join(',')})`)
      g.fillStyle = grad; g.fillRect(x + 0.5, y, tw - 1, th - 1.5)
      const bg = b.createLinearGradient(x, 0, x + tw, 0)
      bg.addColorStop(0, '#303030'); bg.addColorStop(0.5, '#e0e0e0'); bg.addColorStop(1, '#303030')
      b.fillStyle = bg; b.fillRect(x, y, tw, th - 1.5)
      b.fillStyle = '#202020'; b.fillRect(x, y + th - 1.5, tw, 1.5)
    }
    if (glaze) for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,245,200,.35)'; g.fillRect(r() * w, r() * h, 1, 3) }
    else grime(g, w, h, r, 160, (v) => (v > 0.6 ? `rgba(70,90,40,${0.25 + v * 0.25})` : `rgba(30,20,15,${0.15 + v * 0.2})`), 2.5)
  },
  goldTiles: (g, b, w, h, r) => PAINTERS.tiles(g, b, w, h, r, true),
  // Fired bricks in running bond: each brick its own shade, chipped at the corners, sunk mortar between.
  brick: (g, b, w, h, r) => {
    g.fillStyle = '#b9a58a'; g.fillRect(0, 0, w, h)
    b.fillStyle = '#2a2a2a'; b.fillRect(0, 0, w, h)
    const bh = h / 16, bw = w / 8
    for (let row = 0; row < 16; row++) for (let x = (row % 2) * -bw / 2; x < w; x += bw) {
      const v = r(), y = row * bh
      g.fillStyle = `rgb(${150 + v * 50},${62 + v * 30},${38 + v * 20})`
      g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3)
      b.fillStyle = `rgb(${180 + v * 50},${180 + v * 50},${180 + v * 50})`; b.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3)
      if (r() > 0.6) { g.fillStyle = 'rgba(40,20,10,.35)'; g.fillRect(x + 1.5 + r() * (bw - 8), y + 1.5, 4 + r() * 4, 2 + r() * 2) }
    }
    grime(g, w, h, r, 120, (v) => `rgba(40,30,20,${v * 0.18})`, 3)
  },
  // Worn paving slabs, a little irregular, cracked here and there, with dirt gathered in the joints.
  stone: (g, b, w, h, r) => {
    g.fillStyle = '#6f6558'; g.fillRect(0, 0, w, h)
    b.fillStyle = '#202020'; b.fillRect(0, 0, w, h)
    const rows = 6, rh = h / rows
    for (let row = 0; row < rows; row++) {
      let x = (row % 2) * -rh * 0.7
      while (x < w) {
        const sw = rh * (1.1 + r() * 0.9), v = r(), y = row * rh
        g.fillStyle = `rgb(${172 + v * 40},${162 + v * 38},${142 + v * 34})`
        g.fillRect(x + 2, y + 2, sw - 4, rh - 4)
        const shade = g.createLinearGradient(x, y, x + sw, y + rh)
        shade.addColorStop(0, 'rgba(255,255,255,.08)'); shade.addColorStop(1, 'rgba(0,0,0,.12)')
        g.fillStyle = shade; g.fillRect(x + 2, y + 2, sw - 4, rh - 4)
        b.fillStyle = `rgb(${190 + v * 40},${190 + v * 40},${190 + v * 40})`; b.fillRect(x + 2, y + 2, sw - 4, rh - 4)
        if (r() > 0.7) {
          g.strokeStyle = 'rgba(50,40,30,.45)'; b.strokeStyle = '#404040'; g.lineWidth = b.lineWidth = 1
          const cx = x + r() * sw, cy = y + 3
          for (const ctx of [g, b]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (r() - 0.5) * 20, cy + rh * 0.5); ctx.lineTo(cx + (r() - 0.5) * 30, y + rh - 3); ctx.stroke() }
        }
        x += sw
      }
    }
    grime(g, w, h, r, 500, (v) => `rgba(${v > 0.5 ? '60,50,40' : '240,235,220'},${v * 0.12})`, 2)
  },
  // Planks of lacquered or bare wood: grain lines that wander, the odd knot.
  wood: (g, b, w, h, r) => {
    const planks = 6, pw = w / planks
    for (let i = 0; i < planks; i++) {
      const v = r(), x = i * pw
      g.fillStyle = `rgb(${96 + v * 30},${54 + v * 18},${30 + v * 12})`; g.fillRect(x, 0, pw, h)
      b.fillStyle = '#9a9a9a'; b.fillRect(x, 0, pw, h)
      for (let k = 0; k < 14; k++) {
        const gx = x + r() * pw, dark = r() > 0.5
        g.strokeStyle = dark ? 'rgba(40,18,6,.35)' : 'rgba(170,110,70,.18)'; b.strokeStyle = dark ? '#6a6a6a' : '#b0b0b0'
        g.lineWidth = b.lineWidth = 0.6 + r() * 1.2
        for (const ctx of [g, b]) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.bezierCurveTo(gx + (r() - 0.5) * 8, h / 3, gx + (r() - 0.5) * 8, (2 * h) / 3, gx + (r() - 0.5) * 6, h); ctx.stroke() }
      }
      if (r() > 0.5) { const ky = r() * h; g.fillStyle = 'rgba(45,20,8,.6)'; g.beginPath(); g.ellipse(x + pw / 2, ky, 3, 6, 0, 0, Math.PI * 2); g.fill() }
      g.fillStyle = 'rgba(20,8,2,.55)'; g.fillRect(x, 0, 1.5, h)
      b.fillStyle = '#303030'; b.fillRect(x, 0, 1.5, h)
    }
  },
  // Lime-washed plaster as old towns wear it: mottled, streaked by rain from the top, with hairline cracks.
  plaster: (g, b, w, h, r) => {
    g.fillStyle = '#efe5cc'; g.fillRect(0, 0, w, h)
    grime(g, w, h, r, 1100, (v) => (v > 0.5 ? `rgba(150,118,70,${v * 0.16})` : `rgba(255,252,240,${v * 0.26})`), 12)
    grime(b, w, h, r, 700, (v) => `rgba(${v > 0.5 ? 170 : 90},${v > 0.5 ? 170 : 90},${v > 0.5 ? 170 : 90},.25)`, 6)
    streaks(g, w, h, r, 30, 0.22)
    g.strokeStyle = 'rgba(90,70,45,.35)'; b.strokeStyle = '#505050'; g.lineWidth = b.lineWidth = 0.8
    for (let i = 0; i < 5; i++) {
      let x = r() * w, y = r() * h
      for (const ctx of [g, b]) { ctx.beginPath(); ctx.moveTo(x, y) }
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 24; y += r() * 18; g.lineTo(x, y); b.lineTo(x, y) }
      g.stroke(); b.stroke()
    }
  },
}

PAINTERS.weathered = (g, b, w, h, r) => {
  // Near-white, so it only shades the colour it is laid over: mottling, rain streaks, grime gathered low, chips.
  g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, w, h)
  grime(g, w, h, r, 1400, (v) => (v > 0.55 ? `rgba(120,105,85,${v * 0.13})` : `rgba(255,255,255,${v * 0.22})`), 14)
  streaks(g, w, h, r, 40, 0.18)
  const low = g.createLinearGradient(0, h * 0.75, 0, h)
  low.addColorStop(0, 'rgba(90,80,60,0)'); low.addColorStop(1, 'rgba(90,80,60,.12)')
  g.fillStyle = low; g.fillRect(0, 0, w, h)
  grime(g, w, h, r, 220, (v) => `rgba(70,60,45,${0.08 + v * 0.14})`, 1.6)
  grime(b, w, h, r, 900, (v) => `rgba(${v > 0.5 ? 175 : 85},${v > 0.5 ? 175 : 85},${v > 0.5 ? 175 : 85},.22)`, 8)
}

// How rough each surface is: glazed tiles shine, plaster and stone do not.
const ROUGHNESS = { tiles: 0.72, goldTiles: 0.38, brick: 0.92, stone: 0.9, wood: 0.68, plaster: 0.95 }
const BUMP = { tiles: 2.2, goldTiles: 1.6, brick: 2.4, stone: 2, wood: 0.8, plaster: 0.9 }

const TEXTURES = new Map()
/** A cached painted texture and its relief: 'tiles' | 'goldTiles' | 'brick' | 'stone' | 'wood' | 'plaster'. */
export function texture(kind) {
  if (TEXTURES.has(kind)) return TEXTURES.get(kind)
  const painter = PAINTERS[kind]
  const size = kind === 'wood' ? [256, 512] : [512, 512]
  const t = painter ? paint(size[0], size[1], kind.length * 7919, painter) : null
  TEXTURES.set(kind, t)
  return t
}

const REPEATS = new Map()
/** The texture repeated `rx` × `ry` times; one shared copy per repeat, so parts painted alike can be merged into one draw. */
function repeated(kind, rx, ry) {
  const key = `${kind}|${rx.toFixed(2)}|${ry.toFixed(2)}`
  if (!REPEATS.has(key)) {
    const t = texture(kind)
    if (!t) return null
    const map = t.map.clone(), bump = t.bump.clone()
    for (const x of [map, bump]) { x.repeat.set(rx, ry); x.needsUpdate = true }
    REPEATS.set(key, { map, bump })
  }
  return REPEATS.get(key)
}

/** A material with a painted texture repeated `rx` × `ry` times, with its relief. */
export function Painted({ kind, rx = 1, ry = 1, color = '#ffffff', ...rest }) {
  const t = repeated(kind, rx, ry)
  return <meshStandardMaterial map={t?.map ?? null} bumpMap={t?.bump ?? null} bumpScale={BUMP[kind] ?? 1} color={color} roughness={ROUGHNESS[kind] ?? 0.8} {...rest} />
}

/** A box standing on `at` (its base, not its centre). */
export function Block({ size, at = [0, 0, 0], color, tex, rx, ry, rotation }) {
  return (
    <mesh position={[at[0], at[1] + size[1] / 2, at[2]]} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={size} />
      {tex ? <Painted kind={tex} rx={rx} ry={ry} color={color} /> : <meshStandardMaterial color={color} roughness={0.75} />}
    </mesh>
  )
}

/**
 * A Vietnamese roof: a concave surface that is steep under the ridge, flattens
 * towards the eaves and turns up at the corners. `gable` makes a ridge along x
 * (two slopes); otherwise four slopes (hipped).
 */
export function CurvedRoof({ width, depth, height, lift = height * 0.35, gable = false, at = [0, 0, 0], tex = 'tiles', color = '#ffffff', ridge = true, ridgeColor = PAL.tileDark }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, depth, 36, 24)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      const nx = Math.abs(x) / (width / 2), nz = Math.abs(z) / (depth / 2)
      // How far up the slope (0 at the eave, 1 at the ridge): to the nearest eave, over half the shorter side.
      const t = gable ? 1 - nz : Math.min(width / 2 - Math.abs(x), depth / 2 - Math.abs(z)) / (Math.min(width, depth) / 2)
      let y = height * Math.pow(Math.max(0, Math.min(1, t)), 1.65)
      y += lift * Math.pow(nx * nz, 5) // corners turn up
      y += lift * 0.18 * Math.pow(Math.max(nx, nz), 10)
      p.setY(i, y)
    }
    g.computeVertexNormals()
    return g
  }, [width, depth, height, lift, gable])
  return (
    <group position={at}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <Painted kind={tex} rx={width * 3} ry={depth * 3} color={color} side={THREE.DoubleSide} />
      </mesh>
      {ridge && gable && <Block size={[width * 0.86, height * 0.1, height * 0.1]} at={[0, height * 0.98, 0]} color={ridgeColor} />}
      {ridge && gable && [-1, 1].map((s) => (
        <mesh key={s} position={[s * width * 0.43, height * 1.12, 0]} rotation={[0, 0, s * -0.6]} castShadow>
          <torusGeometry args={[height * 0.13, height * 0.035, 6, 12, Math.PI * 1.2]} />
          <meshStandardMaterial color={ridgeColor} />
        </mesh>
      ))}
      {ridge && !gable && <mesh position={[0, height * 1.06, 0]} castShadow><sphereGeometry args={[height * 0.1, 12, 10]} /><meshStandardMaterial color={PAL.gold} metalness={0.4} roughness={0.35} /></mesh>}
    </group>
  )
}

export function Column({ at, height, radius = 0.025, color = PAL.lacquer }) {
  return (
    <group position={at}>
      <mesh position={[0, height / 2, 0]} castShadow><cylinderGeometry args={[radius, radius * 1.1, height, 10]} /><meshStandardMaterial color={color} roughness={0.55} /></mesh>
      <mesh position={[0, 0.01, 0]}><cylinderGeometry args={[radius * 1.7, radius * 1.8, 0.02, 10]} /><meshStandardMaterial color={PAL.stone} /></mesh>
    </group>
  )
}

/** A low railing from `from` to `to` (x, z), with posts. */
export function Railing({ from, to, y = 0, height = 0.08, color = PAL.woodRed, posts = 6 }) {
  const dx = to[0] - from[0], dz = to[1] - from[1]
  const len = Math.hypot(dx, dz), angle = Math.atan2(dz, dx)
  return (
    <group position={[from[0], y, from[1]]} rotation={[0, -angle, 0]}>
      <mesh position={[len / 2, height, 0]}><boxGeometry args={[len, 0.012, 0.012]} /><meshStandardMaterial color={color} /></mesh>
      {Array.from({ length: posts + 1 }, (_, i) => <mesh key={i} position={[(len * i) / posts, height / 2, 0]}><boxGeometry args={[0.012, height, 0.012]} /><meshStandardMaterial color={color} /></mesh>)}
    </group>
  )
}

/** A red hanging lantern with a gold cap and tassel. */
export function Lantern({ at, size = 0.05, color = PAL.lantern, glow = 0.6 }) {
  return (
    <group position={at}>
      <mesh><sphereGeometry args={[size, 14, 12]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={0.6} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[0, s * size * 0.95, 0]}><cylinderGeometry args={[size * 0.45, size * 0.45, size * 0.18, 10]} /><meshStandardMaterial color={PAL.gold} /></mesh>)}
      <mesh position={[0, -size * 1.45, 0]}><cylinderGeometry args={[size * 0.08, size * 0.02, size * 0.6, 6]} /><meshStandardMaterial color={PAL.gold} /></mesh>
    </group>
  )
}

/** A tree: 'round' (crown of balls), 'pine', 'palm' or 'bamboo'. */
export function Tree({ at, kind = 'round', size = 1, rotation = 0 }) {
  if (kind === 'palm') {
    return (
      <group position={at} scale={size} rotation={[0, rotation, 0]}>
        <mesh position={[0.02, 0.22, 0]} rotation={[0, 0, -0.12]} castShadow><cylinderGeometry args={[0.012, 0.02, 0.45, 6]} /><meshStandardMaterial color={PAL.trunk} /></mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[0.05, 0.44, 0]} rotation={[0, (i / 7) * Math.PI * 2, -1.05]} castShadow>
            <coneGeometry args={[0.03, 0.26, 3, 1]} /><meshStandardMaterial color={i % 2 ? PAL.leaf : PAL.leafDark} flatShading />
          </mesh>
        ))}
      </group>
    )
  }
  if (kind === 'bamboo') {
    return (
      <group position={at} scale={size}>
        {[[0, 0], [0.04, 0.03], [-0.03, 0.04], [0.02, -0.04]].map(([x, z], i) => (
          <group key={i} position={[x, 0, z]} rotation={[x * 3, 0, z * 3]}>
            <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.008, 0.01, 0.4, 5]} /><meshStandardMaterial color="#7fa04a" /></mesh>
            <mesh position={[0, 0.38, 0]}><coneGeometry args={[0.05, 0.14, 5]} /><meshStandardMaterial color={PAL.leaf} flatShading /></mesh>
          </group>
        ))}
      </group>
    )
  }
  if (kind === 'pine') {
    return (
      <group position={at} scale={size} rotation={[0, rotation, 0]}>
        <mesh position={[0, 0.06, 0]} castShadow><cylinderGeometry args={[0.015, 0.02, 0.12, 6]} /><meshStandardMaterial color={PAL.trunk} /></mesh>
        {[0, 1, 2].map((i) => <mesh key={i} position={[0, 0.14 + i * 0.09, 0]} castShadow><coneGeometry args={[0.11 - i * 0.03, 0.16, 7]} /><meshStandardMaterial color={i % 2 ? PAL.leaf : PAL.leafDark} flatShading /></mesh>)}
      </group>
    )
  }
  return (
    <group position={at} scale={size} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.08, 0]} castShadow><cylinderGeometry args={[0.018, 0.026, 0.16, 6]} /><meshStandardMaterial color={PAL.trunk} /></mesh>
      {[[0, 0.22, 0, 0.1], [0.06, 0.19, 0.03, 0.07], [-0.05, 0.2, -0.03, 0.075], [0.01, 0.28, -0.02, 0.07]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} castShadow><icosahedronGeometry args={[r, 0]} /><meshStandardMaterial color={i % 2 ? PAL.leaf : PAL.leafDark} flatShading /></mesh>
      ))}
    </group>
  )
}

/** A lotus leaf with, sometimes, a pink flower. */
export function Lotus({ at, flower = false, scale = 1 }) {
  return (
    <group position={at} scale={scale}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.05, 12, 0.3, Math.PI * 1.85]} /><meshStandardMaterial color={PAL.leaf} side={THREE.DoubleSide} /></mesh>
      {flower && <mesh position={[0.01, 0.03, 0]}><coneGeometry args={[0.022, 0.05, 6]} /><meshStandardMaterial color={PAL.lotus} flatShading /></mesh>}
    </group>
  )
}

/** Water with a gentle sheen. */
export function Water({ size, at = [0, 0, 0], color = PAL.water }) {
  return (
    <mesh position={[at[0], at[1] + 0.005, at[2]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.12} metalness={0.25} />
    </mesh>
  )
}
