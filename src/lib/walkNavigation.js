import { BODY_HEIGHT, BODY_RADIUS, nearestSpot, step, worldOf } from './walk.js'

const GRID = 0.5
const keyOf = (p) => `${Math.round(p.x * 10000)},${Math.round(p.z * 10000)},${Math.round(p.y * 5)}`
export const mapPoint = (scene, p) => ({ x: (p.x / (scene.radius * 2) + 0.5) * 100, y: (p.z / (scene.radius * 2) + 0.5) * 100 })

function crossesWall(a, b, wall) {
  let near = 0, far = 1
  for (let i = 0; i < 3; i++) {
    const axis = i === 0 ? 'x' : i === 1 ? 'z' : 'y'
    const min = i === 0 ? wall.rect[0] - BODY_RADIUS + 1e-6 : i === 1 ? wall.rect[1] - BODY_RADIUS + 1e-6 : wall.y0 - BODY_HEIGHT + 1e-6
    const max = i === 0 ? wall.rect[2] + BODY_RADIUS - 1e-6 : i === 1 ? wall.rect[3] + BODY_RADIUS - 1e-6 : wall.y1 - 1e-6
    const delta = b[axis] - a[axis]
    if (Math.abs(delta) < 1e-9) { if (a[axis] <= min || a[axis] >= max) return false; continue }
    const t1 = (min - a[axis]) / delta, t2 = (max - a[axis]) / delta
    near = Math.max(near, Math.min(t1, t2)); far = Math.min(far, Math.max(t1, t2))
    if (far <= near) return false
  }
  return far > 0 && near < 1
}

/** Validate the whole segment using the very same body, stairs and collision rules as walking. */
export function walkSegment(world, from, to) {
  const dx = to.x - from.x, dz = to.z - from.z, distance = Math.hypot(dx, dz)
  const steps = Math.max(1, Math.ceil(distance / 0.08)), dir = { x: dx, z: dz }
  let p = from
  for (let n = 1; n <= steps; n++) {
    const next = step(world, p, dir, distance / steps)
    if (Math.hypot(next.x - (from.x + dx * n / steps), next.z - (from.z + dz * n / steps)) > 0.012 || p.y - next.y > 0.5 || world.walls.some((w) => crossesWall(p, next, w))) return null
    p = next
  }
  return p
}

class Heap {
  items = []
  push(value) {
    let i = this.items.length; this.items.push(value)
    while (i > 0) { const parent = (i - 1) >> 1; if (this.items[parent].rank <= value.rank) break; this.items[i] = this.items[parent]; i = parent }
    this.items[i] = value
  }
  pop() {
    const first = this.items[0], last = this.items.pop()
    if (this.items.length) {
      let i = 0
      while (true) {
        let child = i * 2 + 1
        if (child >= this.items.length) break
        if (child + 1 < this.items.length && this.items[child + 1].rank < this.items[child].rank) child++
        if (this.items[child].rank >= last.rank) break
        this.items[i] = this.items[child]; i = child
      }
      this.items[i] = last
    }
    return first
  }
}

function routeAxes(world) {
  const x = [], z = []
  for (let value = -Math.ceil(world.radius); value <= world.radius; value += GRID) { x.push(value); z.push(value) }
  // Add the centre of narrow clearances between expanded obstacles. A regular
  // grid alone can miss a real doorway or the gap between two pieces of decor.
  for (const a of world.walls) for (const b of world.walls) {
    if (a === b || a.y0 >= b.y1 || b.y0 >= a.y1) continue
    const xGap = b.rect[0] - a.rect[2] - 0.7, zGap = b.rect[1] - a.rect[3] - 0.7
    if (xGap > 0.005 && xGap < GRID && a.rect[1] - 0.35 < b.rect[3] + 0.35 && b.rect[1] - 0.35 < a.rect[3] + 0.35) x.push((b.rect[0] + a.rect[2]) / 2)
    if (zGap > 0.005 && zGap < GRID && a.rect[0] - 0.35 < b.rect[2] + 0.35 && b.rect[0] - 0.35 < a.rect[2] + 0.35) z.push((b.rect[1] + a.rect[3]) / 2)
  }
  const unique = (values) => [...new Set(values.map((v) => Math.round(v * 10000) / 10000 + 0.0001))].sort((a, b) => a - b)
  return { x: unique(x), z: unique(z) }
}
function nearestIndex(values, value) {
  let low = 0, high = values.length - 1
  while (low < high) { const mid = (low + high) >> 1; if (values[mid] < value) low = mid + 1; else high = mid }
  return low > 0 && Math.abs(values[low - 1] - value) < Math.abs(values[low] - value) ? low - 1 : low
}

