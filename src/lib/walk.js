// Walking around a landmark at life size, and what may be said there. Pure, so
// the rules can be tested without a browser.
//
// A scene (data/landmarks.js SCENES) is in world units, about 1.25 m each (a
// visitor stands 1.3 tall):
//   radius   how far from the middle one may wander
//   ground   'stone' | 'grass' | 'water' (water: only floors can be stood on)
//   spawn    [x, z] where visitors arrive
//   floors   surfaces above the ground: { rect: [x1, z1, x2, z2] | ellipse: [cx, cz, rx, rz], y,
//            hollow?, except?: rect }. `y` is a height, or [y1, y2] for a ramp (stairs) rising
//            from the low edge to the high edge `along` 'x' or 'z'. Floors are solid underneath
//            unless `hollow` (a bridge deck, an upper storey with a passage below).
//   walls    [x1, z1, x2, z2, y0?, y1?]: solid between heights y0 and y1 (default: all heights)
//   rooms    { rect, y: [y0, y1], roof }: inside one, that roof is lifted off so the camera sees in
//   spots    { id, kind, at: [x, z], y?, dir? }: where an action can be done
//   decor    [kind, x, z, rotation?, y?]: solid furniture (DECOR_SIZE)

export const BODY_RADIUS = 0.35 // a visitor's width, for bumping into things
export const BODY_HEIGHT = 1.4
export const STEP_UP = 0.45 // the highest edge one steps onto without stairs
export const WALK_SPEED = 4
export const RUN_SPEED = 8
export const SPOT_REACH = 1.8 // how close to a spot its action becomes available

// What stands on a spot (an incense bowl, a drum…) is solid; the glowing ring around it is where one acts.
export const PROP_HALF = 0.45

// Courtyard furniture (`scene.decor`), half its width and depth.
export const DECOR_SIZE = {
  cabinet: [0.6, 0.2], basket: [0.3, 0.3], lowtable: [0.45, 0.275],
  pot: [0.45, 0.45], bench: [0.9, 0.35], stele: [0.55, 0.38], lion: [0.42, 0.58], cannon: [0.45, 1.2], stall: [0.8, 0.85],
  cart: [0.75, 0.45], jar: [0.75, 0.6], rock: [0.95, 0.75], haystack: [0.6, 0.6], buffalo: [0.55, 1.1], lanternstand: [0.65, 0.55],
  bigtree: [0.6, 0.6], flametree: [0.5, 0.5], pond: [1.8, 1.5], lamp: [0.15, 0.15], palm: [0.25, 0.25], table: [0.75, 0.75],
  monkey: [0.4, 0.4], dog: [0.4, 0.4], carp: [1.3, 1.3], pillar: [0.4, 0.4],
}

const inRect = ([x1, z1, x2, z2], x, z, pad = 0) => x > x1 - pad && x < x2 + pad && z > z1 - pad && z < z2 + pad

/** A floor's height at (x, z), or null when (x, z) is not on it; `pad` widens it by a body's radius. */
export function floorAt(f, x, z, pad = 0) {
  if (f.ellipse) {
    const [cx, cz, rx, rz] = f.ellipse
    if (((x - cx) / (rx + pad)) ** 2 + ((z - cz) / (rz + pad)) ** 2 > 1) return null
  } else if (!inRect(f.rect, x, z, pad)) return null
  if (f.except && inRect(f.except, x, z, -pad)) return null
  if (typeof f.y === 'number') return f.y
  const [x1, z1, x2, z2] = f.rect
  const t = f.along === 'x' ? (x - x1) / (x2 - x1) : (z - z1) / (z2 - z1)
  return f.y[0] + (f.y[1] - f.y[0]) * Math.min(1, Math.max(0, t))
}

/** The blockers of one piece of furniture; turned a quarter, its width and depth swap. */
export function decorBlocker([kind, x, z, rot = 0]) {
  const size = DECOR_SIZE[kind]
  if (!size) return null
  const [hx, hz] = Math.abs(Math.sin(rot)) > 0.7 ? [size[1], size[0]] : size
  return [x - hx, z - hz, x + hx, z + hz]
}

/** Everything that stops a visitor, in one list: walls, the spots' props, the furniture. */
export function worldOf(scene) {
  const walls = (scene?.walls ?? []).map(([x1, z1, x2, z2, y0 = -Infinity, y1 = Infinity]) => ({ rect: [x1, z1, x2, z2], y0, y1 }))
  for (const s of scene?.spots ?? []) {
    const [x, z] = s.at, y = s.y ?? 0
    walls.push({ rect: [x - PROP_HALF, z - PROP_HALF, x + PROP_HALF, z + PROP_HALF], y0: y - 0.1, y1: y + 1.6 })
  }
  for (const d of scene?.decor ?? []) {
    const r = decorBlocker(d)
    if (r) walls.push({ rect: r, y0: (d[4] ?? 0) - 0.1, y1: (d[4] ?? 0) + 2.5 })
  }
  return { radius: scene?.radius ?? 20, water: scene?.ground === 'water', floors: scene?.floors ?? [], walls }
}

