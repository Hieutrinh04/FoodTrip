/* oxlint-disable react/only-export-components -- reusable architectural details */
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Block, PAL, Painted } from './kit.jsx'

/** An open timber lattice, merged into one mesh rather than dozens of bars. */
export function TimberScreen({ at, width, height, color = PAL.wood, rotation = [0, 0, 0] }) {
  const geometry = useMemo(() => {
    const parts = [], bar = Math.min(width, height) * 0.055
    const box = (w, h, x, y) => parts.push(new THREE.BoxGeometry(w, h, bar).translate(x, y, 0))
    box(width, bar * 1.8, 0, height / 2); box(width, bar * 1.8, 0, -height / 2)
    box(bar * 1.8, height, -width / 2, 0); box(bar * 1.8, height, width / 2, 0)
    for (let i = 1; i < 5; i++) box(bar, height, width * (i / 5 - 0.5), 0)
    for (let i = 1; i < 4; i++) box(width, bar, 0, height * (i / 4 - 0.5))
    const merged = mergeGeometries(parts)
    parts.forEach((g) => g.dispose())
    return merged
  }, [width, height])
  return <mesh geometry={geometry} position={at} rotation={rotation} castShadow receiveShadow><meshStandardMaterial color={color} roughness={0.76} /></mesh>
}

/** A structural member whose endpoints are explicit, useful on sloping stairs. */
export function Beam({ from, to, radius, color = PAL.wood }) {
  const { midpoint, rotation, length } = useMemo(() => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), direction = b.clone().sub(a)
    return { midpoint: a.add(b).multiplyScalar(0.5), length: direction.length(), rotation: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()) }
  }, [from, to])
  return <mesh position={midpoint} quaternion={rotation} castShadow><cylinderGeometry args={[radius, radius, length, 8]} /><meshStandardMaterial color={color} roughness={0.85} /></mesh>
}

/** Trim stays outside the existing clear doorway, preserving its walking width. */
export function DoorSurround({ at, width, height, color = '#744731' }) {
  return <group position={at}>
    {[-1, 1].map((s) => <group key={s}>
      <Block at={[s * (width / 2 + 0.06), 0, 0]} size={[0.1, height, 0.12]} tex="wood" color={color} />
      <Block at={[s * (width / 2 + 0.06), 0.02, 0.015]} size={[0.14, 0.12, 0.15]} tex="stone" color="#b6ab96" />
    </group>)}
    <Block at={[0, height - 0.05, 0]} size={[width + 0.3, 0.13, 0.17]} tex="wood" color={color} />
    <Block at={[0, height + 0.06, 0.03]} size={[width + 0.4, 0.045, 0.19]} color="#b69659" />
  </group>
}

/** Recessed false doors and stepped pilasters on all four faces of a Cham tower. */
export function ChamRelief({ size, height, at = [0, 0, 0] }) {
  return <group position={at}>
    {[0, 1, 2, 3].map((face) => <group key={face} rotation={[0, face * Math.PI / 2, 0]}>
      {[-1, 1].map((s) => <group key={s}>
        <Block size={[size * 0.08, height * 0.43, size * 0.055]} at={[s * size * 0.35, 0, size * 0.5]} tex="brick" rx={0.3} ry={1} color="#c78d66" />
        <Block size={[size * 0.13, height * 0.025, size * 0.09]} at={[s * size * 0.35, height * 0.42, size * 0.5]} color="#8f4c34" />
      </group>)}
      <mesh position={[0, height * 0.32, size * 0.525]} scale={[size * 0.16, height * 0.13, size * 0.055]} castShadow>
        <sphereGeometry args={[1, 8, 8]} /><Painted kind="brick" color="#b9805a" />
      </mesh>
      <Block size={[size * 0.2, height * 0.025, size * 0.075]} at={[0, height * 0.2, size * 0.51]} color={PAL.brickDark} />
    </group>)}
  </group>
}

/** Shared dragon head, facing +x, with an open jaw and curled steel whiskers. */
export function DragonHead() {
  const whiskers = useMemo(() => [-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.09, -0.005, s * 0.045), new THREE.Vector3(0.14, 0.025, s * 0.08),
    new THREE.Vector3(0.18, 0.07, s * 0.085), new THREE.Vector3(0.155, 0.09, s * 0.075),
  ]), 18, 0.004, 6, false)), [])
  const gold = <meshStandardMaterial color={PAL.dragon} metalness={0.32} roughness={0.48} />
  return <group>
    <mesh position={[-0.04, 0.03, 0]} castShadow><sphereGeometry args={[0.075, 18, 14]} />{gold}</mesh>
    <mesh position={[0.07, 0.018, 0]} scale={[1.65, 0.6, 1.1]} castShadow><sphereGeometry args={[0.055, 16, 12]} />{gold}</mesh>
    <mesh position={[0.07, -0.016, 0]} scale={[1.6, 0.12, 0.95]}><sphereGeometry args={[0.05, 14, 8]} /><meshStandardMaterial color="#44351d" /></mesh>
    <mesh position={[0.065, -0.035, 0]} scale={[1.6, 0.3, 1.05]} castShadow><sphereGeometry args={[0.05, 16, 10]} />{gold}</mesh>
    {[-1, 1].map((s) => <group key={s}>
      <mesh position={[-0.08, 0.11, s * 0.04]} rotation={[s * 0.35, 0, 0.75]} castShadow><coneGeometry args={[0.014, 0.12, 8]} />{gold}</mesh>
      <mesh position={[0.01, 0.06, s * 0.055]}><sphereGeometry args={[0.012, 12, 10]} /><meshStandardMaterial color="#35281a" roughness={0.3} /></mesh>
      <mesh position={[0.016, 0.065, s * 0.064]}><sphereGeometry args={[0.003, 8, 6]} /><meshStandardMaterial color="#eee1b4" /></mesh>
      <mesh position={[0, 0.077, s * 0.058]} scale={[1.8, 0.5, 1]}><sphereGeometry args={[0.014, 10, 8]} />{gold}</mesh>
      <mesh geometry={whiskers[s > 0 ? 1 : 0]} castShadow>{gold}</mesh>
      {[0.06, 0.09, 0.12].map((x) => <mesh key={x} position={[x, -0.012, s * 0.039]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.004, 0.012, 4]} /><meshStandardMaterial color="#e6d6a1" /></mesh>)}
    </group>)}
  </group>
}
