import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { advanceGait, characterPose } from '../../lib/walkAnimation.js'

const BALL = new THREE.SphereGeometry(1, 12, 10)
const LIMB = new THREE.CapsuleGeometry(1, 1, 3, 8)
const BOX = new THREE.BoxGeometry(1, 1, 1)
const MATERIALS = new Map()
function material(color) {
  if (!MATERIALS.has(color)) MATERIALS.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.86 }))
  return MATERIALS.get(color)
}
function Part({ at, size, color, geometry = LIMB }) {
  return <mesh geometry={geometry} position={at} scale={size} material={material(color)} castShadow />
}

/** One articulated rig for visitors, peers and locals; root feet stay on y=0. */
export default function CharacterRig({ color = '#3d6bd1', look = 'visitor', hat = 'nonla', objectRef, movementRef, action, motion = true, animated = true, detailed = true, seated = false }) {
  const root = useRef(null), body = useRef(null), head = useRef(null)
  const leftArm = useRef(null), rightArm = useRef(null), leftElbow = useRef(null), rightElbow = useRef(null)
  const leftLeg = useRef(null), rightLeg = useRef(null), leftKnee = useRef(null), rightKnee = useRef(null)
  const props = useRef({})
  const gait = useRef({ phase: 0, speed: 0, weight: 0 })
  const phaseOffset = [...`${look}${color}`].reduce((sum, char) => sum + char.charCodeAt(0), 0) * 0.1
  const cloth = look === 'monk' ? '#b47b45' : look === 'hmong' ? '#34445f' : look === 'guard' ? '#a9503d' : color
  const skin = '#dfb592', trousers = look === 'monk' ? '#8e6446' : '#3c4545'
  useFrame(({ clock }, dt) => {
    if (!animated || !root.current || root.current.parent?.visible === false) return
    const m = movementRef?.current ?? { distance: 0, speed: 0 }
    advanceGait(gait.current, m.distance, m.speed, Math.min(dt, 0.1), motion)
    const age = action ? (performance.now() - action.born) / 1000 : Infinity
    const pose = characterPose(gait.current, action?.kind, age, motion, clock.elapsedTime + phaseOffset)
    if (look === 'vendor' && !pose.active) { pose.leftArm = pose.rightArm = -0.5; pose.leftElbow = pose.rightElbow = -0.5 }
    body.current.position.y = pose.bob; body.current.rotation.x = pose.lean
    head.current.rotation.x = pose.head
    leftArm.current.rotation.set(pose.leftArm, 0, pose.leftSpread)
    rightArm.current.rotation.set(pose.rightArm, 0, pose.rightSpread)
    leftElbow.current.rotation.x = pose.leftElbow; rightElbow.current.rotation.x = pose.rightElbow
    leftLeg.current.rotation.x = pose.leftLeg; rightLeg.current.rotation.x = pose.rightLeg
    leftKnee.current.rotation.x = pose.leftKnee; rightKnee.current.rotation.x = pose.rightKnee
    for (const [kind, group] of Object.entries(props.current)) if (group) group.visible = pose.active === kind.split(':')[0] && (kind !== 'lantern' || age < (motion ? 0.8 : 0.2))
    root.current.userData.pose = pose.active ?? (m.speed > 5 ? 'run' : m.speed > 0.05 ? 'walk' : 'idle')
  })
  const propRef = (kind) => (el) => { props.current[kind] = el }
  const robe = ['monk', 'aodai', 'cham'].includes(look)
  const conical = hat === 'nonla' && !['monk', 'guard', 'hmong', 'cham'].includes(look)
  return <group ref={(el) => { root.current = el; if (objectRef) objectRef.current = el }} userData={animated ? { dynamic: true } : undefined} scale={look === 'child' ? 0.68 : 1}>
    <group ref={body} rotation={[seated ? 0.16 : 0, 0, 0]}>
      <Part at={[0, 0.78, 0]} size={[robe ? 0.17 : 0.19, 0.15, 0.135]} color={cloth} />
      <Part at={[0, 0.54, 0]} size={[0.17, 0.065, 0.13]} color={trousers} />
      {robe && <mesh position={[0, 0.56, 0]} material={material(cloth)} castShadow><cylinderGeometry args={[0.15, 0.22, 0.46, 12]} /></mesh>}
      {[-1, 1].map((s) => <group key={s}>
        <group ref={s < 0 ? leftLeg : rightLeg} position={[s * (seated ? 0.17 : 0.095), 0.5, 0]} rotation={[seated ? -1.2 : 0, 0, 0]}>
          <Part at={[0, -0.11, 0]} size={[0.06, 0.09, 0.06]} color={trousers} />
          <group ref={s < 0 ? leftKnee : rightKnee} position={[0, -0.22, 0]} rotation={[seated ? 1.35 : 0, 0, 0]}>
            <Part at={[0, -0.1, 0]} size={[0.05, 0.085, 0.05]} color={trousers} />
            <Part at={[0, -0.235, 0.055]} size={[0.075, 0.045, 0.115]} color="#4a3c32" geometry={BALL} />
          </group>
        </group>
        <group ref={s < 0 ? leftArm : rightArm} position={[s * 0.235, 0.92, 0]} rotation={[seated ? -0.8 : 0, 0, 0]}>
          <Part at={[0, -0.105, 0]} size={[0.065, 0.085, 0.06]} color={cloth} />
          <group ref={s < 0 ? leftElbow : rightElbow} position={[0, -0.22, 0]} rotation={[seated ? -0.4 : 0, 0, 0]}>
            <Part at={[0, -0.09, 0]} size={[0.042, 0.075, 0.042]} color={skin} />
            <Part at={[0, -0.205, 0]} size={[0.045, 0.055, 0.035]} color={skin} geometry={BALL} />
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
        {[-1, 1].map((s) => <Part key={s} at={[s * 0.046, 0.017, 0.125]} size={[0.012, 0.014, 0.008]} color="#352b26" geometry={BALL} />)}
        {detailed && <Part at={[0, -0.008, 0.135]} size={[0.018, 0.025, 0.025]} color={skin} geometry={BALL} />}
        {conical ? <group position={[0, 0.2, 0]}>
          <mesh material={material('#d7c38c')} castShadow><coneGeometry args={[0.3, 0.14, detailed ? 24 : 12]} /></mesh>
          {detailed && <mesh position={[0, -0.067, 0]} rotation={[Math.PI / 2, 0, 0]} material={material('#a78c55')}><torusGeometry args={[0.295, 0.007, 4, 24]} /></mesh>}
        </group> : look !== 'monk' && <Part at={[0, 0.07, -0.015]} size={[0.145, 0.105, 0.14]} color={look === 'guard' ? '#c7a256' : look === 'hmong' ? '#965a74' : hat === 'helmet' ? cloth : '#39322c'} geometry={BALL} />}
      </group>
      {detailed && look === 'visitor' && <>
        <Part at={[0, 0.78, -0.17]} size={[0.24, 0.28, 0.12]} color="#8a795c" geometry={BOX} />
        {[-1, 1].map((s) => <Part key={s} at={[s * 0.11, 0.8, 0.139]} size={[0.025, 0.29, 0.018]} color="#d1c3a0" geometry={BOX} />)}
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
        <group ref={propRef('lantern')} visible={false} position={[0, 0.6, 0.3]}>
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
