import { WALK_SPEED, step, surfaceSpeed } from './walk.js'
import { walkSegment } from './walkNavigation.js'

const TOURS = {
  'chua-mot-cot': ['photo', 'lantern', 'incense'], 'ngo-mon-hue': ['incense', 'drum', 'photo'],
  'cau-rong': ['photo', 'fire', 'photo-deck'], 'chua-cau': ['lantern', 'incense', 'photo'],
  'thap-ba-ponagar': ['drum', 'photo', 'incense'], 'cho-ben-thanh': ['photo', 'food'],
  'trang-an': ['lantern', 'incense', 'photo'], 'ruong-bac-thang-sa-pa': ['photo', 'flute'],
}

export function tourStops(placeId, scene, visited = new Set(), unvisitedOnly = false) {
  const ids = [...(TOURS[placeId] ?? []), ...scene.spots.map((s) => s.id)]
  return [...new Set(ids)].filter((id) => scene.spots.some((s) => s.id === id) && (!unvisitedOnly || !visited.has(id)))
}

export function createTravel(stops, mode = 'single') {
  return { mode, stops: [...stops], stopIndex: 0, status: 'planning', reason: null, reached: [], skipped: [], cursor: 1, waypoint: null, retries: 0 }
}

export function pauseTravel(input, reason = 'user') {
  const travel = input.travel
  if (travel && ['walking', 'planning'].includes(travel.status)) { travel.status = 'paused'; travel.reason = reason }
}

export function arriveTravel(travel) {
  const id = travel.stops[travel.stopIndex]
  if (id && !travel.reached.includes(id)) travel.reached = [...travel.reached, id]
  travel.status = travel.mode === 'tour' ? 'waiting' : 'arrived'
  travel.reason = null; travel.waypoint = null
}

export function advanceTour(travel, skip = false) {
  if (!travel || travel.mode !== 'tour' || travel.status === 'complete') return null
  const id = travel.stops[travel.stopIndex]
  if (skip && !travel.reached.includes(id) && !travel.skipped.includes(id)) travel.skipped = [...travel.skipped, id]
  travel.stopIndex++; travel.retries = 0; travel.waypoint = null
  if (travel.stopIndex >= travel.stops.length) { travel.status = 'complete'; return null }
  travel.status = 'planning'; travel.reason = null
  return travel.stops[travel.stopIndex]
}

/** Travel follows collision-checked chords. Velocity turns with the route, so
 * easing cannot cut across a wall or drift out of a very narrow passage. */
export function driveRoute(state, input, world, dt) {
  const travel = input.travel, guide = input.guide
  if (!travel || travel.status !== 'walking' || !guide?.path?.length) return false
  const path = guide.path
  if (travel.request !== guide.request) return false
  if (travel.cursor >= path.length) { arriveTravel(travel); state.vx = state.vz = state.driveSpeed = 0; return true }
  if (travel.waypoint == null) {
    let best = travel.cursor
    for (let i = Math.min(path.length - 1, travel.cursor + 5); i > travel.cursor; i--) {
      const reached = walkSegment(world, state.pos, path[i])
      if (reached && Math.abs(reached.y - path[i].y) < 0.02) { best = i; break }
    }
    travel.waypoint = best
  }
  const target = path[travel.waypoint], dx = target.x - state.pos.x, dz = target.z - state.pos.z, distance = Math.hypot(dx, dz)
  if (distance < 0.0001) {
    travel.cursor = travel.waypoint + 1; travel.waypoint = null
    if (travel.cursor >= path.length) { arriveTravel(travel); state.vx = state.vz = state.driveSpeed = 0 }
    return true
  }
  const after = path[Math.min(path.length - 1, travel.waypoint + 1)]
  const ax = after.x - target.x, az = after.z - target.z, length = Math.hypot(ax, az)
  const turn = length ? (dx * ax + dz * az) / (distance * length) : 0
  const cornerSpeed = length ? Math.max(1.2, WALK_SPEED * Math.max(0.3, turn)) : 0.5
  const desired = surfaceSpeed(world, state.pos, { x: dx, z: dz }, Math.min(WALK_SPEED, Math.sqrt(cornerSpeed * cornerSpeed + 18 * distance)))
  state.driveSpeed = (state.driveSpeed ?? 0) + (desired - (state.driveSpeed ?? 0)) * (1 - Math.exp(-16 * dt))
  const amount = Math.min(distance, state.driveSpeed * dt), previous = state.pos
  const next = step(world, previous, { x: dx, z: dz }, amount)
  const error = Math.hypot(next.x - (previous.x + dx / distance * amount), next.z - (previous.z + dz / distance * amount))
  if (error > 0.003 || previous.y - next.y > 0.5) {
    travel.status = 'blocked'; travel.reason = 'obstacle'; travel.waypoint = null
    state.vx = state.vz = state.driveSpeed = 0
    return true
  }
  state.pos = next; state.vx = (next.x - previous.x) / dt; state.vz = (next.z - previous.z) / dt
  return true
}
