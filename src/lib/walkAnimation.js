// Seconds after the player starts lifting the mallet.
export const DRUM_HITS = [.26, .68, 1.10]
export const LANTERN_RELEASE = .8
export const LANTERN_DROP = .56

export function drumImpact(age) {
  for (let i = DRUM_HITS.length - 1; i >= 0; i--) {
    const elapsed = age - DRUM_HITS[i]
    if (elapsed >= 0) return elapsed < .28 ? Math.cos(elapsed * 52) * Math.exp(-elapsed * 18) : 0
  }
  return 0
}

export const ACTIVITY_TIMING = {
  incense: { gesture: 2.4, life: 10000 }, lantern: { gesture: 2, life: 20000 },
  drum: { gesture: 1.6, life: 3000 }, fire: { gesture: 1.2, life: 3200 },
  food: { gesture: 2.4, life: 4000 }, flute: { gesture: 2.8, life: 4500 }, photo: { gesture: 1.1, life: 1400 },
  wave: { gesture: 1.8, life: 1800 },
  clap: { gesture: 2, life: 2000 }, cheer: { gesture: 2.2, life: 2200 },
}

export const reactionActivity = (emoji) => emoji === '👏' ? 'clap' : ['😍', '🤩'].includes(emoji) ? 'cheer' : 'wave'
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const smooth = (value) => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t) }

/** A short blink every few seconds; the seed offset keeps neighbours independent. */
export function blinkScale(time, motion = true) {
  if (!motion) return 1
  const cycle = ((time % 4.7) + 4.7) % 4.7
  return cycle < 0.16 ? 1 - Math.sin(cycle / 0.16 * Math.PI) * 0.94 : 1
}

/** Walking interrupts an engaged gesture once; an older effect cannot revive it. */
export function gestureKind(state, action, age, speed) {
  if (!action || !ACTIVITY_TIMING[action.kind] || action.born < (state.born ?? -Infinity)) return null
  if (state.id !== action.id) {
    state.id = action.id; state.born = action.born; state.started = state.interrupted = false
  }
  if (age < 0 || age >= ACTIVITY_TIMING[action.kind].gesture) return null
  if (state.started && speed > 0.1) state.interrupted = true
  if (state.interrupted || speed > 0.1) return null
  state.started = true
  return action.kind
}

export const activityCooldown = (kind) => Math.max(1500, (ACTIVITY_TIMING[kind]?.gesture ?? 1.5) * 1000)
export const turnTowards = (from, to, dt, motion = true) => motion
  ? from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-Math.max(0, dt) * 14)) : to

/** Critically damped body turn, bounded even after a slow frame or reversal. */
export function advanceWalkHeading(state, target, dt, motion = true, reset = false) {
  dt = clamp(dt, 0, .1)
  state.target = target
  if (!Number.isFinite(state.yaw) || !motion || reset) {
    state.yaw = target; state.velocity = state.rate = 0
    return state.yaw
  }
  if (!dt) { state.rate = 0; return state.yaw }
  state.velocity ??= 0
  const error = Math.atan2(Math.sin(state.yaw-target),Math.cos(state.yaw-target))
  const omega=22, c=state.velocity+omega*error, decay=Math.exp(-omega*dt)
  let delta=(error+c*dt)*decay-error
  delta=clamp(delta,-8*dt,8*dt)
  // Never swing past a target when it changes suddenly through a doorway.
  if (delta*error<0 && Math.abs(delta)>Math.abs(error)) delta=-error
  state.yaw+=delta;state.rate=delta/dt
  state.velocity=clamp((state.velocity-omega*c*dt)*decay,-8,8)
  if(Math.abs(error)<.0001 && Math.abs(state.velocity)<.001){state.yaw-=error;state.velocity=state.rate=0}
  return state.yaw
}

export function peerWalkSpeed(packet, now, distance, dt) {
  if (!packet.moving || now - (packet.at ?? 0) >= 2500) return 0
  const speed = Number.isFinite(packet.speed) ? packet.speed : distance / Math.max(dt, 0.001)
  return Math.max(0, Math.min(8, speed))
}

