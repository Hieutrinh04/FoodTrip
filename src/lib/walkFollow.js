/** Exact critically damped response for a constant target during this frame.
 * State is reused; no vectors, history buffers or scene references are kept. */
function spring(state, key, velocityKey, target, seconds, dt) {
  const omega = 2 / seconds, offset = state[key] - target
  const c = (state[velocityKey] ?? 0) + omega * offset, decay = Math.exp(-omega * dt)
  state[key] = target + (offset + c * dt) * decay
  state[velocityKey] = ((state[velocityKey] ?? 0) - omega * c * dt) * decay
}

export function followWalkPivot(state, x, y, z, dt, motion = true, reset = false) {
  dt = Math.max(0, Math.min(dt, 0.1))
  if (!state.ready || !motion || reset) {
    state.x = x; state.y = y; state.z = z
    state.vx = state.vy = state.vz = 0; state.ready = true
    return state
  }
  spring(state, 'x', 'vx', x, 0.065, dt)
  spring(state, 'z', 'vz', z, 0.065, dt)
  spring(state, 'y', 'vy', y, 0.17, dt)
  const safeY = Math.max(y - 0.45, Math.min(y + 0.45, state.y))
  if (safeY !== state.y) { state.y = safeY; state.vy = 0 }
  return state
}

export function followWalkDistance(state, target, dt, motion = true) {
  if (!motion || target <= state.distance) {
    state.distance = target; state.boomVelocity = 0
  } else {
    spring(state, 'distance', 'boomVelocity', target, 0.2, Math.max(0, Math.min(dt, 0.1)))
    state.distance = Math.min(target, state.distance)
  }
  return state.distance
}

/** Feet track connected ramps directly. Only an actual ledge starts a fall. */
export function updateWalkHeight(state, floorY, dt, motion = true) {
  dt = Math.max(0, Math.min(dt, 0.1))
  if (!motion || floorY >= state.y || (!state.falling && state.y - floorY <= 0.55)) {
    state.y = floorY; state.velocity = 0; state.falling = false
    return state.y
  }
  state.falling = true
  state.y += (state.velocity ?? 0) * dt - 10 * dt * dt
  state.velocity = (state.velocity ?? 0) - 20 * dt
  if (state.y <= floorY) { state.y = floorY; state.velocity = 0; state.falling = false }
  return state.y
}
