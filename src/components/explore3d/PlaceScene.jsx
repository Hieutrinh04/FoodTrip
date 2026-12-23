import WalkMeadow from './WalkMeadow.jsx'
import { lifeFrame, pickFixture } from '../../lib/walkLife.js'
import LivingProps from './LivingProps.jsx'
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import WalkEnvironmentMap from './WalkEnvironmentMap.jsx'
import WalkFirstFrame from './WalkFirstFrame.jsx'
import { Painted, PAL, Lantern as HangingLantern } from './kit.jsx'
import Surroundings from './Surroundings.jsx'
import Walkable from './Walkables.jsx'
import { RoofContext } from './roofs.js'
import StaticBatch from './StaticBatch.jsx'
import WalkGarden from './WalkGarden.jsx'
import { SceneCacheContext, SceneryDetailContext, SurfaceDetailContext, WalkDetailQueueContext } from './SurfaceDetailContext.js'
import {createWalkDetailQueue} from '../../lib/walkDetailQueue.js'
import { createWalkRenderHistory } from '../../lib/walkRenderHistory.js'
import CharacterRig from './CharacterRig.jsx'
import WalkAtmosphere from './WalkAtmosphere.jsx'
import WalkRouteTrail from './WalkRouteTrail.jsx'
import { footSurface, resolvePeriod } from '../../lib/walkEnvironment.js'
import { ACTIVITY_TIMING, DRUM_HITS, drumImpact, LANTERN_RELEASE, LANTERN_DROP, advanceWalkHeading, peerWalkSpeed, turnTowards } from '../../lib/walkAnimation.js'
import { nearestSpot, roomAt, spawnOf, spotPosition, walkSurfaceMotion, worldOf } from '../../lib/walk.js'
import { resetWalkInput, sampleQuality, sampleRenderScale, simulateWalk, viewGestures } from '../../lib/walkControls.js'
import { aerialMaterial, aerialSurfaces, walkingWater } from '../../lib/aerialSurfaces.js'
import { aerialScenery } from '../../lib/aerialScenery.js'
import { aerialFrame, cameraBoom, pickActivity, pickWalkSurface, walkCameraFov, walkCameraProfile } from '../../lib/walkCamera.js'
import { constrainedWalkDevice } from '../../lib/walkDeviceBudget.js'
import { useSceneAssets } from './useSceneAssets.js'
import { sceneAssets } from '../../lib/sceneAssets.js'
import { disposeWalkScene } from '../../lib/disposeWalkScene.js'
import { disposeCharacterMaterials } from '../../lib/characterMaterials.js'
import { createWalkMaterialRetirement } from '../../lib/walkMaterialRetirement.js'
import { sampleWalkFrame } from '../../lib/walkFrameTiming.js'
import { followWalkDistance, followWalkFov, followWalkFraming, followWalkOrbit, followWalkPivot, updateWalkHeight } from '../../lib/walkFollow.js'

/*
 * One landmark's walkable grounds (/explore/3d/<id>): the landmark at about
 * life size, to walk up and into (Walkables), its town or countryside around
 * (Surroundings), the activity spots, every visitor as a little traveller, and
 * the effects people trigger. Input comes from the page
 * (keys, the on-screen pad) and from the canvas (drag to look, click to walk).
 */

const SPOT_COLOURS = { incense: '#e2a93b', lantern: '#ff9a3d', fire: '#ff5a1f', drum: '#b8372a', food: '#2f8f6f', flute: '#7a5cd6', photo: '#3d6bd1' }

/** The grounds one may walk, paved or grassed, edged by a ring of lamps; what lies beyond is Surroundings. */
function Grounds({ scene, dark }) {
  const R = scene.radius
  if (scene.ground === 'water') return null
  const posts = Math.round(R * 1.2)
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <circleGeometry args={[R + 0.4, 96]} />
        <Painted kind={scene.ground === 'stone' ? 'stone' : 'grass'} rx={R / 3} ry={R / 3} color={scene.ground === 'stone' ? '#e4dccb' : '#9fae7b'} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}><ringGeometry args={[R + 0.2, R + 0.6, 96]} /><meshStandardMaterial color={PAL.stoneDark} /></mesh>
      {Array.from({ length: posts }, (_, i) => {
        const a = ((i + 0.5) / posts) * Math.PI * 2
        return (
          <group key={i} position={[Math.cos(a) * (R + 0.1), 0, Math.sin(a) * (R + 0.1)]}>
            <mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.05, 0.07, 1.4, 8]} /><meshStandardMaterial color="#3d3d3d" /></mesh>
            <HangingLantern at={[0, 1.5, 0]} size={0.16} glow={dark ? 1.4 : 0.7} />
          </group>
        )
      })}
    </group>
  )
}

/** What stands on each activity spot. */
function SpotProp({ kind }) {
  if (kind === 'incense') return (
    <group>
      <mesh position={[0, 0.35, 0]} castShadow><cylinderGeometry args={[0.32, 0.24, 0.7, 20]} /><meshStandardMaterial color="#8a6a2a" metalness={0.6} roughness={0.35} /></mesh>
      {[-0.08, 0, 0.08].map((x) => <mesh key={x} position={[x, 0.95, 0]}><cylinderGeometry args={[0.012, 0.012, 0.5, 5]} /><meshStandardMaterial color="#b8372a" emissive="#ff6a2a" emissiveIntensity={0.4} /></mesh>)}
    </group>
  )
  if (kind === 'drum') return (
    <group position={[0, 0.9, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.55, 0.55, 0.6, 24]} /><meshStandardMaterial color="#9c2f22" /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[0, 0, s * 0.31]}><circleGeometry args={[0.52, 24]} /><meshStandardMaterial color="#e9d6a0" side={THREE.DoubleSide} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={`l${s}`} position={[s * 0.5, -0.45, 0]}><boxGeometry args={[0.06, 0.9, 0.06]} /><meshStandardMaterial color={PAL.wood} /></mesh>)}
    </group>
  )
  if (kind === 'food') return (
    <group>
      <mesh position={[0, 0.45, 0]} castShadow><boxGeometry args={[1.2, 0.8, 0.6]} /><meshStandardMaterial color="#d9c9a3" /></mesh>
      <mesh position={[0, 1.5, 0]}><coneGeometry args={[0.9, 0.4, 8]} /><meshStandardMaterial color="#e4442b" side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 1.1, 0]}><cylinderGeometry args={[0.03, 0.03, 0.8, 6]} /><meshStandardMaterial color="#555" /></mesh>
      {[-0.35, 0, 0.35].map((x) => <mesh key={x} position={[x, 0.9, 0]}><cylinderGeometry args={[0.13, 0.08, 0.1, 16]} /><meshStandardMaterial color={PAL.white} /></mesh>)}
    </group>
  )
  if (kind === 'flute') return <mesh position={[0, 0.25, 0]} castShadow><dodecahedronGeometry args={[0.5, 0]} /><meshStandardMaterial color="#8c8a80" flatShading /></mesh>
  if (kind === 'photo') return (
    <group position={[0, 1.1, 0]}>
      <mesh><torusGeometry args={[0.6, 0.05, 8, 4]} /><meshStandardMaterial color={PAL.gold} metalness={0.4} roughness={0.4} /></mesh>
      <mesh position={[0, -0.75, 0]}><cylinderGeometry args={[0.04, 0.05, 0.9, 8]} /><meshStandardMaterial color="#3d3d3d" /></mesh>
    </group>
  )
  if (kind === 'lantern' || kind === 'fire') return <mesh position={[0, 0.06, 0]} receiveShadow><boxGeometry args={[1.3, 0.12, 0.7]} /><Painted kind="wood" rx={2} /></mesh>
  return null
}

