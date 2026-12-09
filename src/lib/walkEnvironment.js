import { floorAt } from './walk.js'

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
  let y = 0
  for (const floor of scene.floors ?? []) y = Math.max(y, floorAt(floor, x, z) ?? 0)
  for (const room of scene.rooms ?? []) {
    const [x1, z1, x2, z2] = room.rect
    if (x > x1 && x < x2 && z > z1 && z < z2) y = Math.max(y, room.y[1])
  }
  return y
}

/** Deterministic falling streaks: one buffer, no particles allocated each frame. */
export function writeRain(positions, seeds, time, center, scene) {
  for (let i = 0; i < seeds.length / 3; i++) {
    const j = i * 3, k = i * 6
    const fall = (seeds[j + 2] + time * 0.75) % 1
    const x = center.x + seeds[j] + (1 - fall) * 0.7, z = center.z + seeds[j + 1]
    const bottom = rainSurface(scene, x, z), y = bottom + (1 - fall) * 14 + 0.12
    positions[k] = x; positions[k + 1] = y; positions[k + 2] = z
    positions[k + 3] = x + 0.045; positions[k + 4] = y + 0.5; positions[k + 5] = z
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
