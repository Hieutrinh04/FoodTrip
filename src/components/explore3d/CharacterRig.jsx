import { LANTERN_RELEASE } from '../../lib/walkAnimation.js'
import { useContext, useRef, useLayoutEffect } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { advanceGait, characterPose, gestureKind } from '../../lib/walkAnimation.js'
import StaticBatch from './StaticBatch.jsx'
import { SurfaceDetailContext } from './SurfaceDetailContext.js'
import { characterMaterial as material } from '../../lib/characterMaterials.js'
import { createWalkFoot, createWalkRest, resetWalkRest, solveWalkLeg, updateWalkFoot, updateWalkRest } from '../../lib/walkFooting.js'

const BALL = new THREE.SphereGeometry(1, 12, 10)
const LIMB = new THREE.CapsuleGeometry(1, 1, 3, 8)
const LIGHT_BALL = new THREE.SphereGeometry(1, 8, 6)
const LIGHT_LIMB = new THREE.CapsuleGeometry(1, 1, 2, 6)
const BOX = new THREE.BoxGeometry(1, 1, 1)
function footRig() {
  return { feet:[createWalkFoot(),createWalkFoot()], rest:createWalkRest(), point:new THREE.Vector3(), hip:new THREE.Vector3(), local:new THREE.Vector3(), normal:new THREE.Vector3(), up:new THREE.Vector3(0,1,0), inverse:new THREE.Matrix4(), desired:new THREE.Quaternion(), parentQ:new THREE.Quaternion(), solution:{}, lastX:NaN,lastZ:NaN,world:null }
}
function Part({ at, size, color, geometry = LIMB }) {
  const detail = useContext(SurfaceDetailContext)
  const shape = detail ? geometry : geometry === LIMB ? LIGHT_LIMB : geometry === BALL ? LIGHT_BALL : geometry
  return <mesh geometry={shape} position={at} scale={size} material={material(color)} castShadow />
}