function Spot({ spot, near, motion, effects, input }) {
  const ring = useRef(null)
  const w = spotPosition(spot)
  useFrame(({ clock }) => { if (ring.current) {
    const selected = input.current.guide?.spotId === spot.id
    ring.current.rotation.z = motion ? clock.elapsedTime * 0.6 : 0; ring.current.material.opacity = near || selected ? 0.95 : motion ? 0.55 + Math.sin(clock.elapsedTime * 2) * 0.15 : 0.65
    ring.current.material.color.set(selected ? '#f3bd47' : SPOT_COLOURS[spot.kind] ?? '#e8532f'); ring.current.scale.setScalar(selected ? 1.18 : 1)
  } })
  return (
    <group position={[w.x, w.y, w.z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}><ringGeometry args={[0.95, near ? 1.15 : 1.05, 40, 1, 0, Math.PI * 1.7]} /><meshBasicMaterial color={SPOT_COLOURS[spot.kind] ?? '#e8532f'} transparent /></mesh>
      <ActivityProp spot={spot} effects={effects} motion={motion} />
    </group>
  )
}

function ActivityProp({ spot, effects, motion }) {
  const group = useRef(null)
  const latest = effects.filter((e) => e.spot === spot.id).at(-1)
  useFrame(() => {
    if (!group.current) return
    const age = latest ? (performance.now() - latest.born) / 1000 : Infinity
    const beat = motion && spot.kind === 'drum' && age < 1.6 ? drumImpact(age) * .025 : 0
    group.current.scale.set(1 + beat, 1 - beat * 0.5, 1 + beat)
  })
  return <group ref={group}><SpotProp kind={spot.kind} /></group>
}

function actorActivity(effects, key) {
  for (let i = effects.length - 1; i >= 0; i--) if (effects[i].actor === key) return effects[i]
  return null
}

/** Another visitor, eased towards the last position they sent. */
function Peer({ peer, positions, register, spawn, motion, action }) {
  const obj = useRef(null)
  const movement = useRef({ distance: 0, speed: 0 }), placed = useRef(false)
  useEffect(() => { register(peer.key, obj.current); return () => register(peer.key, null) }, [peer.key, register])
  useFrame((_, dt) => {
    const o = obj.current
    if (!o) return
    const p = positions.current.get(peer.key) ?? { x: spawn.x, y: spawn.y, z: spawn.z, r: 0, moving: false }
    if (!placed.current || Math.hypot(p.x - o.position.x, p.z - o.position.z) > 12) {
      o.position.set(p.x, p.y ?? 0, p.z); o.rotation.y = p.r; placed.current = true
    }
    const x = o.position.x, z = o.position.z
    const k = motion ? 1 - Math.exp(-dt * 10) : 1
    o.position.x += (p.x - o.position.x) * k
    o.position.y += ((p.y ?? 0) - o.position.y) * k
    o.position.z += (p.z - o.position.z) * k
    const heading = o.rotation.y
    o.rotation.y = turnTowards(heading, p.r, dt, motion)
    movement.current.turn = Math.atan2(Math.sin(o.rotation.y - heading), Math.cos(o.rotation.y - heading)) / Math.max(dt, 0.001)
    movement.current.distance = Math.hypot(o.position.x - x, o.position.z - z)
    movement.current.speed = peerWalkSpeed(p, performance.now(), movement.current.distance, dt)
  }, -2)
  return <CharacterRig color={peer.color ?? '#3d6bd1'} objectRef={obj} movementRef={movement} action={action} motion={motion} />
}

/**
 * This visitor: moves from keys, the pad or a clicked target, up stairs and
 * into rooms; the camera follows behind and widens smoothly indoors (the room's
 * roof is lifted off meanwhile), while still retracting at solid walls.
 */
function Self({ scene, input, color, onMove, onNear, register, motion, selfPos, roof, action }) {
  const obj = useRef(null)
  const movement = useRef({ distance: 0, speed: 0 })
  const { camera, gl } = useThree()
  const world = useMemo(() => worldOf(scene), [scene])
  const pos = useRef(spawnOf(scene))
  const simulation = useRef({ pos: pos.current, vx: 0, vz: 0, accumulator: 0 })
  const presentation = useRef({ y: pos.current.y, velocity: 0, falling: false, slope: 0 })
  const facing = useRef({})
  const follow = useRef({})
  const orbit = useRef({ yaw: input.current.yaw, pitch: input.current.pitch, distance: input.current.distance, ready: false })
  const nearRef = useRef(null)
  const look = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => { register('self', obj.current); return () => register('self', null) }, [register])
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const o = obj.current
    if (!o) return
    const previous = pos.current
    const reset = Boolean(input.current.resetMotion)
    const aerial = input.current.aerial
    const c=input.current, job=c.life
    if (job && (aerial || !c.travel || ['paused','blocked'].includes(c.travel.status))) c.finishLife(c.travel?.status==='blocked')
    if (c.life && !job.active && c.travel.status==='arrived') {
      job.active=true
      // A three-quarter view separates the two silhouettes when chatting.
      if (job.kind==='talk' && !c.lookActive) c.yaw=.85
      c.guide.status='arrived'
      c.lifeReady()
    }
    if (!aerial && !c.life?.active && gl.domElement.dataset.sceneReady === 'ready') pos.current = simulateWalk(simulation.current, input.current, world, rawDt)
    let p=pos.current
    if (c.life?.active) {
      if (Object.values(c.keys).some(Boolean) || Math.hypot(c.stick?.x??0,c.stick?.y??0)>.1 || c.target) job.leaving=true
      const display=lifeFrame(job,p,dt,motion)
      if (job.offset>=13 && !job.limit) { job.limit=true; c.lifeLimit() }
      if (display) p=display
      else c.finishLife()
    }
    movement.current.life=c.life?.active?job:null
    const distanceMoved = Math.hypot(p.x - previous.x, p.z - previous.z)
    const moving = distanceMoved > 0.0001
    movement.current.distance = distanceMoved; movement.current.speed = moving ? distanceMoved / Math.max(dt, 0.001) : 0
    const height = presentation.current
    walkSurfaceMotion(world, previous, p, movement.current)
    const slope = movement.current.rise
    height.slope += (slope - height.slope) * (motion ? 1 - Math.exp(-dt * 12) : 1)
    movement.current.rise = height.slope
    let headingTarget = facing.current.target ?? o.rotation.y
    const direct = input.current.directAction
    const atTarget = direct && direct.travel === input.current.travel &&
      ['arrived', 'waiting'].includes(direct.travel.status) && nearestSpot(p,scene)?.id === direct.spot.id
    if (movement.current.life) headingTarget=job.yaw
    else if (moving) headingTarget = Math.atan2(p.x - previous.x, p.z - previous.z)
    else if (atTarget) headingTarget = Math.atan2(direct.spot.at[0] - p.x, direct.spot.at[1] - p.z)
    else if (action && o.userData.interruptedAction !== action.id && performance.now() - action.born < (ACTIVITY_TIMING[action.kind]?.gesture ?? 0) * 1000) {
      const target = scene.spots.find((s) => s.id === action.spot)
      if (target) headingTarget = Math.atan2(target.at[0] - p.x, target.at[1] - p.z)
    }
    facing.current.yaw ??= o.rotation.y
    if(reset){facing.current.velocity=0;facing.current.rate=0}
    o.rotation.y = advanceWalkHeading(facing.current, headingTarget, dt, motion)
    movement.current.turn = facing.current.rate
    movement.current.facingError = Math.atan2(Math.sin(headingTarget-o.rotation.y),Math.cos(headingTarget-o.rotation.y))
    selfPos.current = p
    input.current.position = p
    input.current.heading = o.rotation.y
    if (atTarget && !moving && !aerial && !document.hidden && Math.abs(movement.current.facingError) < .16) {
      // Consume before dispatch. A slow frame or another visitor's broadcast
      // must never repeat a gesture, open a second dialog or save two photos.
      input.current.directAction = null
      input.current.performSpot?.(direct.spot)
    }
    if (reset) { height.y = p.y; height.velocity = 0; height.falling = false }
    o.position.set(p.x, updateWalkHeight(height, p.y, dt, motion), p.z)
    movement.current.airborne = height.falling
    movement.current.world = world
    onMove(p.x, p.z, o.rotation.y, moving, p.y, movement.current.speed)

    const spot = c.life ? null : nearestSpot(p, scene)
    if ((spot?.id ?? null) !== nearRef.current) { nearRef.current = spot?.id ?? null; onNear(spot) }
    const room = roomAt(p, scene)
    roof.current = aerial ? null : room?.roof ?? null
    const environment = input.current.environment ?? (input.current.environment = { distance: 0 })
    environment.distance += distanceMoved; environment.speed = movement.current.speed
    environment.indoors = room?.roof ?? null; environment.surface = footSurface(scene, p, room?.roof)
    o.userData.rise = height.slope; o.userData.airborne = height.falling; o.userData.turnRate = facing.current.rate
    if (aerial) {
      const frame = aerialFrame(world.radius, camera.aspect, aerial, dt, motion, input.current.lookActive)
      camera.position.set(frame.x, frame.y, frame.z)
      camera.up.set(0, 1, 0)
      camera.lookAt(frame.focusX, frame.focusY, frame.focusZ)
      if (camera.fov !== frame.fov || camera.near !== 0.6) { camera.near = 0.6; camera.fov = frame.fov; camera.updateProjectionMatrix() }
      camera.updateMatrixWorld()
      input.current.camera = frame
      return
    }
    const automatic = motion && moving && input.current.travel?.status === 'walking' && !input.current.lookActive && performance.now() > (input.current.lookUntil ?? 0)
    if(automatic)input.current.yaw=Math.atan2(-simulation.current.vx,-simulation.current.vz)

    // Ease the orbit and the stair pivot together, retract immediately at walls,
    // and extend slowly after leaving them. Navigation uses this visible heading.
    const indoors = Boolean(room)
    const view = orbit.current
    if(!automatic&&view.automatic&&!input.current.lookActive&&performance.now()>(input.current.lookUntil??0))input.current.yaw=view.yaw
    if(reset)view.yawVelocity=view.pitchVelocity=0
    followWalkOrbit(view,input.current.yaw,input.current.pitch,dt,motion,automatic)
    input.current.cameraYaw = view.yaw
    const yaw = view.yaw
    const profile = walkCameraProfile(room, view.pitch, input.current.distance)
    followWalkFraming(view,profile.pitch,profile.distance,dt,motion)
    const chat = movement.current.life?.kind==='talk' ? job.weight : 0
    const lift = camera.aspect < .95 ? Math.min(1.65,profile.distance*.21)*chat : 0
    const pivot = followWalkPivot(follow.current, p.x, o.position.y + 1.15 + lift, p.z-.6*chat, dt, motion, reset,movement.current.speed)
    look.set(pivot.x, pivot.y, pivot.z)
    const boom = cameraBoom(world, look, yaw, view.cameraPitch, view.framingDistance)
    followWalkDistance(view, boom.distance, dt, motion)
    camera.position.set(look.x + boom.direction.x * view.distance, look.y + boom.direction.y * view.distance, look.z + boom.direction.z * view.distance)
    camera.up.set(0,1,0);camera.lookAt(look)
    const targetFov = walkCameraFov(profile, boom.distance, indoors)
    view.fov ??= camera.fov
    const fov = followWalkFov(view,targetFov,dt,motion)
    if (Math.abs(fov - camera.fov) > 0.01 || camera.near !== 0.1) { camera.near = 0.1; camera.fov = fov; camera.updateProjectionMatrix() }
    camera.updateMatrixWorld()
    input.current.camera = { x: camera.position.x, y: camera.position.y, z: camera.position.z, distance: view.distance, focusY: look.y, yaw:view.yaw,yawRate:view.yawRate,pitchRate:view.pitchRate,lag:Math.hypot(look.x-p.x,look.z-p.z) }
  }, -2)
  return <CharacterRig color={color} objectRef={obj} movementRef={movement} action={action} motion={motion} />
}

