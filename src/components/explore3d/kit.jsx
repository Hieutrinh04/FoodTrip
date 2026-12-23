/* oxlint-disable react/only-export-components -- a kit of small 3D parts and their textures, used together */
import { useContext, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { roofGeometry } from '../../lib/landmarkGeometry.js'
import { SceneryDetailContext, SurfaceDetailContext } from './SurfaceDetailContext.js'
import { foliageCrownGeometry, lotusPetalsGeometry, roofEdgingGeometry } from '../../lib/walkSceneryGeometry.js'
import { sceneAssets } from '../../lib/sceneAssets.js'
import { warmSceneImages } from '../../lib/warmSceneImages.js'
import { WALK_BLOCK, WALK_COLUMN, WALK_COLUMN_BASE } from '../../lib/walkPrimitiveGeometry.js'
import { paintSink } from '../../lib/paintSink.js'
import { lanternAssets } from '../../lib/lanternAssets.js'
import { createLanternGroup } from '../../lib/lanternGroup.js'
import { paintWaterTexture } from '../../lib/waterTexturePixels.js'
import { createRoofGroup } from '../../lib/roofGroup.js'
import { roofMaterialSurfaces } from '../../lib/roofMaterialSurfaces.js'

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

const PALM_FROND = new THREE.PlaneGeometry(0.34, 0.09, 12, 2)
const TREE_CROWN = foliageCrownGeometry()
const TREE_CROWN_LIGHT = foliageCrownGeometry(1)
const LOTUS_PETALS = lotusPetalsGeometry()
{
  const p = PALM_FROND.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = (p.getX(i) + 0.17) / 0.34
    const across = p.getY(i)
    p.setXYZ(i, t * 0.34, Math.sin(t * Math.PI) * 0.055 - t * t * 0.07, across * Math.sin(t * Math.PI))
  }
  PALM_FROND.computeVertexNormals()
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
function paint(w, h, seed, draw, relief = true, colorImage = null) {
  if (typeof document === 'undefined') return null
  let bump = null
  if (!colorImage || relief) {
    const [c, g] = colorImage ? [null, paintSink()] : canvas2d(w, h)
    const [bc, b] = relief ? canvas2d(w, h) : [null, paintSink()]
    b.fillStyle = '#808080'; b.fillRect(0, 0, w, h)
    draw(g, b, w, h, rng(seed))
    colorImage ??= c
    if (relief) bump = new THREE.CanvasTexture(bc)
  }
  const map = new THREE.CanvasTexture(colorImage)
  map.colorSpace = THREE.SRGBColorSpace
  const configure = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t }
  configure(map); if (bump) configure(bump)
  return { map, get bump() {
    if (!bump) {
      const full = paint(w, h, seed, draw, true, colorImage)
      bump = full.bump; full.map.dispose()
    }
    return bump
  }, dispose() { map.dispose(); bump?.dispose() } }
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
      const base = glaze === 'green' ? [53 + v * 22, 105 + v * 24, 80 + v * 18] : glaze ? [226 + v * 20, 168 + v * 30, 50 + v * 25] : [150 + v * 45, 62 + v * 22, 38 + v * 14]
      const grad = g.createLinearGradient(x, 0, x + tw, 0)
      grad.addColorStop(0, `rgb(${base.map((c) => c * 0.72).join(',')})`)
      grad.addColorStop(0.45, `rgb(${base.map((c) => Math.min(255, c * 1.05)).join(',')})`)
      grad.addColorStop(1, `rgb(${base.map((c) => c * 0.78).join(',')})`)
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
  greenTiles: (g, b, w, h, r) => PAINTERS.tiles(g, b, w, h, r, 'green'),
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

PAINTERS.water = paintWaterTexture

PAINTERS.rice = (g, b, w, h, r) => {
  g.fillStyle = '#ddd8af'; g.fillRect(0, 0, w, h)
  for (let row = 0; row < 32; row++) for (let i = 0; i < 80; i++) {
    const x = i / 80 * w + r() * 3, y = row / 32 * h + Math.sin(i * 0.08) * 3
    g.strokeStyle = r() > 0.45 ? '#dcd284' : '#6e7e36'
    g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x - 1, y - 3 - r() * 4); g.stroke()
    b.fillStyle = '#bdbdbd'; b.fillRect(x, y, 1, 4)
  }
}

