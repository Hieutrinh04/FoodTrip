import { keyDirection, RUN_SPEED, WALK_SPEED, step, surfaceSpeed, towards } from './walk.js'
import { driveRoute, pauseTravel } from './walkTour.js'

export const WALK_QUALITY = ['auto', 'smooth', 'sharp']

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
export function resetWalkInput(input, reason = 'focus') {
  if (reason !== 'selection') input.directAction = null
  pauseTravel(input, reason)
  input.keys = {}; input.stick = null; input.target = null; input.resetMotion = true
}
export function stickVector(x, y, radius = 38) {
  const length = Math.hypot(x, y), strength = clamp((length / radius - 0.14) / 0.86, 0, 1)
  return length && strength ? { x: x / length * strength, y: y / length * strength } : { x: 0, y: 0 }
}

/** Fixed collision steps keep the same travel speed at 15–144 Hz. Long stalls never catch up in a leap. */
export function simulateWalk(state, input, world, rawDt) {
  if (input.resetMotion) { state.vx = state.vz = state.accumulator = state.driveSpeed = 0; input.resetMotion = false; return state.pos }
  state.accumulator = Math.min(0.1, (state.accumulator ?? 0) + Math.max(0, Math.min(rawDt, 0.1)))
  const yaw = input.cameraYaw ?? input.yaw
  const keys = keyDirection(input.keys, yaw), stick = input.stick
  const analog = stick && Math.hypot(stick.x, stick.y) > 0 ? { x: Math.cos(yaw) * stick.x + Math.sin(yaw) * stick.y, z: -Math.sin(yaw) * stick.x + Math.cos(yaw) * stick.y } : null
  if (keys || analog || input.target) {
    input.directAction = null
    pauseTravel(input, 'manual')
  }
  if (keys || analog) input.target = null
  const travelStatus = input.travel?.status ?? 'manual'
  if (state.travelStatus !== travelStatus) {
    if (travelStatus !== 'walking') state.vx = state.vz = state.driveSpeed = 0
    state.travelStatus = travelStatus
  }
  const h = 1 / 120
  while (state.accumulator + 1e-9 >= h) {
    state.accumulator -= h
    if (driveRoute(state, input, world, h)) continue
    const dir = keys ?? analog ?? towards(state.pos, input.target)
    if (!dir && input.target) input.target = null
    const magnitude = dir ? Math.hypot(dir.x, dir.z) : 0
    const requested = (input.keys.run || input.runToggle ? RUN_SPEED : WALK_SPEED) * (analog && !keys ? Math.min(1, magnitude) : 1)
    const speed = dir ? surfaceSpeed(world, state.pos, dir, requested) : requested
    const velocity = Math.hypot(state.vx ?? 0, state.vz ?? 0)
    const alignment = magnitude && velocity > .1 ? clamp(((state.vx??0)*dir.x+(state.vz??0)*dir.z)/(velocity*magnitude),0,1) : 1
    // Brake the old direction promptly when steering through a doorway.
    // Straight movement keeps its familiar acceleration and top speed.
    const response = 1 - Math.exp(-h * (dir ? 16+12*(1-alignment) : 28))
    state.vx += ((magnitude ? dir.x / magnitude * speed : 0) - (state.vx ?? 0)) * response
    state.vz += ((magnitude ? dir.z / magnitude * speed : 0) - (state.vz ?? 0)) * response
    let distance = Math.hypot(state.vx, state.vz) * h
    if (distance < 0.0003 && !dir) { state.vx = state.vz = 0; continue }
    if (input.target) distance = Math.min(distance, Math.hypot(input.target.x - state.pos.x, input.target.z - state.pos.z))
    const previous = state.pos, next = step(world, previous, { x: state.vx, z: state.vz }, distance)
    if (next.x === previous.x) state.vx = 0
    if (next.z === previous.z) state.vz = 0
    if (next.x === previous.x && next.z === previous.z) input.target = null
    state.pos = next
  }
  return state.pos
}