// ── Effects people trigger ──────────────────────────────────────────────────

let smokeMap
function softSmokeMap() {
  if (smokeMap) return smokeMap
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64
  const context = canvas.getContext('2d'), gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,255,255,.6)'); gradient.addColorStop(0.45, 'rgba(255,255,255,.22)'); gradient.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gradient; context.fillRect(0, 0, 64, 64)
  smokeMap = new THREE.CanvasTexture(canvas)
  return smokeMap
}
function Smoke({ at, born, motion }) {
  const g = useRef(null)
  useFrame(() => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    g.current.children.forEach((puff, i) => {
      const local = motion ? (t * 0.3 + i / 6) % 1 : i / 6
      puff.position.set(motion ? Math.sin(local * 6 + i) * 0.1 : 0, 1.05 + local * 1.6, motion ? Math.cos(local * 5 + i) * 0.06 : 0)
      puff.scale.setScalar(0.16 + local * 0.4)
      puff.material.opacity = (1 - local) * 0.65 * Math.max(0, Math.min(1, t * 2, (10 - t) / 2))
    })
  })
  return <group ref={g} position={at}>{Array.from({ length: 6 }, (_, i) => <sprite key={i}><spriteMaterial map={softSmokeMap()} color="#d8d4c9" transparent opacity={0.4} depthWrite={false} /></sprite>)}</group>
}