/** Bounded A* over reachable body positions, including distinct storeys at the same x/z.
 * Runs in a worker in the app; no WebGL meshes or navmesh downloads are needed. */
export function findWalkRoute(scene, start, spotId, limit = 45000, destination = null) {
  const goal = destination ?? scene.spots.find((s) => s.id === spotId)
  if (!goal || ![start?.x, start?.y, start?.z].every(Number.isFinite)) return null
  const world = worldOf(scene), axes = routeAxes(world), queue = new Heap(), costs = new Map()
  const heuristic = (p) => Math.max(0, Math.hypot(p.x - goal.at[0], p.z - goal.at[1]) - (destination ? 0 : 1.35)) + Math.abs(p.y - (goal.y ?? 0)) * 1.4
  queue.push({ p: start, cost: 0, rank: heuristic(start), parent: null, key: 'start' })
  costs.set('start', 0)
  let expanded = 0
  while (queue.items.length && expanded++ < limit) {
    const current = queue.pop(), { p } = current
    if (current.cost > costs.get(current.key) + 0.001) continue
    if (Math.hypot(p.x - goal.at[0], p.z - goal.at[1]) <= 1.35 && Math.abs(p.y - (goal.y ?? 0)) < 0.75) {
      const end = destination && walkSegment(world, p, { x: goal.at[0], z: goal.at[1] })
      if (destination ? end && Math.abs(end.y - goal.y) <= .08 : nearestSpot(p, scene)?.id === goal.id) {
        const path = end ? [end] : []
        for (let node = current; node; node = node.parent) path.push(node.p)
        return path.reverse()
      }
    }
    const ix = current.ix ?? nearestIndex(axes.x, p.x), iz = current.iz ?? nearestIndex(axes.z, p.z)
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz && current.key !== 'start') continue
      // Floor rectangles have open edges. Keep graph nodes off exact seams so
      // adjoining bridge decks do not become a fictitious gap in the graph.
      if (ix + dx < 0 || ix + dx >= axes.x.length || iz + dz < 0 || iz + dz >= axes.z.length) continue
      const to = { x: axes.x[ix + dx], z: axes.z[iz + dz] }
      if (Math.hypot(to.x, to.z) > scene.radius - 0.35 || Math.hypot(to.x - p.x, to.z - p.z) < 0.001) continue
      const next = walkSegment(world, p, to)
      if (!next) continue
      const key = keyOf(next), cost = current.cost + Math.hypot(next.x - p.x, next.z - p.z, next.y - p.y)
      if (cost >= (costs.get(key) ?? Infinity) - 0.001) continue
      costs.set(key, cost)
      queue.push({ p: next, ix: ix + dx, iz: iz + dz, cost, rank: cost + heuristic(next) * 1.08, parent: current, key })
    }
  }
  return null
}

export function routeProgress(path, position) {
  if (!path?.length) return { index: 0, remaining: 0, offRoute: true }
  let index = 0, closest = Infinity
  path.forEach((p, i) => { const d = Math.hypot(p.x - position.x, p.z - position.z, (p.y - position.y) * 2); if (d < closest) { closest = d; index = i } })
  let remaining = Math.hypot(path[index].x - position.x, path[index].z - position.z, path[index].y - position.y)
  for (let i = index + 1; i < path.length; i++) remaining += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z, path[i].y - path[i - 1].y)
  return { index, remaining, offRoute: closest > 2.2 }
}

export function guideAngle(position, next, cameraYaw = 0) {
  const dx = next.x - position.x, dz = next.z - position.z
  return Math.atan2(dx * Math.cos(cameraYaw) - dz * Math.sin(cameraYaw), -dx * Math.sin(cameraYaw) - dz * Math.cos(cameraYaw)) * 180 / Math.PI
}
