// Fit a sphere around the grounds on the narrower screen axis, including portrait.
export function aerialFrame(radius, aspect, controls, dt, motion, dragging = false) {
  const half = Math.min(42 * Math.PI / 180, Math.atan(Math.tan(Math.PI / 6) / Math.min(1, aspect)))
  const limit = Math.atan(Math.tan(half) * Math.min(1, aspect))
  // Advance in the existing render loop; no separate timer or React updates.
  if (motion && controls.cruising && !dragging) {
    controls.yaw += Math.min(.08, dt) * Math.PI / 32
  }
  const k = motion ? 1 - Math.exp(-(dragging ? 22 : 12) * dt) : 1
  const ease = motion && controls.framing && !dragging ? 1 - Math.exp(-4.2 * dt) : k
  for (const key of ['yaw', 'pitch', 'distance', 'focusX', 'focusZ']) {
    const target = controls[key] ?? 0
    const current = controls.view[key] ?? target
    controls.view[key] = current + (target - current) * ease
  }
  const {yaw, pitch, distance, focusX, focusZ} = controls.view
  const range = Math.min(210, radius * 1.14 / Math.sin(limit) * distance / 8.5)
  const horizontal = range * Math.cos(pitch)
  const focusY = radius * 0.1
  return {x: focusX + horizontal * Math.sin(yaw), z: focusZ + horizontal * Math.cos(yaw), focusX, focusZ,
    y: focusY + range * Math.sin(pitch), focusY, yaw, distance: range, fov: half * 360 / Math.PI}
}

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

export function rayBox(origin, direction, wall, maxDistance, margin = .22) {
  let near = 0, far = maxDistance
  const [x1, z1, x2, z2] = wall.rect
  for (let i = 0; i < 3; i++) {
    const axis = i === 0 ? 'x' : i === 1 ? 'y' : 'z'
    const min = i === 0 ? x1 - margin : i === 1 ? wall.y0 - Math.min(.18, margin) : z1 - margin
    const max = i === 0 ? x2 + margin : i === 1 ? wall.y1 + Math.min(.18, margin) : z2 + margin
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

// Visible prop bounds plus the entire glowing floor marker (including its gap).
// Only tested on a tap. No traversal of the thousands of scenery triangles.
const propHeights = { drum: 1.5, photo: 1.75, food: 1.2, incense: 1.25, flute: .75, lantern: .2, fire: .2 }
export function pickActivity(origin, direction, scene) {
  let distance = Infinity, selected = null
  for (const spot of scene.spots) {
    const [x,z] = spot.at, y = spot.y ?? 0
    const hit = rayBox(origin, direction, {
      rect: [x-.6,z-.6,x+.6,z+.6], y0: y, y1: y + propHeights[spot.kind],
    }, distance, 0)
    const plane = direction.y < -1e-6 ? (y+.04-origin.y)/direction.y : -1
    const ring = plane > 0 && Math.hypot(origin.x+plane*direction.x-x, origin.z+plane*direction.z-z) <= 1.2
    const t = Math.min(hit ?? Infinity, ring ? plane : Infinity)
    if (t < distance) { selected = spot; distance = t }
  }
  if (!selected) return null
  for (const [x1,z1,x2,z2,y0=-Infinity,y1=Infinity] of scene.walls) {
    if (rayBox(origin,direction,{rect:[x1,z1,x2,z2],y0,y1},distance,0) != null) return null
  }
  return selected
}