function FloatingLantern({ at, born, angle, dir = [0, -1], water = 0.2, motion, objects, actorKey }) {
  const g = useRef(null), ripple = useRef(null)
  const origin = useRef(null)
  useFrame(() => {
    if (!g.current) return
    const elapsed = (performance.now() - born) / 1000
    const t = elapsed - (motion ? LANTERN_RELEASE : .2)
    g.current.visible = t >= 0
    if (t < 0) return
    // Snapshot the hand once. Subsequent walking must not pull the lantern back.
    if (!origin.current) {
      const hand = objects.current.get(actorKey)?.getObjectByName('held-lantern')
      origin.current = hand?.getWorldPosition(new THREE.Vector3()) ??
        new THREE.Vector3(at[0], at[1]+.55, at[2])
    }
    const start = origin.current
    const drop = motion ? Math.min(1, t / LANTERN_DROP) : 1
    const drift = motion ? Math.max(0, t - LANTERN_DROP) : 0
    const dx = dir[0] + Math.sin(angle) * Math.abs(dir[1]) * .6
    const dz = dir[1] + Math.sin(angle) * Math.abs(dir[0]) * .6
    const x = at[0]+dir[0]*1.6, z = at[2]+dir[1]*1.6
    const reach = drop*(2-drop)
    g.current.position.set(
      start.x+(x-start.x)*reach + dx*drift*.22,
      start.y+(water-start.y)*drop*drop + Math.sin(drift*2)*.018,
      start.z+(z-start.z)*reach + dz*drift*.22,
    )
    g.current.scale.setScalar((.4+.6*reach)*Math.max(0,Math.min(1,(20-elapsed)/3)))
    if (ripple.current) {
      ripple.current.visible = drop === 1 && drift < 1.5
      if (ripple.current.visible) {
        ripple.current.scale.setScalar(.32+drift*.73)
        ripple.current.material.opacity = .5*(1-drift/1.5)
      }
    }
  })
  return <>
    {motion && <mesh ref={ripple} visible={false} position={[at[0]+dir[0]*1.6, water+.012, at[2]+dir[1]*1.6]} rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[.94,1,32]} /><meshBasicMaterial color="#f4e9b6" transparent depthWrite={false} />
    </mesh>}
    <group ref={g} visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.3, 8]} /><meshStandardMaterial color={PAL.lotus} side={THREE.DoubleSide} /></mesh>
      {Array.from({ length: 6 }, (_, i) => <mesh key={i} position={[Math.cos(i * Math.PI / 3) * 0.19, 0.035, Math.sin(i * Math.PI / 3) * 0.19]} rotation={[0, -i * Math.PI / 3, 0]} scale={[0.14, 0.045, 0.08]}><sphereGeometry args={[1, 8, 6]} /><meshStandardMaterial color="#d9a29f" roughness={0.85} /></mesh>)}
      <mesh position={[0, 0.18, 0]}><cylinderGeometry args={[0.12, 0.1, 0.25, 12]} /><meshStandardMaterial color="#ffb347" emissive="#ff8a1e" emissiveIntensity={1.8} transparent opacity={0.95} /></mesh>
    </group>
  </>
}

function Ripples({ at, born, motion }) {
  const g = useRef(null)
  useFrame(() => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    g.current.children.forEach((ring, i) => {
      const local = Math.max(0, t - DRUM_HITS[i])
      ring.scale.setScalar(motion ? 1 + local * 1.4 : 1 + i * 0.25)
      ring.material.opacity = t < DRUM_HITS[i] ? 0 : Math.max(0, 0.55 - local * 0.35)
    })
  })
  return <group ref={g} position={[at[0], at[1] + 0.9, at[2] + 0.36]}>{[0, 1, 2].map((i) => <mesh key={i}><ringGeometry args={[0.5, 0.53, 32]} /><meshBasicMaterial color="#d8bf82" transparent side={THREE.DoubleSide} depthWrite={false} /></mesh>)}</group>
}

function DragonFire({ at, born, motion }) {
  const g = useRef(null)
  useFrame(({ clock }) => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    g.current.visible = t < 3
    const fade = Math.max(0, Math.min(1, t * 4, (3 - t) * 3))
    g.current.scale.set((motion ? 1 + Math.sin(clock.elapsedTime * 9) * 0.06 : 1) * fade, fade, fade)
  })
  return (
    <group ref={g} position={at} rotation={[Math.PI / 2, 0, 0]} scale={2.2}>
      <mesh position={[0, 0.9, 0]}><coneGeometry args={[0.45, 1.8, 16, 1, true]} /><meshBasicMaterial color="#ffb02e" transparent opacity={0.85} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 0.6, 0]}><coneGeometry args={[0.25, 1.2, 12, 1, true]} /><meshBasicMaterial color="#fff1a8" transparent opacity={0.9} side={THREE.DoubleSide} /></mesh>
      <pointLight color="#ff8a1e" intensity={30} distance={10} />
    </group>
  )
}