/** One articulated rig for visitors, peers and locals; root feet stay on y=0. */
export default function CharacterRig({ color = '#3d6bd1', look = 'visitor', hat = 'nonla', objectRef, movementRef, action, motion = true, animated = true, detailed = true, seated = false }) {
  const silhouette = useRef(null)
  const root = useRef(null), body = useRef(null), head = useRef(null)
  const leftArm = useRef(null), rightArm = useRef(null), leftElbow = useRef(null), rightElbow = useRef(null)
  const leftLeg = useRef(null), rightLeg = useRef(null), leftKnee = useRef(null), rightKnee = useRef(null)
  const leftFoot = useRef(null), rightFoot = useRef(null)
  const leftWrist = useRef(null), rightWrist = useRef(null), eyes = useRef(null)
  const oars=useRef({})
  const props = useRef({})
  const blended = useRef(null)
  const gesture = useRef({})
  const gait = useRef({ phase: 0, speed: 0, weight: 0 })
  // A hidden rig may still contain dozens of bones. Three updates their
  // transforms even when a different level of detail is being rendered.
  useLayoutEffect(() => {
    if (!animated) return
    const group = body.current
    const update = group.updateMatrixWorld
    group.updateMatrixWorld = function(force) {
      if (this.visible && this.parent?.parent?.visible !== false) update.call(this,force)
    }
    return () => { group.updateMatrixWorld = update }
  }, [animated])
  const grounding = useRef(null)
  const phaseOffset = [...`${look}${color}`].reduce((sum, char) => sum + char.charCodeAt(0), 0) * 0.1
  const cloth = look === 'monk' ? '#b47b45' : look === 'hmong' ? '#34445f' : look === 'guard' ? '#a9503d' : color
  const skin = '#dfb592', trousers = look === 'monk' ? '#8e6446' : '#3c4545'
  useFrame(({ clock, camera }, dt) => {
    if (!animated || !root.current || root.current.parent?.visible === false) return
    const m = movementRef?.current ?? { distance: 0, speed: 0 }
    // The avatar occupies just a few pixels in the wide orbit. Keep the
    // original rig mounted for instant zoom-in, including active interactions.
    if (silhouette.current) {
      const distant = Boolean(camera.userData.distantOrbit && !action && !m.life)
      silhouette.current.visible = distant
      body.current.visible = !distant
      if (distant) return
    }
    advanceGait(gait.current, m.airborne ? 0 : m.distance, m.airborne ? 0 : m.speed, Math.min(dt, 0.1), motion, m.strideLength,m.turn)
    const age = action ? (performance.now() - action.born) / 1000 : Infinity
    const kind = gestureKind(gesture.current, action, age, m.speed)
    const target = characterPose(gait.current, kind, age, motion, clock.elapsedTime + phaseOffset, m)
    if (!blended.current) blended.current = { ...target }
    const pose = blended.current, ease = motion ? 1 - Math.exp(-Math.min(dt, 0.1) * 24) : 1
    for (const key of Object.keys(target)) {
      if (key === 'active' || key === 'blink') pose[key] = target[key]
      else pose[key] += (target[key] - pose[key]) * ease
    }
    if (look === 'vendor' && !pose.active) { pose.leftArm = pose.rightArm = -0.5; pose.leftElbow = pose.rightElbow = -0.5 }
    body.current.position.y = pose.bob - pose.crouch; body.current.rotation.set(pose.lean, pose.twist, pose.roll)
    head.current.rotation.set(pose.head, pose.headYaw - pose.twist * 0.4, -pose.roll * 0.4)
    if (eyes.current) eyes.current.scale.y = pose.blink
    leftArm.current.rotation.set(pose.leftArm, 0, pose.leftSpread)
    rightArm.current.rotation.set(pose.rightArm, 0, pose.rightSpread)
    leftElbow.current.rotation.x = pose.leftElbow; rightElbow.current.rotation.x = pose.rightElbow
    leftLeg.current.rotation.x = pose.leftLeg; rightLeg.current.rotation.x = pose.rightLeg
    leftKnee.current.rotation.x = pose.leftKnee; rightKnee.current.rotation.x = pose.rightKnee
    leftFoot.current.rotation.set(pose.leftFoot,0,0); rightFoot.current.rotation.set(pose.rightFoot,0,0)
    leftLeg.current.rotation.z = rightLeg.current.rotation.z = 0
    const life=m.life
    if (life?.kind==='boat' || oars.current[1]?.visible) for (const oar of Object.values(oars.current)) if (oar) {
      oar.visible=life?.kind==='boat' && life.weight>.9
      if (oar.visible) oar.rotation.x=(life.leaving?-1:1)*.56*Math.sin(life.phase*2*Math.PI)
    }
    if (life?.kind==='sit' || life?.kind==='boat') {
      const t=life.weight, row=life.kind==='boat', stroke=Math.sin(life.phase*2*Math.PI)
      body.current.rotation.set(t*(row?.12+.16*stroke:.045),0,0)
      body.current.position.y=0
      for (const [leg,knee,foot,arm,elbow] of [[leftLeg,leftKnee,leftFoot,leftArm,leftElbow],[rightLeg,rightKnee,rightFoot,rightArm,rightElbow]]) {
        leg.current.rotation.x=-1.46*t
        knee.current.rotation.x=1.46*t
        foot.current.rotation.x=0
        arm.current.rotation.set(-t*(row?.94+.41*stroke:.42),0,0)
        elbow.current.rotation.x=-t*(row?.64-.24*stroke:.45)
      }
    } else if (m.world) {
      const rig = grounding.current ??= footRig()
      root.current.updateWorldMatrix(true,false)
      rig.point.setFromMatrixPosition(root.current.matrixWorld)
      rig.point.yaw = Math.atan2(root.current.matrixWorld.elements[8],root.current.matrixWorld.elements[10])
      if(rig.world!==m.world||Math.hypot(rig.point.x-rig.lastX,rig.point.z-rig.lastZ)>1){
        resetWalkRest(rig.rest)
        for(const foot of rig.feet){foot.valid=foot.planted=false;foot.wasStance=false;foot.released=false;foot.wasMoving=false}
      }
      rig.world=m.world;rig.lastX=rig.point.x;rig.lastZ=rig.point.z
      const resting=m.speed<=.05&&!m.airborne
      if(resting)updateWalkRest(rig.rest,rig.feet,m.world,rig.point,dt,motion)
      else resetWalkRest(rig.rest)
      // Give the support leg room to bend instead of stretching the sole off
      // the floor. The existing pelvis/torso motion remains active above it.
      body.current.position.y -= .012 + .03*gait.current.weight
      if(resting&&motion)body.current.position.y-=.025*Math.min(1,Math.abs(m.turn??0)/2)
      body.current.updateWorldMatrix(true,false)
      rig.inverse.copy(body.current.matrixWorld).invert()
      let planted=0,error=0
      for(let i=0;i<2;i++){
        const side=i===0?-1:1, leg=i===0?leftLeg.current:rightLeg.current, knee=i===0?leftKnee.current:rightKnee.current, ankle=i===0?leftFoot.current:rightFoot.current
        rig.hip.set(side*.095,.5,0).applyMatrix4(body.current.matrixWorld)
        const foot=resting?rig.feet[i]:updateWalkFoot(rig.feet[i],m.world,rig.point,rig.hip,gait.current.phase+i*Math.PI,gait.current.weight,m.speed>.05,m.airborne,side,motion,dt,gait.current)
        if(!foot.valid)continue
        rig.local.set(foot.x,foot.y,foot.z).applyMatrix4(rig.inverse)
        const result=solveWalkLeg(rig.local.x-side*.095,rig.local.y-.5,rig.local.z,rig.solution)
        leg.rotation.set(result.hip,0,result.roll,'ZXY');knee.rotation.x=result.knee
        knee.updateWorldMatrix(true,false)
        rig.normal.set(foot.nx,foot.ny,foot.nz)
        rig.desired.setFromUnitVectors(rig.up,rig.normal)
        rig.parentQ.setFromAxisAngle(rig.up,foot.yaw)
        rig.desired.multiply(rig.parentQ)
        knee.getWorldQuaternion(rig.parentQ).invert()
        ankle.quaternion.copy(rig.parentQ).multiply(rig.desired)
        ankle.updateWorldMatrix(true,false)
        rig.local.setFromMatrixPosition(ankle.matrixWorld)
        const drift=rig.local.distanceTo(foot)
        if(foot.planted){error=Math.max(error,drift);if(drift<.015)planted++}
      }
      root.current.userData.footPlants=planted;root.current.userData.footError=error
      root.current.userData.footTransition=rig.rest.active>=0?'settling':'grounded'
      root.current.userData.restSteps=rig.rest.steps??0
    }
    if (life?.kind==='door') {
      const reach=Math.min(1,life.age*2.4)*Math.max(0,Math.min(1,(1.3-life.age)*2))
      rightArm.current.rotation.set(-1.5*reach,0,0)
      rightElbow.current.rotation.x=-.15*reach
      body.current.rotation.x=.08*reach
    }
    if (life?.kind==='talk' || m.speaking) {
      const beat=motion?Math.sin(clock.elapsedTime*6):0
      head.current.rotation.x=.08*beat
      rightArm.current.rotation.x=-.55+.14*beat
      rightElbow.current.rotation.x=-.95+.21*beat
    }
    leftWrist.current.rotation.z = pose.leftWrist; rightWrist.current.rotation.z = pose.rightWrist
    for (const [kind, group] of Object.entries(props.current)) if (group) {
      group.visible = pose.active === kind.split(':')[0] && (kind !== 'lantern' || age < (motion ? LANTERN_RELEASE : 0.2))
      group.scale.setScalar(pose.propScale)
    }
    root.current.userData.pose = life?.kind ?? pose.active ?? (m.airborne ? 'fall' : m.speed > 5 ? 'run' : m.speed > 0.05 ? 'walk' : 'idle')
    root.current.userData.gaitPhase = gait.current.phase; root.current.userData.strideWeight = gait.current.weight
    root.current.userData.runBlend=gait.current.run;root.current.userData.bodyRoll=pose.roll
    root.current.userData.interruptedAction = gesture.current.interrupted ? gesture.current.id : null
  })
  const propRef = (kind) => (el) => { props.current[kind] = el }
  const robe = ['monk', 'aodai', 'cham'].includes(look)
  const conical = hat === 'nonla' && !['monk', 'guard', 'hmong', 'cham'].includes(look)
  return <group ref={(el) => { root.current = el; if (objectRef) objectRef.current = el }} userData={animated ? { dynamic: true } : undefined} scale={look === 'child' ? 0.68 : 1}>
    {animated && detailed && <group ref={silhouette} visible={false}>
      <StaticBatch>
        <Part at={[0,.28,0]} size={[.135,.19,.12]} color={trousers} />
        <Part at={[0,.77,0]} size={[.22,.2,.15]} color={cloth} />
        <Part at={[0,1.2,0]} size={[.16,.18,.16]} geometry={BALL} color={skin} />
        {conical && <mesh position={[0,1.42,0]} material={material('#d7c38c')} castShadow>
          <coneGeometry args={[.3,.14,10]} />
        </mesh>}
      </StaticBatch>
    </group>}
    <group ref={body} rotation={[seated ? 0.16 : 0, 0, 0]}>
      <Part at={[0, 0.78, 0]} size={[robe ? 0.17 : 0.19, 0.15, 0.135]} color={cloth} />
      <Part at={[0, 0.54, 0]} size={[0.17, 0.065, 0.13]} color={trousers} />
      {robe && <mesh position={[0, 0.56, 0]} material={material(cloth)} castShadow><cylinderGeometry args={[0.15, 0.22, 0.46, 12]} /></mesh>}
      {[-1, 1].map((s) => <group key={s}>
        <group ref={s < 0 ? leftLeg : rightLeg} position={[s * (seated ? 0.17 : 0.095), 0.5, 0]} rotation={[seated ? -1.2 : 0, 0, 0]} rotation-order="ZXY">
          <Part at={[0, -0.11, 0]} size={[0.06, 0.09, 0.06]} color={trousers} />
          <group ref={s < 0 ? leftKnee : rightKnee} position={[0, -0.22, 0]} rotation={[seated ? 1.35 : 0, 0, 0]}>
            <Part at={[0, -0.1, 0]} size={[0.05, 0.085, 0.05]} color={trousers} />
            <group ref={s < 0 ? leftFoot : rightFoot} position={[0, -0.235, 0.055]}>
              <Part at={[0, 0, 0]} size={[0.075, 0.045, 0.115]} color="#4a3c32" geometry={BALL} />
            </group>
          </group>
        </group>
        <group ref={s < 0 ? leftArm : rightArm} position={[s * 0.235, 0.92, 0]} rotation={[seated ? -0.8 : 0, 0, 0]}>
          <Part at={[0, -0.105, 0]} size={[0.065, 0.085, 0.06]} color={cloth} />
          <group ref={s < 0 ? leftElbow : rightElbow} position={[0, -0.22, 0]} rotation={[seated ? -0.4 : 0, 0, 0]}>
            <Part at={[0, -0.09, 0]} size={[0.042, 0.075, 0.042]} color={skin} />
            <group ref={s < 0 ? leftWrist : rightWrist} position={[0, -0.205, 0]}>
              {movementRef && look==='visitor' && <group visible={false} ref={el=>{oars.current[s]=el}}>
                <group rotation={[0,s*.71,0]}>
                  <Part at={[s*.68,0,0]} size={[.77,.022,.022]} color="#b38046"/>
                  <Part at={[s*1.5,0,0]} size={[.26,.032,.115]} color="#854427"/>
                </group>
              </group>}
              <StaticBatch>
              <Part at={[0, 0, 0]} size={[0.04, 0.05, 0.028]} color={skin} geometry={BALL} />
              {detailed && <>
                <Part at={[s * 0.036, -0.005, 0.012]} size={[0.014, 0.026, 0.014]} color={skin} />
                {[-1, 0, 1].map((finger) => <Part key={finger} at={[finger * 0.018, -0.04, 0]} size={[0.009, 0.02, 0.01]} color={skin} />)}
              </>}
              </StaticBatch>
            </group>
            {animated && detailed && s > 0 && <group ref={propRef('drum')} visible={false} position={[0, -0.2, 0.08]} rotation={[Math.PI / 3, 0, 0]}>
              <mesh material={material('#a58b61')}><cylinderGeometry args={[0.008, 0.008, 0.24, 6]} /></mesh>
              <Part at={[0, 0.13, 0]} size={[0.025, 0.035, 0.025]} color="#d4c3a0" geometry={BALL} />
            </group>}
            {animated && detailed && s > 0 && <group ref={propRef('food:spoon')} visible={false} position={[0, -0.2, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh position={[0, 0.04, 0]} material={material('#c0c8c6')}><cylinderGeometry args={[0.005, 0.005, 0.12, 6]} /></mesh>
              <Part at={[0, 0.11, 0]} size={[0.018, 0.03, 0.008]} color="#c0c8c6" geometry={BALL} />
            </group>}
          </group>
        </group>
      </group>)}
      <Part at={[0, 1.005, 0]} size={[0.052, 0.035, 0.05]} color={skin} />
      <group ref={head} position={[0, 1.12, 0]}>
        <Part at={[0, 0, 0]} size={[0.14, 0.155, 0.135]} color={skin} geometry={BALL} />
        <group ref={eyes} position={[0, 0.017, 0.125]}>{[-1, 1].map((s) => <Part key={s} at={[s * 0.046, 0, 0]} size={[0.012, 0.014, 0.008]} color="#352b26" geometry={BALL} />)}</group>
        {detailed && <>
          <Part at={[0, -0.008, 0.135]} size={[0.018, 0.025, 0.025]} color={skin} geometry={BALL} />
          <Part at={[0, -0.055, 0.124]} size={[0.028, 0.006, 0.008]} color="#9d6554" geometry={BALL} />
          {[-1, 1].map((s) => <group key={s}>
            <Part at={[s * 0.137, -0.01, 0]} size={[0.019, 0.035, 0.022]} color={skin} geometry={BALL} />
            <Part at={[s * 0.046, 0.05, 0.12]} size={[0.024, 0.005, 0.01]} color="#655044" geometry={BALL} />
          </group>)}
        </>}
        {conical ? <group position={[0, 0.2, 0]}>
          <mesh material={material('#d7c38c')} castShadow><coneGeometry args={[0.3, 0.14, detailed ? 24 : 12]} /></mesh>
          {detailed && <mesh position={[0, -0.067, 0]} rotation={[Math.PI / 2, 0, 0]} material={material('#a78c55')}><torusGeometry args={[0.295, 0.007, 4, 24]} /></mesh>}
        </group> : look !== 'monk' && <Part at={[0, 0.07, -0.015]} size={[0.145, 0.105, 0.14]} color={look === 'guard' ? '#c7a256' : look === 'hmong' ? '#965a74' : hat === 'helmet' ? cloth : '#39322c'} geometry={BALL} />}
      </group>
      {detailed && look === 'visitor' && <>
        <Part at={[0, 0.78, -0.17]} size={[0.24, 0.28, 0.12]} color="#8a795c" geometry={BOX} />
        <Part at={[0, 0.72, -0.242]} size={[0.17, 0.12, 0.035]} color="#70634f" geometry={BOX} />
        <Part at={[0, 0.79, -0.263]} size={[0.06, 0.012, 0.014]} color="#c8b88c" geometry={BOX} />
        {[-1, 1].map((s) => <Part key={s} at={[s * 0.11, 0.8, 0.139]} size={[0.025, 0.29, 0.018]} color="#d1c3a0" geometry={BOX} />)}
      </>}
      {['hmong', 'cham'].includes(look) && <>
        <Part at={[0, 0.91, 0.135]} size={[0.23, 0.025, 0.025]} color="#b89874" geometry={BOX} />
        <Part at={[0, 0.7, 0.135]} size={[0.025, 0.33, 0.025]} color="#9c6b74" geometry={BOX} />
      </>}
      {look === 'hmong' && <Part at={[0, 0.72, -0.2]} size={[0.22, 0.33, 0.18]} color="#9a825b" geometry={BOX} />}
      {look === 'vendor' && <group>
        <Part at={[0, 0.92, 0]} size={[1.05, 0.035, 0.035]} color="#a28c61" geometry={BOX} />
        {[-1, 1].map((s) => <group key={s} position={[s * 0.48, 0.36, 0]}>
          <Part at={[0, 0.28, 0]} size={[0.014, 0.42, 0.014]} color="#9b8c73" geometry={BOX} />
          <mesh material={material('#a88b5d')}><cylinderGeometry args={[0.14, 0.1, 0.18, 10]} /></mesh>
        </group>)}
      </group>}
      {animated && detailed && <>
        <group name="held-lantern" ref={propRef('lantern')} visible={false} position={[0, 0.6, 0.3]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} material={material('#d9a29f')}><circleGeometry args={[0.11, 8]} /></mesh>
          <mesh position={[0, 0.045, 0]}><cylinderGeometry args={[0.045, 0.035, 0.08, 8]} /><meshStandardMaterial color="#e8b775" emissive="#cf8c35" emissiveIntensity={0.6} /></mesh>
        </group>
        <group ref={propRef('incense')} visible={false} position={[0, 0.97, 0.25]}>{[-0.02, 0, 0.02].map((x) => <mesh key={x} position={[x, 0, 0]} material={material('#b17c52')}><cylinderGeometry args={[0.004, 0.004, 0.2, 5]} /></mesh>)}</group>
        <group ref={propRef('flute')} visible={false} position={[0, 1.05, 0.2]}><mesh rotation={[0, 0, Math.PI / 2]} material={material('#bba073')}><cylinderGeometry args={[0.014, 0.014, 0.37, 8]} /></mesh></group>
        <group ref={propRef('food')} visible={false} position={[-0.08, 0.84, 0.24]}><mesh material={material('#dedbd0')}><sphereGeometry args={[0.11, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /></mesh><mesh rotation={[-Math.PI / 2, 0, 0]} material={material('#a27945')}><circleGeometry args={[0.102, 12]} /></mesh></group>
        <group ref={propRef('photo')} visible={false} position={[0, 1.02, 0.24]}><Part at={[0, 0, 0]} size={[0.16, 0.1, 0.065]} color="#414c51" geometry={BOX} /><mesh position={[0, 0, 0.045]} rotation={[Math.PI / 2, 0, 0]} material={material('#263b44')}><cylinderGeometry args={[0.035, 0.035, 0.035, 12]} /></mesh></group>
      </>}
    </group>
  </group>
}
