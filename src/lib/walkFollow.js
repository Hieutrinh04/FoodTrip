/** Exact critically damped response for a constant target during this frame.
 * State is reused; no vectors, history buffers or scene references are kept. */
function spring(state, key, velocityKey, target, seconds, dt) {
  const omega = 2 / seconds, offset = state[key] - target
  const c = (state[velocityKey] ?? 0) + omega * offset, decay = Math.exp(-omega * dt)
  state[key] = target + (offset + c * dt) * decay
  state[velocityKey] = ((state[velocityKey] ?? 0) - omega * c * dt) * decay
}

export function followWalkPivot(state, x, y, z, dt, motion = true, reset = false, speed = 0) {
  dt = Math.max(0, Math.min(dt, 0.1))
  if (!state.ready || !motion || reset) {
    state.x = x; state.y = y; state.z = z
    state.vx = state.vy = state.vz = 0; state.ready = true
    state.speed = Math.max(0,Math.min(8,speed))
    return state
  }
  state.speed ??= 0
  state.speed += (Math.max(0,Math.min(8,speed))-state.speed)*(1-Math.exp(-dt*6))
  const seconds=.065+.02*Math.max(0,Math.min(1,(state.speed-4)/4))
  spring(state, 'x', 'vx', x, seconds, dt)
  spring(state, 'z', 'vz', z, seconds, dt)
  const dx=state.x-x,dz=state.z-z,lag=Math.hypot(dx,dz)
  if(lag>.8){state.x=x+dx*.8/lag;state.z=z+dz*.8/lag;state.vx=state.vz=0}
  spring(state, 'y', 'vy', y, 0.17, dt)
  const safeY = Math.max(y - 0.45, Math.min(y + 0.45, state.y))
  if (safeY !== state.y) { state.y = safeY; state.vy = 0 }
  return state
}

function limitedSpring(state,key,velocity,target,seconds,rate,dt) {
  const before=state[key]
  spring(state,key,velocity,target,seconds,dt)
  const delta=Math.max(-rate*dt,Math.min(rate*dt,state[key]-before))
  state[key]=before+delta
  state[velocity]=Math.max(-rate,Math.min(rate,state[velocity]))
  if(target===before||(target>before&&state[key]>target)||(target<before&&state[key]<target)){
    state[key]=target;state[velocity]=0
  }
}

/** Orbit at a bounded speed, always around the world up axis. Automatic
 * tour turns are slower and ignore tiny heading corrections. */
export function followWalkOrbit(state,yaw,pitch,dt,motion=true,automatic=false) {
  dt=Math.max(0,Math.min(dt,.1))
  if(!state.ready||!motion){
    state.yaw=yaw;state.pitch=pitch;state.yawVelocity=state.pitchVelocity=0
    state.yawRate=state.pitchRate=0;state.ready=true;state.automatic=automatic
    return state
  }
  if(state.automatic!==automatic)state.yawVelocity=0
  state.automatic=automatic
  let angle=Math.atan2(Math.sin(yaw-state.yaw),Math.cos(yaw-state.yaw))
  if(automatic&&Math.abs(angle)<.07)angle=0
  const before=state.yaw,oldPitch=state.pitch
  limitedSpring(state,'yaw','yawVelocity',before+angle,automatic?.34:.13,automatic?.8:3,dt)
  limitedSpring(state,'pitch','pitchVelocity',pitch,.16,1.25,dt)
  state.yawRate=dt?(state.yaw-before)/dt:0;state.pitchRate=dt?(state.pitch-oldPitch)/dt:0
  return state
}

/** Desired framing eases independently from hard collision clearance. */
export function followWalkFraming(state,pitch,distance,dt,motion=true) {
  dt=Math.max(0,Math.min(dt,.1))
  if(state.cameraPitch==null||!motion){
    state.cameraPitch=pitch;state.framingDistance=distance
    state.framingPitchVelocity=state.framingVelocity=0
    return state
  }
  limitedSpring(state,'cameraPitch','framingPitchVelocity',pitch,.2,1,dt)
  limitedSpring(state,'framingDistance','framingVelocity',distance,.2,10,dt)
  return state
}

export function followWalkFov(state,target,dt,motion=true) {
  dt=Math.max(0,Math.min(dt,.1))
  if(state.fov==null||!motion){state.fov=target;state.fovVelocity=0;return state.fov}
  limitedSpring(state,'fov','fovVelocity',target,.26,24,dt)
  return state.fov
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