const EMOJI = new Map()
function emojiMap(e) {
  if (EMOJI.has(e)) return EMOJI.get(e)
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'); g.font = '96px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 70)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; EMOJI.set(e, t); return t
}
function RisingEmoji({ emoji, at, born, count = 3, motion }) {
  const g = useRef(null)
  const map = useMemo(() => emojiMap(emoji), [emoji])
  useFrame(() => {
    if (!g.current) return
    const t = (performance.now() - born) / 1000
    g.current.children.forEach((sp, i) => {
      const local = Math.max(0, t - i * 0.35)
      sp.position.set(motion ? Math.sin(local * 2 + i) * 0.3 : i * 0.15, 1.4 + (motion ? local * 0.5 : 0), motion ? Math.cos(local * 2 + i) * 0.2 : 0)
      sp.material.opacity = t < i * 0.35 ? 0 : Math.max(0, 1 - local / 3)
    })
  })
  return <group ref={g} position={at}>{Array.from({ length: count }, (_, i) => <sprite key={i} scale={0.35}><spriteMaterial map={map} transparent depthWrite={false} /></sprite>)}</group>
}

function Effect({ effect, scene, motion, objects, actorKey }) {
  const spot = scene.spots.find((s) => s.id === effect.spot)
  if (!spot) return null
  const w = spotPosition(spot)
  const at = [w.x, w.y, w.z]
  if (spot.kind === 'incense') return <Smoke at={at} born={effect.born} motion={motion} />
  if (spot.kind === 'lantern') return <FloatingLantern objects={objects} actorKey={actorKey} at={at} born={effect.born} angle={effect.angle} dir={spot.dir} water={scene.ground === 'water' ? 0.1 : 0.22} motion={motion} />
  if (spot.kind === 'drum') return <Ripples at={at} born={effect.born} motion={motion} />
  if (spot.kind === 'fire') return <DragonFire at={scene.fireAt ?? [w.x, w.y + 3, w.z]} born={effect.born} motion={motion} />
  if (spot.kind === 'flute') return <RisingEmoji emoji="🎵" at={at} born={effect.born} motion={motion} />
  if (spot.kind === 'food') return <RisingEmoji emoji="🍜" at={at} born={effect.born} count={1} motion={motion} />
  if (spot.kind === 'photo') return <RisingEmoji emoji="📷" at={at} born={effect.born} count={1} motion={motion} />
  return null
}