PAINTERS.grass = (g, b, w, h, r) => {
  g.fillStyle = '#b8c69c'; g.fillRect(0, 0, w, h)
  grime(g, w, h, r, 4500, (v) => v > 0.5 ? 'rgba(47,68,27,.22)' : 'rgba(228,220,170,.2)', 3)
  grime(b, w, h, r, 2200, () => '#a2a2a2', 1.5)
}

PAINTERS.woven = (g, b, w, h, r) => {
  g.fillStyle = '#d2c3a5'; g.fillRect(0, 0, w, h)
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
    const across = ((x + y) / 8) % 2 === 0
    g.fillStyle = r() > 0.5 ? '#b9a98c' : '#e0d1ad'
    g.fillRect(x + 1, y + 1, across ? 7 : 5, across ? 5 : 7)
    b.fillStyle = across ? '#b0b0b0' : '#777777'; b.fillRect(x + 1, y + 1, 6, 6)
  }
  for (let y = 24; y < h; y += 64) { g.fillStyle = '#7f827a'; g.fillRect(0, y, w, 4); g.fillRect(0, y + 8, w, 2) }
}

PAINTERS.ceramic = (g, b, w, h) => {
  g.fillStyle = '#f1eee1'; g.fillRect(0, 0, w, h)
  g.strokeStyle = '#526e87'; g.lineWidth = 3
  for (const y of [h * 0.12, h * 0.16, h * 0.72, h * 0.77]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() }
  for (let x = 0; x < w; x += 48) { g.beginPath(); g.ellipse(x + 24, h * 0.43, 14, 25, 0.4, 0, Math.PI * 2); g.stroke() }
}

PAINTERS.paving = (g, b, w, h, r) => {
  const step = w / 8
  g.fillStyle = '#928977'; g.fillRect(0, 0, w, h)
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const shade = 197 + r() * 24
    g.fillStyle = `rgb(${shade + 10},${shade + 2},${shade - 16})`; g.fillRect(x + 1, y + 1, step - 2, step - 2)
    b.fillStyle = '#b4b4b4'; b.fillRect(x + 1, y + 1, step - 2, step - 2)
    if ((x / step + y / step) % 4 === 0) {
      g.fillStyle = '#9c7960'; g.beginPath(); g.moveTo(x + step / 2, y + 5); g.lineTo(x + step - 5, y + step / 2); g.lineTo(x + step / 2, y + step - 5); g.lineTo(x + 5, y + step / 2); g.closePath(); g.fill()
    }
  }
  grime(g, w, h, r, 500, () => 'rgba(80,65,40,.06)', 2)
}

PAINTERS.caveRock = (g, b, w, h, r) => {
  g.fillStyle = '#aaa798'; g.fillRect(0, 0, w, h)
  for (let y = 0; y < h; y += 3) {
    const wave = Math.sin(y * 0.12) * 10 + Math.cos(y * 0.035) * 13
    g.fillStyle = `rgba(65,70,53,${0.06 + Math.abs(wave) / 170})`; g.fillRect(0, y, w, 3)
    b.fillStyle = `rgb(${128 + wave},${128 + wave},${128 + wave})`; b.fillRect(0, y, w, 3)
  }
  grime(g, w, h, r, 1400, () => 'rgba(40,55,35,.08)', 7)
  streaks(g, w, h, r, 45, 0.26)
}

