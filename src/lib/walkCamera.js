import { floorAt, cameraReach, CAMERA_MARGIN } from './walk.js'

/** Preserve the visitor's zoom choice while showing more of indoor rooms.
 * Collision clearance is still applied separately by cameraBoom. */
export function walkCameraProfile(room, pitch, distance) {
  if (!room) return { pitch, distance, fov: 50 }
  const rect = room.rect
  const spacious = rect && Math.min(rect[2] - rect[0], rect[3] - rect[1]) > 12
  return { pitch: Math.max(pitch, spacious ? 0.68 : 0.8), distance: Math.min(distance, spacious ? 12 : 10), fov: spacious ? 64 : 68 }
}

export function walkCameraFov(profile, clearance, indoors) {
  return Math.min(76, profile.fov + (indoors ? Math.max(0, 3.5 - clearance) * 2 : 0))
}

function rayBox(origin, direction, wall, maxDistance) {
  let near = 0, far = maxDistance
  const [x1, z1, x2, z2] = wall.rect
  for (let i = 0; i < 3; i++) {
    const axis = i === 0 ? 'x' : i === 1 ? 'y' : 'z'
    const min = i === 0 ? x1 - 0.22 : i === 1 ? wall.y0 - 0.18 : z1 - 0.22
    const max = i === 0 ? x2 + 0.22 : i === 1 ? wall.y1 + 0.18 : z2 + 0.22
    if (Math.abs(direction[axis]) < 1e-8) { if (origin[axis] < min || origin[axis] > max) return null; continue }
    const a = (min - origin[axis]) / direction[axis], b = (max - origin[axis]) / direction[axis]
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b))
    if (far < near) return null
  }
  // A pivot inside a small prop should be allowed to see out of it.
  return near > 0.02 ? near : null
}

export function cameraClearance(world, origin, direction, distance) {
  let safe = distance
  for (const wall of world.walls) {
    const hit = rayBox(origin, direction, wall, safe)
    if (hit != null) safe = Math.min(safe, Math.max(0.01, hit - 0.12))
  }
  return safe
}

export function cameraBoom(world, pivot, yaw, pitch, distance) {
  const direction = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) }
  const boundary = cameraReach(pivot, direction.x, direction.z, distance, world.radius + CAMERA_MARGIN)
  return { direction, distance: cameraClearance(world, pivot, direction, boundary) }
}

/** Pick the nearest actual walkable deck/ramp, rather than an infinite plane at the player's height. */
export function pickWalkSurface(origin, direction, scene) {
  let nearest = Infinity, picked = null
  const surfaces = [...(scene.floors ?? []), ...(scene.ground === 'water' ? [] : [{ y: 0 }])]
  for (const floor of surfaces) {
    let slope = 0, axis = 'z', intercept = floor.y
    if (Array.isArray(floor.y)) {
      axis = floor.along ?? 'z'
      const start = axis === 'x' ? floor.rect[0] : floor.rect[1], end = axis === 'x' ? floor.rect[2] : floor.rect[3]
      slope = (floor.y[1] - floor.y[0]) / (end - start); intercept = floor.y[0] - slope * start
    }
    const divisor = direction.y - slope * direction[axis]
    if (Math.abs(divisor) < 1e-8) continue
    const t = (intercept + slope * origin[axis] - origin.y) / divisor
    if (t <= 0 || t >= nearest) continue
    const x = origin.x + direction.x * t, z = origin.z + direction.z * t
    if (Math.hypot(x, z) > scene.radius - 0.5) continue
    if ((floor.rect || floor.ellipse) && floorAt(floor, x, z) == null) continue
    nearest = t; picked = { x, z }
  }
  return picked
}