/** Name tags, chat bubbles and emoji over each traveller, as one DOM layer moved every frame. */
function TagProjector({ objects, tags, input }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  const elapsed = useRef(0)
  useFrame((_, dt) => {
    if (input.current.aerial) return
    elapsed.current += dt
    if (elapsed.current < 1 / 30) return
    elapsed.current = 0
    for (const [key, el] of tags.current) {
      const o = objects.current.get(key)
      if (!o || !el) { if (el) el.style.opacity = '0'; continue }
      o.getWorldPosition(v); v.y += 1.55
      v.project(camera)
      const hidden = v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1
      el.style.opacity = hidden ? '0' : '1'
      el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`
    }
  })
  return null
}

/** Click on the ground (not a drag) → walk there. */
function GroundClick({ input, scene }) {
  const { camera, gl } = useThree()
  useEffect(() => {
    const el = gl.domElement
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    const gestures = viewGestures(input.current, (e) => {
        if (input.current.aerial) return
        const r = el.getBoundingClientRect()
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(ndc, camera)
        const c=input.current
        if (c.life) { if(c.life.kind!=='talk') c.leaveLife(); return }
        const item=pickFixture(ray.ray.origin,ray.ray.direction,scene,c.fixtures??[])
        if (item && el.dataset.sceneReady==='ready') { c.startLife(item); return }
        const spot = pickActivity(ray.ray.origin, ray.ray.direction, scene)
        if (spot && input.current.approachSpot && el.dataset.sceneReady === 'ready') {
          input.current.approachSpot(spot)
          return
        }
        input.current.directAction = null
        input.current.target = pickWalkSurface(ray.ray.origin, ray.ray.direction, scene)
    })
    const onDown = (e) => { if (gestures.down(e)) { input.current.aerial?.onManual?.(); el.setPointerCapture?.(e.pointerId); e.preventDefault() } }
    const onWheel = (e) => { input.current.aerial?.onManual?.(); gestures.wheel(e); e.preventDefault() }
    const cancel = () => gestures.cancel(), release = (e) => gestures.cancel(e.pointerId), context = (e) => e.preventDefault()
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', gestures.move); el.addEventListener('pointerup', gestures.up); el.addEventListener('pointercancel', release); el.addEventListener('lostpointercapture', release); el.addEventListener('wheel', onWheel, { passive: false }); el.addEventListener('contextmenu', context)
    window.addEventListener('blur', cancel)
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', gestures.move); el.removeEventListener('pointerup', gestures.up); el.removeEventListener('pointercancel', release); el.removeEventListener('lostpointercapture', release); el.removeEventListener('wheel', onWheel); el.removeEventListener('contextmenu', context); window.removeEventListener('blur', cancel) }
  }, [camera, gl, input, scene])
  return null
}

/** In development, the renderer's load (draw calls, triangles, frame time) on the canvas element, for profiling. */
function PerfProbe({ selfPos, roof, objects, effects, motion, input }) {
  const { gl, camera } = useThree()
  const rendered = useThree((state) => state.scene)
  const acc = useRef({ t: 0, n: 0, tags: 0, total: 0, serial: 0 })
  useEffect(() => { gl.info.autoReset = false }, [gl])
  useFrame((_, dt) => {
    const p = selfPos.current
    const a = acc.current
    a.total += 1
    a.tags += dt
    if (a.tags >= (input.current.aerial ? 0.2 : 0.1)) {
      a.tags = 0
      Object.assign(gl.domElement.dataset, { walkX: p.x.toFixed(3), walkY: p.y.toFixed(3), walkZ: p.z.toFixed(3), room: roof.current ?? '', selfPose: objects.current.get('self')?.userData.pose ?? 'idle', effects: effects.length, motion: motion ? 'on' : 'off', cameraX: camera.position.x.toFixed(3), cameraY: camera.position.y.toFixed(3), cameraZ: camera.position.z.toFixed(3), cameraDistance: Math.hypot(camera.position.x - p.x, camera.position.y - p.y - 1.15, camera.position.z - p.z).toFixed(3), frames: a.total })
      Object.assign(gl.domElement.dataset, { cameraFov: camera.fov.toFixed(2), gaitPhase: objects.current.get('self')?.userData.gaitPhase ?? 0, strideWeight: objects.current.get('self')?.userData.strideWeight ?? 0 })
      Object.assign(gl.domElement.dataset, { avatarY: objects.current.get('self')?.position.y ?? p.y, moveSpeed: input.current.environment?.speed ?? 0, moveRise: objects.current.get('self')?.userData.rise ?? 0, airborne: objects.current.get('self')?.userData.airborne ? 'true' : 'false', cameraFocusY: input.current.camera?.focusY ?? p.y + 1.15 })
      Object.assign(gl.domElement.dataset,{footPlants:objects.current.get('self')?.userData.footPlants??0,footError:objects.current.get('self')?.userData.footError??0})
      Object.assign(gl.domElement.dataset,{avatarHeading:objects.current.get('self')?.rotation.y??0,turnRate:objects.current.get('self')?.userData.turnRate??0})
      Object.assign(gl.domElement.dataset,{footTransition:objects.current.get('self')?.userData.footTransition??'grounded',restSteps:objects.current.get('self')?.userData.restSteps??0})
      Object.assign(gl.domElement.dataset,{runBlend:objects.current.get('self')?.userData.runBlend??0,bodyRoll:objects.current.get('self')?.userData.bodyRoll??0})
      Object.assign(gl.domElement.dataset,{cameraOrbitYaw:input.current.camera?.yaw??0,cameraYawRate:input.current.camera?.yawRate??0,cameraPitchRate:input.current.camera?.pitchRate??0,cameraLag:input.current.camera?.lag??0,cameraRoll:Math.asin(Math.max(-1,Math.min(1,camera.matrixWorld.elements[1])))})
      Object.assign(gl.domElement.dataset, { routeSpot: input.current.guide?.spotId ?? '', routePoints: input.current.guide?.path?.length ?? 0, routeStatus: input.current.guide?.status ?? '' })
      Object.assign(gl.domElement.dataset, { travelStatus: input.current.travel?.status ?? '', travelMode: input.current.travel?.mode ?? '', tourStop: input.current.travel?.stopIndex ?? 0 })
    }
    const frame = input.current.renderFrame
    const renderedFrames = (frame?.serial ?? 0) - a.serial
    a.serial = frame?.serial ?? 0
    a.t += dt; a.n += Math.max(0, renderedFrames)
    if (a.t > 1) {
      const r = gl.info.render
      let fleetBatches = 0, fleetParts = 0, warmBatches = 0
      if (!input.current.aerial) rendered.traverse((object) => { if (object.userData.fleet) { fleetBatches++; fleetParts += object.count }; if (object.userData.warmHit) warmBatches++ })
      Object.assign(gl.domElement.dataset, { calls: Math.round(r.calls / Math.max(1, a.n)), tris: Math.round(r.triangles / Math.max(1, a.n)), fps: Math.round(a.n / a.t), geos: gl.info.memory.geometries, textures: gl.info.memory.textures, progs: gl.info.programs?.length ?? 0 })
      Object.assign(gl.domElement.dataset, { renderFrames: frame?.serial ?? 0 })
      if (!input.current.aerial) Object.assign(gl.domElement.dataset, { fleetBatches, fleetParts, warmBatches })
      a.t = 0; a.n = 0
      gl.info.reset()
    }
  })
  return null
}

function FrameBudget({ input, adaptive, onQuality, low, onDpr, constrained, sceneKey, history }) {
  const { setFrameloop, gl, clock } = useThree()
  const samples = useRef({})
  const renderedFrame = useRef({})
  const resolution = useRef({ scale: constrained ? 0.85 : 1, samples: {} })
  useLayoutEffect(() => {
    const base = constrained ? 0.85 : 1
    const scale = low ? history.read(sceneKey, resolution.current.scale) : base
    resolution.current = { scale, samples: {} }; onDpr(scale)
  }, [low, onDpr, constrained, sceneKey, history])
  useEffect(() => {
    let elapsed = clock.elapsedTime, initialized = false
    const visibility = () => {
      if (initialized || document.hidden) resetWalkInput(input.current)
      initialized = true; samples.current = {}
      resolution.current.samples = {}
      gl.domElement.dataset.rendering = document.hidden ? 'paused' : 'active'
      if (document.hidden) elapsed = clock.elapsedTime
      setFrameloop(document.hidden ? 'never' : 'always')
      if (!document.hidden) clock.elapsedTime = elapsed
    }
    document.addEventListener('visibilitychange', visibility)
    visibility()
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [input, setFrameloop, gl, clock])
  useEffect(() => { gl.domElement.dataset.quality = low ? 'smooth' : 'sharp' }, [gl, low])
  useFrame(() => {
    if (document.hidden || gl.domElement.dataset.sceneReady !== 'ready') { samples.current = {}; resolution.current.samples = {}; return }
    const dt = sampleWalkFrame(renderedFrame.current, input.current.renderFrame)
    if (dt == null) return
    const aerial = Boolean(input.current.aerial)
    if (resolution.current.aerial !== aerial) {
      resolution.current.aerial = aerial
      resolution.current.samples = {}
      samples.current = {}
    }
    if (low) {
      const nextScale = sampleRenderScale(resolution.current.samples, dt, resolution.current.scale, aerial)
      if (nextScale != null) { resolution.current.scale = nextScale; history.record(sceneKey, nextScale); onDpr(nextScale) }
    }
    if (!adaptive) return
    const next = sampleQuality(samples.current, dt)
    if (next && !((constrained || aerial) && next === 'sharp')) onQuality(next === 'smooth')
  })
  return null
}

/**
 * The walkable scene. `input` is a ref the page shares: { keys, yaw, pitch,
 * distance, target }. Tags (name, bubble) are DOM elements the page renders;
 * the scene only moves them.
 */
// A machine that could not keep up once is started on the light settings next time.
const LOW_KEY = 'foodtrip.3d.low'
const startsLow = () => { try { return localStorage.getItem(LOW_KEY) === '1' || window.matchMedia('(pointer: coarse)').matches || constrainedWalkDevice(navigator) } catch { return false } }

function CanvasBinding({ onCanvas }) {
  const { gl, scene, camera } = useThree()
  useLayoutEffect(() => { onCanvas?.(gl.domElement, () => { gl.render(scene, camera); return gl.domElement.toDataURL('image/png') }) }, [gl, scene, camera, onCanvas])
  return null
}

/** One empty commit lets outgoing effects/assets release before the next world
 * is built. The Canvas and its environment stay mounted throughout. */
function SceneSwitch(props) {
  const {landmark,scene,detachRetiredPayloads}=props
  const [mountedId, setMountedId] = useState(props.landmark.id)
  const gl = useThree(state => state.gl), camera = useThree(state => state.camera)
  useEffect(() => {
    if (mountedId === landmark.id) return
    sceneAssets.flushUnused()
    detachRetiredPayloads(gl)
    gl.renderLists.dispose(); gl.info.reset()
    const spawn = spawnOf(scene)
    camera.position.set(spawn.x, spawn.y + 6, spawn.z + 9)
    camera.lookAt(0, 0, 0)
    setMountedId(landmark.id)
  }, [mountedId, landmark.id, scene, detachRetiredPayloads, gl, camera])
  return mountedId === props.landmark.id ? <MemoSceneContents key={mountedId} {...props} /> : null
}

// Build once on first orbit. The scene disposal pass owns the geometry/material.
function AerialBackdrop({id, radius, input, lighting, motion, low, weather, period}) {
  const layer = useRef(null), water=useRef(null)
  const surfaceMaterial=useMemo(aerialMaterial,[])
  const river=useMemo(()=>walkingWater(id),[id])
  // Apply the same level of detail to moving and static objects before drawing.
  useFrame(({camera}) => {
    const view = input.current.aerial
    const zoom = view?.view?.distance ?? view?.distance
    camera.userData.distantOrbit = !!view && low && zoom > (camera.userData.distantOrbit ? 5.2 : 5.8)
  }, -3)
  useFrame((_, dt) => {
    const group = layer.current
    if (!group) return
    group.visible = Boolean(input.current.aerial)
    if (water.current) water.current.visible=!group.visible
    if (!group.visible && !river) return
    if (group.visible && !group.children.length) {
      const {scenery, surface} = aerialSurfaces(id, shadow => aerialScenery(id, radius, shadow))
      const details = new THREE.Mesh(scenery, new THREE.MeshLambertMaterial({
        vertexColors: true, side: THREE.DoubleSide,
      }))
      const patches = new THREE.Mesh(surface, surfaceMaterial)
      patches.renderOrder = -1
      group.add(details, patches)
    }
    const sky = lighting.current
    if (!sky) return
    const u = surfaceMaterial.uniforms
    const k = motion && group.userData.lit ? 1 - Math.exp(-Math.min(dt, 0.1) * 2.2) : 1
    group.userData.lit = true
    u.sunDir.value.copy(sky.direction).normalize()
    u.sunTint.value.copy(sky.sun)
    u.sky.value.copy(sky.top)
    if (motion) u.phase.value += Math.min(dt, 0.1) * (weather === 'rain' ? 1.6 : 0.84)
    const night = period === 'night'
    const strength = weather === 'rain' ? 0.38 : weather === 'mist' ? 0.6 : 1
    u.power.value += ((night ? 0.16 : period === 'sunset' ? 0.72 : 1) * (0.48 + strength * 0.52) - u.power.value) * k
    u.shade.value += ((low ? 0.41 : 0.23) * strength * (night ? 0.64 : 1) - u.shade.value) * k
    u.rain.value += (Number(weather === 'rain') - u.rain.value) * k
    u.night.value += ((night ? 1 : period === 'sunset' ? 0.45 : 0) - u.night.value) * k
  })
  return <>
    {river && <mesh ref={water} geometry={river} material={surfaceMaterial} renderOrder={-1}/>}
    <group ref={layer} visible={false} />
  </>
}

function SceneContents({ landmark, scene, dark: themeDark, period = 'auto', weather = 'clear', low, motion, input, selfColor, selfKey, peers, positions, effects, onMove, onNear, nearSpotId, tagRefs, objectRefs, onReady, retireMaterials, frameSubmitted, registerDisposal }) {
  useSceneAssets()
  const world = useRef(null), lighting = useRef(null)
  const gl = useThree(state => state.gl), rendered = useThree(state => state.scene), clock = useThree(state => state.clock)
  const detailQueue=useMemo(()=>createWalkDetailQueue({
    ready:()=>!document.hidden&&gl.domElement.dataset.sceneReady==='ready',
    busy:()=>{
      const c = input.current
      return Boolean(c.target || c.travel?.status === 'walking' || c.lookActive || c.lookUntil > performance.now() ||
        Object.values(c.keys ?? {}).some(Boolean) || Math.hypot(c.stick?.x ?? 0, c.stick?.y ?? 0) > .05)
    },
  }),[gl,input])
  useEffect(()=>()=>detailQueue.reset(),[detailQueue])
  const resolved = resolvePeriod(period, themeDark), dark = resolved === 'night'
  const spawn = useMemo(() => spawnOf(scene), [scene])
  const selfPos = useRef(spawn)
  const roof = useRef(null)
  const register = useMemo(() => (key, obj) => { if (obj) objectRefs.current.set(key, obj); else objectRefs.current.delete(key) }, [objectRefs])
  useLayoutEffect(() => {
    const root = world.current
    clock.start()
    gl.domElement.dataset.placeId = landmark.id; gl.domElement.dataset.sceneReady = 'loading'
    let released = false
    const release = () => {
      if (released) return
      released = true
      disposeWalkScene(root, [rendered.environment, rendered.background], retireMaterials)
      for (const key of ['placeId', 'sceneReady', 'selfPose', 'frames', 'walkX', 'walkY', 'walkZ', 'travelStatus', 'geos', 'textures', 'progs', 'calls', 'tris', 'fps', 'warmBatches', 'fleetBatches', 'fleetParts', 'renderFrames', 'cameraFov', 'gaitPhase', 'strideWeight', 'avatarY', 'moveSpeed', 'moveRise', 'airborne', 'cameraFocusY','footPlants','footError','avatarHeading','turnRate','footTransition','restSteps','runBlend','bodyRoll','cameraOrbitYaw','cameraYawRate','cameraPitchRate','cameraLag','cameraRoll']) delete gl.domElement.dataset[key]
    }
    const unregister = registerDisposal?.(release)
    return () => { release(); unregister?.() }
  }, [landmark.id, gl, rendered, clock, retireMaterials, registerDisposal])
  return (
    <group ref={world} dispose={null}>
      <WalkAtmosphere id={landmark.id} lighting={lighting} period={resolved} weather={weather} scene={scene} selfPos={selfPos} low={low} motion={motion} input={input} />
      <WalkMeadow id={landmark.id} low={low} motion={motion} period={resolved} weather={weather}/>
      <AerialBackdrop lighting={lighting} id={landmark.id} radius={scene.radius} period={resolved} weather={weather} input={input} motion={motion} low={low} />
      <WalkDetailQueueContext.Provider value={low?detailQueue:null}>
      <SurfaceDetailContext.Provider value={!low}>
      <RoofContext.Provider value={roof}>
        <Suspense fallback={null}>
          <SceneCacheContext.Provider value={`${landmark.id}/${dark}/${motion}/${low}`}>
          <StaticBatch key={`${landmark.id}-${dark}-${motion}`} detail={!low} cacheKey="grounds" cacheOrigin={spawn}>
            {low ? <StaticBatch own scenery cacheKey={landmark.id==='chua-cau'?'surroundings-roofs-v4':'surroundings'} cacheOrigin={spawn}><SceneryDetailContext.Provider value={false}><MemoSurroundings id={landmark.id} scene={scene} dark={dark} motion={motion} /></SceneryDetailContext.Provider></StaticBatch>
              : <MemoSurroundings id={landmark.id} scene={scene} dark={dark} motion={motion} />}
            <MemoGrounds scene={scene} dark={dark} />
            <MemoWalkable id={landmark.id} dark={dark} motion={motion} />
            <MemoWalkGarden id={landmark.id} dark={dark} />
          </StaticBatch>
          </SceneCacheContext.Provider>
          {scene.spots.map((s) => <Spot key={s.id} spot={s} near={nearSpotId === s.id} motion={motion} effects={effects} input={input} />)}
          <LivingProps scene={scene} id={landmark.id} input={input} motion={motion}/>
          <WalkRouteTrail input={input} />
          {effects.map((e) => <Effect key={e.id} objects={objectRefs} actorKey={e.actor === selfKey ? 'self' : e.actor} effect={e} scene={scene} motion={motion} />)}
          <Self scene={scene} input={input} color={selfColor} onMove={onMove} onNear={onNear} register={register} motion={motion} selfPos={selfPos} roof={roof} action={actorActivity(effects, selfKey)} />
          {peers.map((p) => <Peer key={p.key} peer={p} positions={positions} register={register} spawn={spawn} motion={motion} action={actorActivity(effects, p.key)} />)}
        </Suspense>
      </RoofContext.Provider>
      </SurfaceDetailContext.Provider>
      </WalkDetailQueueContext.Provider>
      <GroundClick input={input} scene={scene} />
      <TagProjector input={input} objects={objectRefs} tags={tagRefs} />
      {import.meta.env.DEV && <PerfProbe selfPos={selfPos} roof={roof} objects={objectRefs} effects={effects} motion={motion} input={input} />}
      <WalkFirstFrame world={world} id={landmark.id} input={input} onReady={onReady} frameSubmitted={frameSubmitted} />
    </group>
  )
}

// DPR, viewport and presence updates must not rebuild the static architecture.
// Context and actual scene/environment props still update these boundaries.
const MemoSceneContents = memo(SceneContents), MemoSceneSwitch = memo(SceneSwitch)
const MemoSurroundings = memo(Surroundings), MemoGrounds = memo(Grounds)
const MemoWalkable = memo(Walkable), MemoWalkGarden = memo(WalkGarden)

function PlaceScene(props) {
  const releaseWorld = useRef(null)
  const retirement = useMemo(() => createWalkMaterialRetirement({ canHold: () => !document.hidden }), [])
  const retireMaterials = useMemo(() => retirement.retire, [retirement])
  const detachRetiredPayloads=useMemo(()=>retirement.detachPayloads,[retirement])
  const frameSubmitted = useMemo(() => retirement.flush, [retirement])
  const registerDisposal = useMemo(() => (release) => {
    releaseWorld.current = release
    return () => { if (releaseWorld.current === release) releaseWorld.current = null }
  }, [])
  useLayoutEffect(() => {
    retirement.open()
    return () => {
      releaseWorld.current?.()
      retirement.close(); disposeCharacterMaterials()
    }
  }, [retirement])
  useEffect(() => {
    const hidden = () => { if (document.hidden) retirement.flush() }
    document.addEventListener('visibilitychange', hidden)
    return () => document.removeEventListener('visibilitychange', hidden)
  }, [retirement])
  const { landmark, scene, dark: themeDark, period = 'auto', weather = 'clear', quality = 'auto', input, onCanvas } = props
  const resolved = resolvePeriod(period, themeDark), spawn = spawnOf(scene)
  const [initialCamera] = useState(() => ({ position: [spawn.x, spawn.y + 6, spawn.z + 9], fov: 50, near: 0.1, far: 400 }))
  // Smooth mode reduces resolution under load and omits the extra sun shadow pass.
  const [autoLow, setAutoLow] = useState(startsLow)
  const [constrained] = useState(() => constrainedWalkDevice(navigator))
  const [renderHistory] = useState(createWalkRenderHistory)
  const sceneKey = `${landmark.id}/${resolved}/${weather}`
  const [renderDpr, setRenderDpr] = useState(() => quality === 'sharp' ? constrained ? .85 : 1 : renderHistory.read(sceneKey, constrained ? 0.85 : 1))
  const low = quality === 'smooth' || (quality !== 'sharp' && autoLow)
  const adapt = (nextLow) => {
    setAutoLow(nextLow)
    try { if (nextLow) localStorage.setItem(LOW_KEY, '1'); else localStorage.removeItem(LOW_KEY) } catch { /* private mode */ }
  }
  return (
    <Canvas shadows="percentage" dpr={low ? renderDpr : [1, 1.5]} camera={initialCamera} gl={{ antialias: !startsLow(), preserveDrawingBuffer: false, powerPreference: 'high-performance' }}
      aria-label={landmark.name.vi}>
      <CanvasBinding onCanvas={onCanvas} />
      <FrameBudget input={input} adaptive={quality === 'auto'} onQuality={adapt} low={low} onDpr={setRenderDpr} constrained={constrained} sceneKey={sceneKey} history={renderHistory} />
      <WalkEnvironmentMap period={resolved} weather={weather} />
      <MemoSceneSwitch {...props} low={low} retireMaterials={retireMaterials} detachRetiredPayloads={detachRetiredPayloads} frameSubmitted={frameSubmitted} registerDisposal={registerDisposal} />
    </Canvas>
  )
}

export default memo(PlaceScene)