// How rough each surface is: glazed tiles shine, plaster and stone do not.
const ROUGHNESS = { tiles: 0.82, goldTiles: 0.36, greenTiles: 0.4, brick: 0.94, stone: 0.92, wood: 0.74, plaster: 0.96, water: 0.24, rice: 0.94, grass: 1, woven: 0.96, ceramic: 0.28, paving: 0.9, caveRock: 0.78 }
// World-space relief: the old multi-unit bump values overwhelmed the miniatures.
const BUMP = { tiles: 0.018, goldTiles: 0.012, greenTiles: 0.012, brick: 0.022, stone: 0.025, wood: 0.009, plaster: 0.008, water: 0.016, rice: 0.012, grass: 0.015, woven: 0.008, ceramic: 0.002, paving: 0.01 }

const TEXTURES = new Map()
/** A cached painted texture and its relief: 'tiles' | 'goldTiles' | 'brick' | 'stone' | 'wood' | 'plaster'. */
export function texture(kind, relief = true) {
  if (TEXTURES.has(kind)) return TEXTURES.get(kind)
  const painter = PAINTERS[kind]
  const size = kind === 'wood' ? [256, 512] : [512, 512]
  const cached = painter ? warmSceneImages.take(`surface:${kind}`) : null
  const t = painter ? paint(size[0], size[1], kind.length * 7919, painter, relief, cached?.[0] ?? null) : null
  TEXTURES.set(kind, t)
  return t
}

const REPEATS = new Map()
/** The texture repeated `rx` × `ry` times; one shared copy per repeat, so parts painted alike can be merged into one draw. */
function repeated(kind, rx, ry, detail) {
  const key = `${kind}|${rx.toFixed(2)}|${ry.toFixed(2)}`
  if (!REPEATS.has(key)) {
    const t = texture(kind, detail)
    if (!t) return null
    const repeat = (original) => { const copy = original.clone(); copy.repeat.set(rx, ry); copy.needsUpdate = true; return copy }
    const map = repeat(t.map)
    let bump = null
    REPEATS.set(key, { map, get bump() { return bump ??= repeat(t.bump) }, dispose() { map.dispose(); bump?.dispose() } })
  }
  return REPEATS.get(key)
}

/** A material with a painted texture repeated `rx` × `ry` times, with its relief. */
export function Painted({ kind, rx = 1, ry = 1, color = '#ffffff', ...rest }) {
  const detail = useContext(SurfaceDetailContext)
  const t = repeated(kind, rx, ry, detail)
  return <meshStandardMaterial map={t?.map ?? null} bumpMap={detail ? t?.bump ?? null : null} bumpScale={detail ? BUMP[kind] ?? 0.015 : 0} color={color} roughness={ROUGHNESS[kind] ?? 0.8} {...rest} />
}

sceneAssets.register(() => {
  for (const t of REPEATS.values()) t.dispose()
  for (const [kind, t] of TEXTURES) if (t) { warmSceneImages.put(`surface:${kind}`, [t.map.image], 'surface'); t.dispose() }
  REPEATS.clear(); TEXTURES.clear()
})

/** A box standing on `at` (its base, not its centre). */
export function Block({ size, at = [0, 0, 0], color, tex, rx, ry, rotation }) {
  return (
    <mesh geometry={WALK_BLOCK} scale={size} position={[at[0], at[1] + size[1] / 2, at[2]]} rotation={rotation} castShadow receiveShadow>
      {tex ? <Painted kind={tex} rx={rx} ry={ry} color={color} /> : <meshStandardMaterial color={color} roughness={0.75} />}
    </mesh>
  )
}

/**
 * A Vietnamese roof: a concave surface that is steep under the ridge, flattens
 * towards the eaves and turns up at the corners. `gable` makes a ridge along x
 * (two slopes); otherwise four slopes (hipped).
 */
