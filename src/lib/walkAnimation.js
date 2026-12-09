export const ACTIVITY_TIMING = {
  incense: { gesture: 2.4, life: 10000 }, lantern: { gesture: 2, life: 20000 },
  drum: { gesture: 1.6, life: 3000 }, fire: { gesture: 1.2, life: 3200 },
  food: { gesture: 2.4, life: 4000 }, flute: { gesture: 2.8, life: 4500 }, photo: { gesture: 1.1, life: 1400 },
  wave: { gesture: 1.8, life: 1800 },
}

export const activityCooldown = (kind) => Math.max(1500, (ACTIVITY_TIMING[kind]?.gesture ?? 1.5) * 1000)
export const turnTowards = (from, to, dt, motion = true) => motion
  ? from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-Math.max(0, dt) * 14)) : to

export function peerWalkSpeed(packet, now, distance, dt) {
  if (!packet.moving || now - (packet.at ?? 0) >= 2500) return 0
  const speed = Number.isFinite(packet.speed) ? packet.speed : distance / Math.max(dt, 0.001)
  return Math.max(0, Math.min(8, speed))
}

/** Advance by actual ground distance, so blocked characters never walk in place. */
export function advanceGait(state, distance, speed, dt, motion = true) {
  state.speed = Math.max(0, Math.min(8, speed))
  if (!motion) { state.phase = 0; state.weight = 0; return state }
  const moving = distance > 0.0001 && state.speed > 0.05
  state.phase = (state.phase + (moving ? distance / (state.speed > 5 ? 1.8 : 1.15) * Math.PI * 2 : 0)) % (Math.PI * 2)
  state.weight += ((moving ? 1 : 0) - state.weight) * (1 - Math.exp(-Math.max(0, dt) * 14))
  return state
}

/** Bounded poses, sampled without depending on the renderer's frame rate. */
export function characterPose(gait, kind, age = Infinity, motion = true, time = 0) {
  const run = gait.speed > 5, stride = Math.sin(gait.phase), weight = motion ? gait.weight : 0
  const pose = {
    leftLeg: stride * (run ? 0.85 : 0.5) * weight, rightLeg: -stride * (run ? 0.85 : 0.5) * weight,
    leftKnee: Math.max(0, -stride) * 0.65 * weight, rightKnee: Math.max(0, stride) * 0.65 * weight,
    leftArm: -stride * 0.55 * weight, rightArm: stride * 0.55 * weight,
    leftElbow: -0.12 - (run ? 0.55 : 0.1) * weight, rightElbow: -0.12 - (run ? 0.55 : 0.1) * weight,
    leftSpread: 0.06, rightSpread: -0.06,
    bob: motion ? Math.abs(Math.sin(gait.phase * 2)) * (run ? 0.035 : 0.016) * weight + Math.sin(time * 1.6) * 0.005 * (1 - weight) : 0,
    lean: run ? weight * 0.12 : 0, head: 0, active: null,
  }
  const duration = ACTIVITY_TIMING[kind]?.gesture
  if (!duration || age < 0 || age >= duration || gait.speed > 0.1) return pose
  const blend = motion ? Math.min(1, age / 0.18, (duration - age) / 0.25) : 1
  const beat = motion ? Math.sin(age * (kind === 'drum' ? 14 : 5)) : 0
  let left = -0.8, right = -0.8, elbow = -0.7, spread = 0.2
  if (kind === 'incense') { left = right = -0.9; elbow = -1.05; spread = 0.48; pose.head = 0.13 * blend }
  if (kind === 'drum') { left = -0.7; right = -0.9 + beat * 0.42; elbow = -0.4; spread = 0.08 }
  if (kind === 'flute' || kind === 'photo') { left = right = -1.25; elbow = -0.65; spread = 0.32 }
  if (kind === 'food') { left = -0.9; right = -1.05 + beat * 0.15; elbow = -0.75; spread = 0.25; pose.head = 0.08 * blend }
  if (kind === 'lantern') { left = right = -0.8 + (motion ? age / duration * 0.45 : 0); elbow = -0.2; spread = 0.18; pose.lean = 0.08 * blend }
  pose.leftArm += (left - pose.leftArm) * blend; pose.rightArm += (right - pose.rightArm) * blend
  pose.leftElbow += (elbow - pose.leftElbow) * blend; pose.rightElbow += (elbow - pose.rightElbow) * blend
  pose.leftSpread = spread * blend; pose.rightSpread = -spread * blend
  pose.active = kind
  if (kind === 'food') pose.rightElbow = -0.12 + (-1.25 - beat * 0.3 + 0.12) * blend
  if (kind === 'wave') {
    pose.leftArm = 0; pose.leftElbow = -0.12
    pose.rightArm = -1.65 * blend; pose.rightElbow = -0.35
    pose.rightSpread = (-0.5 + beat * 0.22) * blend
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