/** One pointer rotates; two pointers orbit/pinch. A drag never becomes a tap when it returns to its start. */
export function viewGestures(input, tap) {
  const pointers = new Map()
  let multi = false, span = 0, center = null
  const pair = () => {
    const [a, b] = [...pointers.values()]
    return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) } : null
  }
  return {
    down(e) {
      if (e.button !== 0 && e.button !== 2) return false
      // Drag from the visible orbit, without inheriting a queued tour turn.
      if(!input.aerial&&!pointers.size&&Number.isFinite(input.cameraYaw))input.yaw=input.cameraYaw
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, travel: 0, button: e.button })
      input.lookActive = true
      if (pointers.size > 1) { multi = true; center = pair(); span = center.span }
      return true
    },
    move(e) {
      const p = pointers.get(e.pointerId)
      if (!p) return
      const view = input.aerial ?? input
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      input.lookUntil = performance.now() + 2200
      p.x = e.clientX; p.y = e.clientY; p.travel += Math.hypot(dx, dy)
      if (pointers.size > 1) {
        const next = pair()
        view.yaw -= (next.x - center.x) * 0.004
        view.pitch = clamp(view.pitch + (next.y - center.y) * 0.003, input.aerial ? 0.6 : 0.16, input.aerial ? 1.54 : 1.15)
        view.distance = clamp(view.distance * span / next.span, 3.5, 14)
        center = next; span = next.span
      } else if (multi || p.travel > 5) {
        view.yaw -= dx * 0.005
        view.pitch = clamp(view.pitch + dy * 0.0035, input.aerial ? 0.6 : 0.16, input.aerial ? 1.54 : 1.15)
      }
    },
    up(e) {
      const p = pointers.get(e.pointerId)
      if (p && !multi && p.button === 0 && p.travel < 6 && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 6) tap(e)
      pointers.delete(e.pointerId)
      if (!pointers.size) { multi = false; center = null; input.lookActive = false }
    },
    cancel(id) { if (typeof id === 'number') pointers.delete(id); else pointers.clear(); if (!pointers.size) { multi = false; center = null; input.lookActive = false } },
    wheel(e) { const view = input.aerial ?? input; const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 600 : 1; view.distance = clamp(view.distance * Math.exp(clamp(e.deltaY * scale, -150, 150) * 0.0015), 3.5, 14) },
  }
}

/** Hysteresis prevents alternating quality/rebuilding scenery after a single slow frame. */
export function sampleQuality(state, dt) {
  if (dt <= 0) return null
  if (dt > 1) {
    state.time = state.frames = 0; state.stalls = (state.stalls ?? 0) + 1
    if (state.stalls >= 3) { state.stalls = 0; return 'smooth' }
    return null
  }
  state.stalls = 0
  state.time = (state.time ?? 0) + dt; state.frames = (state.frames ?? 0) + 1
  if (state.time < 2) return null
  const fps = state.frames / state.time
  state.bad = fps < 32 ? (state.bad ?? 0) + 1 : 0
  state.good = fps > 55 ? (state.good ?? 0) + 1 : 0
  state.time = state.frames = 0
  if (state.bad >= 2) { state.bad = 0; return 'smooth' }
  if (state.good >= 8) { state.good = 0; return 'sharp' }
  return null
}

/** A lighter framebuffer inside the smooth profile, without rebuilding models. */
export function sampleRenderScale(state, dt, current = 1, aerial = false) {
  if (!Number.isFinite(dt) || dt <= 0) return null
  if (dt >= 1) {
    state.time = state.frames = state.late = state.bad = state.good = 0
    state.stalls = (state.stalls ?? 0) + 1
    if (state.stalls === 1) state.stallTime = 0
    if (state.stalls >= 3) { state.stalls = 0; return current > 0.55 ? Math.max(0.55, Math.round((current - 0.15) * 100) / 100) : null }
    return null
  }
  // A slow frame between >1s stalls is not recovery. Healthy frames or four
  // seconds without another stall clear the burst; isolated hiccups stay ignored.
  if (dt < 1 / 28) state.stalls = state.stallTime = 0
  else if (state.stalls) {
    state.stallTime = (state.stallTime ?? 0) + dt
    if (state.stallTime > 4) state.stalls = state.stallTime = 0
  }
  state.time = (state.time ?? 0) + dt; state.frames = (state.frames ?? 0) + 1
  // Count repeated missed frames even when fast frames hide them in the mean.
  // Allow timer jitter around 30 Hz. A single long task should not resize the GPU buffer.
  if (dt > 0.035) {
    state.late = (state.late ?? 0) + 1
    state.lastLate = dt
  }
  if (state.time < 1) return null
  const fps = state.frames / state.time
  const late = state.late ?? 0, frames = state.frames
  const sustainedFps = late === 1 ? (frames - 1) / (state.time - state.lastLate) : fps
  state.time = state.frames = state.late = 0
  const uneven = late >= 4 && late >= frames * 0.2
  const overloaded = sustainedFps < (aerial ? 33 : 31) || uneven
  state.bad = overloaded ? (state.bad ?? 0) + 1 : 0
  state.good = !overloaded && late <= 1 && fps > (current < 0.7 ? 38 : 55) ? (state.good ?? 0) + 1 : 0
  // An emergency framebuffer budget for persistently sub-18 FPS GPUs. Keep
  // geometry/textures and the DOM HUD intact; normal slow devices stop at .7.
  const floor = sustainedFps < 18 ? 0.55 : 0.7
  // One full second well below target with repeated misses warrants a
  // quicker first step. Further reductions still need two slow windows.
  const severe = current > .85 && sustainedFps < 25 && late >= 6
  if (severe || state.bad >= 2) { state.bad = 0; return current > floor ? Math.max(floor, Math.round((current - 0.15) * 100) / 100) : null }
  if (state.good >= 12) { state.good = 0; return current < 1 ? Math.min(1, Math.round((current + 0.15) * 100) / 100) : null }
  return null
}