export function CurvedRoof({ width, depth, height, lift = height * 0.35, gable = false, at = [0, 0, 0], tex = 'tiles', color = '#ffffff', ridge = true, ridgeColor = PAL.tileDark, sceneryBudget = false }) {
  const detail = useContext(SurfaceDetailContext)
  const shape = useMemo(() => {
    const grid = { nx: 12, nz: 8 }
    const geometry = roofGeometry({ width, depth, height, lift, gable, ...(sceneryBudget ? { segmentsX: grid.nx, segmentsZ: grid.nz } : {}) })
    if (!sceneryBudget) return { shell: geometry }
    // One material per surface lets StaticBatch merge neighbouring shop roofs.
    const surfaces = roofMaterialSurfaces(geometry, grid)
    geometry.dispose()
    return { surfaces }
  }, [width, depth, height, lift, gable, sceneryBudget])
  const edging = useMemo(() => roofEdgingGeometry({ width, depth, height, lift, gable, ...(sceneryBudget ? { edgeSegments: 8 } : {}) }), [width, depth, height, lift, gable, sceneryBudget])
  const t = repeated(tex, Math.max(.5, width / 4), Math.max(.5, depth / 4), detail)
  const materials = useMemo(() => ({
    paint: new THREE.MeshStandardMaterial({ map: t?.map ?? null, bumpMap: detail ? t?.bump ?? null : null, bumpScale: detail ? BUMP[tex] ?? .015 : 0, color, roughness: ROUGHNESS[tex] ?? .8 }),
    soffit: new THREE.MeshStandardMaterial({ color: ridgeColor, roughness: .86 }),
    edge: new THREE.MeshStandardMaterial({ color: tex === 'wood' ? '#514335' : ridgeColor, roughness: .78 }),
    ...(ridge && gable ? { ridge: new THREE.MeshStandardMaterial({ color: ridgeColor, roughness: .75 }), curl: new THREE.MeshStandardMaterial({ color: ridgeColor }) } : {}),
    ...(ridge && !gable ? { finial: new THREE.MeshStandardMaterial({ color: PAL.gold, metalness: .4, roughness: .35 }) } : {}),
  }), [t, tex, detail, color, ridgeColor, ridge, gable])
  const object = useMemo(() => createRoofGroup({ shape, edging, materials, width, height, ridge, gable }), [shape, edging, materials, width, height, ridge, gable])
  useLayoutEffect(() => () => {
    shape.shell?.dispose(); shape.surfaces?.forEach(geometry => geometry.dispose()); edging.dispose()
  }, [shape, edging])
  useLayoutEffect(() => () => {
    for (const material of Object.values(materials)) if (!material.userData.retiredForScene) material.dispose()
  }, [materials])
  return <primitive object={object} position={at} dispose={null} />
}

export function Column({ at, height, radius = 0.025, color = PAL.lacquer }) {
  return (
    <group position={at}>
      <mesh geometry={WALK_COLUMN} scale={[radius, height, radius]} position={[0, height / 2, 0]} castShadow><meshStandardMaterial color={color} roughness={0.55} /></mesh>
      <mesh geometry={WALK_COLUMN_BASE} scale={[radius, 0.02, radius]} position={[0, 0.01, 0]}><meshStandardMaterial color={PAL.stone} /></mesh>
    </group>
  )
}

/** A low railing from `from` to `to` (x, z), with posts. */
export function Railing({ from, to, y = 0, height = 0.08, color = PAL.woodRed, posts = 6 }) {
  const dx = to[0] - from[0], dz = to[1] - from[1]
  const len = Math.hypot(dx, dz), angle = Math.atan2(dz, dx)
  return (
    <group position={[from[0], y, from[1]]} rotation={[0, -angle, 0]}>
      <mesh geometry={WALK_BLOCK} scale={[len, 0.012, 0.012]} position={[len / 2, height, 0]}><meshStandardMaterial color={color} /></mesh>
      {Array.from({ length: posts + 1 }, (_, i) => <mesh key={i} geometry={WALK_BLOCK} scale={[0.012, height, 0.012]} position={[(len * i) / posts, height / 2, 0]}><meshStandardMaterial color={color} /></mesh>)}
    </group>
  )
}