/**
 * Where one stands at (x, z), coming from height `fromY`: the highest surface
 * not more than a step above, so stairs climb, ledges drop, and a passage
 * under an upper floor stays a passage. Null when there is nothing to stand on.
 */
export function heightAt(world, x, z, fromY) {
  let best = world.water ? null : 0
  for (const f of world.floors) {
    const y = floorAt(f, x, z)
    if (y != null && y <= fromY + STEP_UP && (best == null || y > best)) best = y
  }
  return best
}

/** Whether a body with its feet at (x, y, z) would overlap a wall, a solid floor above it, or leave the grounds. */
export function blocked(world, x, z, y = 0) {
  if (Math.hypot(x, z) > world.radius - BODY_RADIUS) return true
  for (const w of world.walls) if (inRect(w.rect, x, z, BODY_RADIUS) && y < w.y1 && y + BODY_HEIGHT > w.y0) return true
  for (const f of world.floors) {
    if (f.hollow) continue
    const fy = floorAt(f, x, z, BODY_RADIUS)
    if (fy != null && fy > y + STEP_UP) return true
  }
  return false
}

/**
 * One movement step from { x, y, z }. Each axis is tried on its own, so
 * walking into a wall at an angle slides along it instead of stopping dead.
 */
export function step(world, pos, dir, distance) {
  const len = Math.hypot(dir.x, dir.z)
  if (!len || !distance) return pos
  const dx = (dir.x / len) * distance, dz = (dir.z / len) * distance
  let { x, y, z } = pos
  const tx = heightAt(world, x + dx, z, y)
  if (tx != null && !blocked(world, x + dx, z, tx)) { x += dx; y = tx }
  const tz = heightAt(world, x, z + dz, y)
  if (tz != null && !blocked(world, x, z + dz, tz)) { z += dz; y = tz }
  return { x, y, z }
}

/** Where a visitor first stands. */
export function spawnOf(scene) {
  const world = worldOf(scene)
  const [x, z] = scene.spawn
  return { x, z, y: heightAt(world, x, z, 0) ?? 0 }
}

/** The direction to walk towards a clicked target, or null once (nearly) there. */
export function towards(pos, target, arrive = 0.15) {
  if (!target) return null
  const dx = target.x - pos.x, dz = target.z - pos.z
  return Math.hypot(dx, dz) <= arrive ? null : { x: dx, z: dz }
}

/** Keys held → a direction relative to the camera's heading (yaw, radians). */
export function keyDirection(keys, yaw) {
  const f = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0)
  const s = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
  if (!f && !s) return null
  // Forward is away from the camera: −z rotated by yaw.
  return { x: -Math.sin(yaw) * f + Math.cos(yaw) * s, z: -Math.cos(yaw) * f - Math.sin(yaw) * s }
}

/** A spot's place in the world. */
export const spotPosition = (spot) => ({ x: spot.at[0], y: spot.y ?? 0, z: spot.at[1] })

/** The nearest activity spot within reach (and on the same storey), or null. */
export function nearestSpot(pos, scene, reach = SPOT_REACH) {
  let best = null, bestD = reach
  for (const spot of scene?.spots ?? []) {
    const p = spotPosition(spot)
    if (Math.abs((pos.y ?? 0) - p.y) > 1.2) continue
    const d = Math.hypot(p.x - pos.x, p.z - pos.z)
    if (d <= bestD) { best = spot; bestD = d }
  }
  return best
}

/** The room the visitor is in (its roof comes off), or null outdoors. */
export function roomAt(pos, scene) {
  return (scene?.rooms ?? []).find((r) => inRect(r.rect, pos.x, pos.z) && (pos.y ?? 0) >= r.y[0] && (pos.y ?? 0) < r.y[1]) ?? null
}

/** How far beyond the walkable ground the camera may go. */
export const CAMERA_MARGIN = 2.5

/**
 * How far behind the visitor the camera may sit: `distance`, shortened so it
 * stays inside `reach` of the middle (`dx`, `dz`: the horizontal direction towards it).
 */
export function cameraReach(pos, dx, dz, distance, reach) {
  const a = dx * dx + dz * dz
  if (!a) return distance
  const b = 2 * (pos.x * dx + pos.z * dz), c = pos.x * pos.x + pos.z * pos.z - reach * reach
  const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a)
  return Math.max(1.5, Math.min(distance, t))
}

export const CHAT_MAX = 120

/**
 * A chat line as others will see it, or null when it may not be sent: empty,
 * or carrying a link, an email address or a phone number (strangers share this
 * space, and it is not a place to hand those out).
 */
export function cleanChat(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX)
  if (!t) return null
  if (/(https?:\/\/|www\.|\b[\w.-]+\.(com|vn|net|org|io|me|xyz)\b)/i.test(t)) return null
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(t)) return null
  if (/(\+?84|0)[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}/.test(t)) return null
  return t
}