/** Advance by actual ground distance, so blocked characters never walk in place. */
export function advanceGait(state, distance, speed, dt, motion = true, strideLength, turn = 0) {
  const previousSpeed=state.speed??speed
  state.speed = Math.max(0, Math.min(8, speed))
  const acceleration=dt>0?clamp((state.speed-previousSpeed)/dt,-12,12):0
  state.acceleration=(state.acceleration??0)+(acceleration-(state.acceleration??0))*(1-Math.exp(-Math.max(0,dt)*12))
  const run = smooth((state.speed - 4.2) / 2.4)
  state.run = (state.run ?? run) + (run - (state.run ?? run)) * (1 - Math.exp(-Math.max(0, dt) * 10))
  state.turn=(state.turn??0)+(clamp(turn,-4,4)-(state.turn??0))*(1-Math.exp(-Math.max(0,dt)*10))
  state.corner=smooth(Math.abs(state.turn)/4)*smooth(state.speed/3)
  if (!motion) { state.phase = 0; state.weight = 0; state.acceleration=0; state.turn=state.corner=0; return state }
  const moving = distance > 0.0001 && state.speed > 0.05
  // Quicker, shorter steps through a turn. Authored stair cadence still wins.
  const stride = Number.isFinite(strideLength) ? clamp(strideLength,.6,2) : (.9 + state.run * .5)*(1-.16*state.corner)
  const cadence=1/stride, previous=state.cadence??cadence, k=Math.max(0,dt)*12, decay=Math.exp(-k)
  const average=k ? cadence+(previous-cadence)*(1-decay)/k : previous
  state.cadence=cadence+(previous-cadence)*decay
  state.phase = (state.phase + (moving ? distance * average * Math.PI * 2 : 0)) % (Math.PI * 2)
  state.weight += ((moving ? smooth(state.speed/2) : 0) - state.weight) * (1 - Math.exp(-Math.max(0, dt) * 14))
  if (!moving && state.weight < 0.0001) state.weight = 0
  return state
}

/** Bounded poses, sampled without depending on the renderer's frame rate. */
function stepLeg(pose, left, phase, weight, run, rise) {
  const t = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI * 2)
  const swing = t >= 0.6, u = swing ? (t - 0.6) / 0.4 : t / 0.6
  const forward = -0.48 - run * 0.18, back = 0.42 + run * 0.14
  const hip = ((swing ? back + (forward - back) * smooth(u) : forward + (back - forward) * u) - Math.max(0, rise) * 0.12) * weight
  const lift = swing ? Math.sin(u * Math.PI) : 0
  const knee = (0.04 + Math.abs(rise) * 0.12 + lift * (0.85 + run * 0.35 + Math.max(0, rise) * 0.25 + Math.max(0, -rise) * 0.18)) * weight
  const ankle = -hip - knee - lift * 0.12 * weight
  pose[left ? 'leftLeg' : 'rightLeg'] = hip
  pose[left ? 'leftKnee' : 'rightKnee'] = knee
  pose[left ? 'leftFoot' : 'rightFoot'] = ankle
  // Same hip/shin/shoe dimensions as CharacterRig. Keep the stance sole on
  // the ground while the other foot clears it, without per-frame ray casts.
  const footAngle = hip + knee + ankle
  return 0.5 - 0.22 * Math.cos(hip) - 0.235 * Math.cos(hip + knee) - 0.055 * Math.sin(hip + knee)
    - Math.hypot(0.045 * Math.cos(footAngle), 0.115 * Math.sin(footAngle))
}