/** A red hanging lantern with a gold cap and tassel. */
export function Lantern({ at, size = 0.05, color = PAL.lantern, glow = 0.6 }) {
  const detail = useContext(SceneryDetailContext)
  const shapes = lanternAssets.geometry(size, detail), body = lanternAssets.body(color, glow), gold = lanternAssets.gold(PAL.gold)
  const object = useMemo(() => createLanternGroup(shapes, body, gold, size), [shapes, body, gold, size])
  return <primitive object={object} position={at} dispose={null} />
}

/** A tree: 'round' (crown of balls), 'pine', 'palm' or 'bamboo'. */
export function Tree({ at, kind = 'round', size = 1, rotation = 0 }) {
  const detail = useContext(SceneryDetailContext)
  if (kind === 'palm') {
    return (
      <group position={at} scale={size} rotation={[0, rotation, 0]}>
        <mesh position={[0.02, 0.22, 0]} rotation={[0, 0, -0.12]} castShadow><cylinderGeometry args={[0.012, 0.02, 0.45, 6]} /><meshStandardMaterial color={PAL.trunk} /></mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} geometry={PALM_FROND} position={[0.05, 0.44, 0]} rotation={[0, (i / 7) * Math.PI * 2, 0]} castShadow>
            <meshStandardMaterial color={i % 2 ? '#648446' : '#405f32'} side={THREE.DoubleSide} roughness={0.9} />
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
        {[0, 1, 2].map((i) => <mesh key={i} position={[0, 0.14 + i * 0.09, 0]} castShadow><coneGeometry args={[0.11 - i * 0.03, 0.16, 12]} /><meshStandardMaterial color={i % 2 ? '#54724a' : '#344f38'} roughness={1} /></mesh>)}
      </group>
    )
  }
  return (
    <group position={at} scale={size} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.1, 0]} castShadow><cylinderGeometry args={[0.014, 0.026, 0.2, 8]} /><meshStandardMaterial color={PAL.trunk} roughness={1} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.025, 0.175, s * 0.01]} rotation={[0, s * 0.4, s * -0.6]} castShadow><cylinderGeometry args={[0.006, 0.012, 0.1, 6]} /><meshStandardMaterial color={PAL.trunk} roughness={1} /></mesh>)}
      {[[0, 0.22, 0, 0.1], [0.06, 0.19, 0.03, 0.07], [-0.05, 0.2, -0.03, 0.075], [0.01, 0.28, -0.02, 0.07]].map(([x, y, z, r], i) => (
        <mesh key={i} geometry={detail ? TREE_CROWN : TREE_CROWN_LIGHT} position={[x, y, z]} rotation={[i * 0.4, i * 1.7, 0]} scale={[r * 1.15, r * 0.9, r]} castShadow><meshStandardMaterial color={i % 2 ? '#667c49' : '#435d3b'} roughness={0.98} /></mesh>
      ))}
    </group>
  )
}

/** A lotus leaf with, sometimes, a pink flower. */
export function Lotus({ at, flower = false, scale = 1 }) {
  return (
    <group position={at} scale={scale}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.05, 12, 0.3, Math.PI * 1.85]} /><meshStandardMaterial color={PAL.leaf} side={THREE.DoubleSide} /></mesh>
      {flower && <group position={[0.01, 0.012, 0]}>
        <mesh geometry={LOTUS_PETALS}><meshStandardMaterial color="#dca2b6" side={THREE.DoubleSide} roughness={0.85} /></mesh>
        <mesh position={[0, 0.009, 0]}><sphereGeometry args={[0.007, 8, 6]} /><meshStandardMaterial color="#d8b65d" roughness={0.9} /></mesh>
      </group>}
    </group>
  )
}

/** Water with a gentle sheen. */
export function Water({ size, at = [0, 0, 0], color = PAL.water }) {
  return (
    <mesh position={[at[0], at[1] + 0.005, at[2]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={size} />
      <Painted kind="water" rx={Math.max(0.5, size[0] * 0.65)} ry={Math.max(0.5, size[1] * 0.65)} color={color} metalness={0.12} />
    </mesh>
  )
}
