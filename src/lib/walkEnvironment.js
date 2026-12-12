import { blocked, floorAt, worldOf } from './walk.js'

export const WEATHER = ['clear', 'rain', 'mist']
export const PERIODS = ['auto', 'day', 'sunset', 'night']
export const clampVolume = (value) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(1, Number(value))) : 0.45
export const resolvePeriod = (period, dark) => PERIODS.includes(period) && period !== 'auto' ? period : dark ? 'night' : 'day'

const LIGHT = {
  day: { top: '#82b9df', horizon: '#efe6d4', sun: '#fff0d3', ground: '#8b9f8e', direct: 2.5, ambient: 1.05, exposure: 1, direction: [14, 24, 12] },
  sunset: { top: '#7f8fae', horizon: '#f0be91', sun: '#ffc48a', ground: '#827967', direct: 2.1, ambient: 0.8, exposure: 1.02, direction: [-28, 11, 14] },
  night: { top: '#101e32', horizon: '#263745', sun: '#bdcfe9', ground: '#35433e', direct: 0.75, ambient: 0.7, exposure: 1.12, direction: [-14, 22, -16] },
}

export function environmentLight(period, weather, radius) {
  const base = LIGHT[period] ?? LIGHT.day
  const overcast = weather === 'rain', mist = weather === 'mist'
  return { ...base, top: overcast ? (period === 'night' ? '#182534' : '#7f929e') : base.top,
    horizon: overcast ? (period === 'night' ? '#2a3841' : '#aab9bd') : mist ? (period === 'night' ? '#354751' : '#d2dcd8') : base.horizon,
    direct: base.direct * (overcast ? 0.35 : mist ? 0.6 : 1), ambient: base.ambient * (overcast ? 0.9 : 1),
    near: mist ? 10 : overcast ? 24 : radius + 25, far: mist ? radius + 48 : overcast ? radius + 85 : radius + 140,
  }
}

/** A roof still shelters visitors when lifted away for the interior camera. */
export function rainSurface(scene, x, z) {
  let y = scene.ground === 'water' ? 0.1 : 0
  for (const floor of scene.floors ?? []) y = Math.max(y, floorAt(floor, x, z) ?? 0)
  for (const room of scene.rooms ?? []) {
    const [x1, z1, x2, z2] = room.rect
    if (x > x1 && x < x2 && z > z1 && z < z2) y = Math.max(y, room.y[1])
  }
  return y
}

export const shelteredAt = (scene, x, z) => (scene.rooms ?? []).some(({ rect: [x1, z1, x2, z2] }) => x > x1 && x < x2 && z > z1 && z < z2)
export function weatherWind(time) {
  const gust = 0.7 + Math.sin(time * 0.31) * 0.2 + Math.sin(time * 0.79) * 0.1
  return { x: gust, z: Math.sin(time * 0.17) * 0.3 }
}

/** Stable world cells prevent wet patches sliding along with the visitor. */
export function wetPatches(scene, center, low = false) {
  const cell = 4, cx = Math.floor(center.x / cell), cz = Math.floor(center.z / cell), world = worldOf(scene), patches = []
  const surface = (x, z) => {
    let y = scene.ground === 'water' ? null : 0, slope = false
    for (const floor of scene.floors ?? []) {
      const height = floorAt(floor, x, z)
      if (height != null && (y == null || height >= y)) { y = height; slope = Array.isArray(floor.y) }
    }
    return { y, slope }
  }
  for (let iz = -2; iz <= 2; iz++) for (let ix = -2; ix <= 2; ix++) {
    let seed = (Math.imul(cx + ix, 73856093) ^ Math.imul(cz + iz, 19349663)) >>> 0
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    const x = (cx + ix + 0.2 + random() * 0.6) * cell, z = (cz + iz + 0.2 + random() * 0.6) * cell
    if (low && (ix + iz) % 2 !== 0 || Math.hypot(x, z) > scene.radius - 1 || shelteredAt(scene, x, z)) continue
    const { y, slope } = surface(x, z)
    if (y == null || slope || blocked(world, x, z, y)) continue
    const patch = { x, y: y + 0.025, z, rx: 0.3 + random() * 0.45, rz: 0.15 + random() * 0.25, yaw: random() * Math.PI }
    const radius = Math.max(patch.rx, patch.rz) * 1.25
    if ([[radius, 0], [-radius, 0], [0, radius], [0, -radius]].some(([dx, dz]) => {
      const edge = surface(x + dx, z + dz)
      return edge.y == null || edge.slope || Math.abs(edge.y - y) > 0.04 || shelteredAt(scene, x + dx, z + dz) || blocked(world, x + dx, z + dz, y)
    })) continue
    patches.push(patch)
  }
  return patches
}

export function spatialSound(listener, spot, yaw = 0) {
  if (!listener || !spot) return { distance: 0, pan: 0 }
  const dx = spot.at[0] - listener.x, dz = spot.at[1] - listener.z
  const distance = Math.hypot(dx, dz, (spot.y ?? 0) - (listener.y ?? 0))
  return { distance, pan: Math.max(-1, Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, distance))) }
}

/** Deterministic falling streaks: one buffer, no particles allocated each frame. */
export function writeRain(positions, seeds, time, center, scene) {
  const wind = weatherWind(time)
  for (let i = 0; i < seeds.length / 3; i++) {
    const j = i * 3, k = i * 6
    const fall = (seeds[j + 2] + time * 0.75) % 1
    const x = center.x + seeds[j] + (1 - fall) * wind.x, z = center.z + seeds[j + 1] + (1 - fall) * wind.z
    const bottom = rainSurface(scene, x, z), y = bottom + (1 - fall) * 14 + 0.12
    positions[k] = x; positions[k + 1] = y; positions[k + 2] = z
    positions[k + 3] = x + wind.x * 0.045; positions[k + 4] = y + 0.5; positions[k + 5] = z + wind.z * 0.045
  }
  return positions
}

export function soundProfile(id) {
  if (id === 'trang-an') return { water: 0.22, wind: 0.09, city: 0, birds: true }
  if (id === 'ruong-bac-thang-sa-pa') return { water: 0.035, wind: 0.22, city: 0, birds: true }
  if (['cau-rong', 'chua-cau'].includes(id)) return { water: 0.16, wind: 0.08, city: 0.07, birds: false }
  if (id === 'cho-ben-thanh') return { water: 0, wind: 0.035, city: 0.17, birds: false }
  return { water: 0.02, wind: 0.1, city: 0.025, birds: true }
}

export function soundMix(id, weather, night, sheltered) {
  const profile = soundProfile(id), outside = sheltered ? 0.28 : 1
  return { wind: profile.wind * outside, water: profile.water * (sheltered ? 0.45 : 1), city: profile.city * (night ? 0.55 : 1) * outside,
    rain: weather === 'rain' ? 0.27 * (sheltered ? 0.3 : 1) : 0,
    roof: weather === 'rain' && sheltered ? 0.12 : 0,
    birds: profile.birds && !night && weather !== 'rain' && !sheltered,
    insects: night && profile.birds && weather !== 'rain' && !sheltered,
  }
}

export function footSurface(scene, pos, indoors) {
  if (indoors && scene.ground !== 'water') return ['house', 'bridge', 'pavilion', 'shrine'].includes(indoors) ? 'wood' : 'stone'
  if (scene.ground === 'water') return 'wood'
  if (pos.y > 0.5) return 'stone'
  return scene.ground === 'grass' ? 'grass' : 'stone'
}