export function characterPose(gait, kind, age = Infinity, motion = true, time = 0, movement = {}) {
  const run = gait.run ?? smooth((gait.speed - 4.2) / 2.4), stride = Math.sin(gait.phase), weight = motion && !movement.airborne ? gait.weight : 0
  const rise = motion ? clamp(movement.rise ?? 0, -1, 1) * weight : 0
  const pose = {
    leftLeg: 0, rightLeg: 0, leftKnee: 0, rightKnee: 0, leftFoot: 0, rightFoot: 0,
    leftArm: -stride * 0.55 * weight, rightArm: stride * 0.55 * weight,
    leftElbow: -0.12 - (0.1 + run * 0.45) * weight, rightElbow: -0.12 - (0.1 + run * 0.45) * weight,
    leftSpread: 0.06, rightSpread: -0.06,
    bob: motion ? Math.abs(Math.sin(gait.phase * 2)) * (0.016 + run * 0.019) * weight + Math.sin(time * 1.6) * 0.004 * (1 - weight) : 0,
    lean: run * weight * 0.12 + rise * 0.06 + (motion?clamp(gait.acceleration??0,-8,8)*.004:0), head: 0,
    roll: motion ? -clamp(gait.turn ?? movement.turn ?? 0, -4, 4) * 0.025 * weight * (.55+.45*run) : 0,
    twist: stride * 0.045 * weight + (motion?clamp(gait.turn??0,-4,4)*.012*weight:0), headYaw: motion ? Math.sin(time * 0.45) * 0.1 * (1 - weight) + clamp(movement.facingError??0,-.8,.8)*.4 : 0,
    leftWrist: 0, rightWrist: 0, crouch: 0, propScale: 0, blink: blinkScale(time, motion), active: null,
  }
  if (weight > 0) {
    const left = stepLeg(pose, true, gait.phase, weight, run, rise)
    const right = stepLeg(pose, false, gait.phase + Math.PI, weight, run, rise)
    pose.bob = -Math.min(left, right) + run * weight * 0.025 + Math.sin(time * 1.6) * 0.004 * (1 - weight)
    pose.leftArm = -pose.leftLeg * 0.9; pose.rightArm = -pose.rightLeg * 0.9
  }
  const duration = ACTIVITY_TIMING[kind]?.gesture
  if (!duration || age < 0 || age >= duration || gait.speed > 0.1) return pose
  const blend = motion ? smooth(Math.min(age / 0.22, (duration - age) / 0.3)) : 1
  const beat = motion ? (kind === 'drum'
    ? Math.cos((Math.min(age, DRUM_HITS[2]+.21)-DRUM_HITS[0])*2*Math.PI/(DRUM_HITS[1]-DRUM_HITS[0]))
    : Math.sin(age * 5)) : 0
  let left = -0.8, right = -0.8, elbow = -0.7, spread = 0.2
  if (kind === 'incense') { left = right = -0.9; elbow = -1.05; spread = 0.48; pose.head = 0.13 * blend }
  if (kind === 'drum') { left = -0.7; right = -0.9 + beat * 0.42; elbow = -0.4; spread = 0.08 }
  if (kind === 'flute' || kind === 'photo') { left = right = -1.25; elbow = -0.65; spread = 0.32 }
  if (kind === 'food') { left = -0.9; right = -1.05 + beat * 0.15; elbow = -0.75; spread = 0.25; pose.head = 0.08 * blend }
  if (kind === 'lantern') { left = right = -0.8 + (motion ? age / duration * 0.45 : 0); elbow = -0.2; spread = 0.18; pose.lean = 0.08 * blend }
  pose.leftArm += (left - pose.leftArm) * blend; pose.rightArm += (right - pose.rightArm) * blend
  pose.leftElbow += (elbow - pose.leftElbow) * blend; pose.rightElbow += (elbow - pose.rightElbow) * blend
  pose.leftSpread += (spread - pose.leftSpread) * blend; pose.rightSpread += (-spread - pose.rightSpread) * blend
  pose.active = kind
  pose.propScale = blend; pose.headYaw *= 1 - blend; pose.twist *= 1 - blend
  if (kind === 'incense') pose.lean = 0.1 * blend
  if (kind === 'lantern') {
    const lower = motion ? Math.sin(Math.min(1, age / duration * 1.6) * Math.PI) : 0.6
    pose.crouch = 0.05 * lower * blend
    pose.leftLeg = pose.rightLeg = -0.55 * lower * blend
    pose.leftKnee = pose.rightKnee = lower * blend
    pose.head = 0.12 * lower * blend
  }
  if (kind === 'food') pose.rightElbow = -0.12 + (-1.25 - beat * 0.3 + 0.12) * blend
  if (kind === 'wave') {
    pose.leftArm = 0; pose.leftElbow = -0.12
    pose.rightArm = -1.65 * blend; pose.rightElbow = -0.12 - 0.23 * blend
    pose.rightSpread = -0.06 + (-0.44 + beat * 0.22) * blend
  }
  if (kind === 'clap') {
    pose.leftArm = pose.rightArm = -1.05 * blend
    pose.leftElbow = pose.rightElbow = -0.12 - 0.58 * blend
    pose.leftSpread = 0.06 + (0.59 + beat * 0.16) * blend; pose.rightSpread = -pose.leftSpread
    pose.leftWrist = -0.7 * blend; pose.rightWrist = 0.7 * blend
  }
  if (kind === 'cheer') {
    pose.leftArm = (-2.4 + beat * 0.1) * blend; pose.rightArm = (-2.4 - beat * 0.1) * blend
    pose.leftElbow = pose.rightElbow = -0.12 - 0.13 * blend
    pose.leftSpread = 0.06 - 0.44 * blend; pose.rightSpread = -pose.leftSpread
    pose.head = -0.08 * blend
  }
  return pose
}

/** Locals slow down at the ends of a route and pause before turning back. */
export function sampleWalkRoute(path, time) {
  if (path.ring > 0 && path.speed) {
    const a = (path.phase ?? 0) + time * path.speed / path.ring
    return { x: Math.sin(a) * path.ring, z: Math.cos(a) * path.ring, y: path.y ?? 0, yaw: a + (path.speed > 0 ? Math.PI / 2 : -Math.PI / 2), moving: true }
  }
  if (path.line) {
    const [[x1, z1], [x2, z2]] = path.line, length = Math.hypot(x2 - x1, z2 - z1), speed = Math.abs(path.speed ?? 0)
    if (length && speed) {
      const travel = length / speed, dwell = 1.2, cycle = 2 * (travel + dwell)
      const t = ((time + (path.phase ?? 0) * cycle) % cycle + cycle) % cycle
      const back = t >= travel + dwell, local = back ? t - travel - dwell : t
      const progress = Math.min(1, local / travel), eased = progress * progress * (3 - 2 * progress)
      const u = back ? 1 - eased : eased, sign = back ? -1 : 1
      return { x: x1 + (x2 - x1) * u, z: z1 + (z2 - z1) * u, y: path.y ?? 0, yaw: Math.atan2((x2 - x1) * sign, (z2 - z1) * sign), moving: local < travel }
    }
    return { x: x1, z: z1, y: path.y ?? 0, yaw: path.face ?? 0, moving: false }
  }
  return { x: path.at?.[0] ?? 0, z: path.at?.[1] ?? 0, y: path.y ?? 0, yaw: path.face ?? 0, moving: false }
}
