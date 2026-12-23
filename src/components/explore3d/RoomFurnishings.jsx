/* oxlint-disable react/only-export-components -- reusable walkable-scene furnishings */
import { useMemo } from 'react'
import * as THREE from 'three'
import { Block, Painted, PAL } from './kit.jsx'
import { Beam } from './ArchitecturalDetails.jsx'

/** Open vessel profiles: actual rims and interiors remain visible from above. */
export function Vessel({ at = [0, 0, 0], scale = 1, basket = false, segments = 20, color = '#eee5d0', textureKind }) {
  const geometry = useMemo(() => {
    const profile = basket
      ? [[0, 0], [0.16, 0], [0.23, 0.08], [0.27, 0.29], [0.265, 0.34], [0.24, 0.34], [0.235, 0.29], [0.19, 0.04], [0, 0.04]]
      : [[0, 0], [0.09, 0], [0.14, 0.08], [0.15, 0.2], [0.08, 0.31], [0.065, 0.4], [0.08, 0.42], [0.065, 0.42], [0.05, 0.39], [0.055, 0.32], [0.12, 0.19], [0.11, 0.06], [0, 0.035]]
    return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments)
  }, [basket, segments])
  return <mesh geometry={geometry} position={at} scale={scale} castShadow receiveShadow><Painted kind={textureKind ?? (basket ? 'woven' : 'ceramic')} color={color} /></mesh>
}

export function GardenBench() {
  return <group>
    {[-1, 1].map((s) => <group key={s}>
      <Block at={[s * 0.65, 0, 0]} size={[0.065, 0.44, 0.48]} color="#424b45" />
      <Block at={[s * 0.76, 0.44, 0]} size={[0.035, 0.22, 0.035]} color="#424b45" />
      <Block at={[s * 0.76, 0.66, 0]} size={[0.1, 0.045, 0.46]} tex="wood" />
    </group>)}
    {[-2, -1, 0, 1, 2].map((i) => <Block key={i} at={[0, 0.42, i * 0.105]} size={[1.7, 0.045, 0.085]} tex="wood" rx={1} ry={0.2} />)}
    {[0.55, 0.68, 0.81].map((y) => <Block key={y} at={[0, y, -0.24]} size={[1.7, 0.095, 0.04]} tex="wood" rx={1} ry={0.2} />)}
  </group>
}

export function PottedPlant() {
  return <group>
    <Vessel basket scale={1.4} textureKind="ceramic" color="#bbc9c6" />
    <mesh position={[0, 0.43, 0]}><cylinderGeometry args={[0.32, 0.32, 0.035, 18]} /><meshStandardMaterial color="#4a4031" roughness={1} /></mesh>
    {[0, 1, 2].map((i) => <group key={i} position={[0, 0.45, 0]} rotation={[0, i * Math.PI * 2 / 3, (i - 1) * 0.15]}>
      <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.012, 0.017, 0.6, 6]} /><meshStandardMaterial color="#6d7050" /></mesh>
      {[0, 1, 2].map((j) => <mesh key={j} position={[j % 2 ? -0.13 : 0.13, 0.23 + j * 0.16, 0]} rotation={[0, j, j % 2 ? -0.8 : 0.8]} scale={[0.09, 0.23, 0.04]} castShadow>
        <sphereGeometry args={[1, 10, 8]} /><meshStandardMaterial color={j % 2 ? '#4a6541' : '#708455'} roughness={0.9} />
      </mesh>)}
    </group>)}
  </group>
}

export function FloorMat({ at, size, color = '#667588' }) {
  return <group position={at}>
    <Block size={[size[0], 0.012, size[1]]} tex="woven" rx={2} ry={2} color={color} />
    {[-1, 1].map((s) => <group key={s}>
      <Block at={[s * (size[0] / 2 - 0.02), 0.013, 0]} size={[0.035, 0.006, size[1]]} color="#baa47d" />
      <Block at={[0, 0.013, s * (size[1] / 2 - 0.02)]} size={[size[0], 0.006, 0.035]} color="#baa47d" />
    </group>)}
  </group>
}

export function Cabinet() {
  return <group>
    <Block at={[0, 0.12, -0.15]} size={[1.18, 1.1, 0.09]} tex="wood" />
    {[-1, 1].map((s) => <Block key={s} at={[s * 0.55, 0, 0]} size={[0.1, 1.3, 0.4]} tex="wood" />)}
    {[0.12, 0.65, 1.2].map((y) => <Block key={y} at={[0, y, 0]} size={[1.2, 0.07, 0.4]} tex="wood" />)}
    {[-0.3, 0.15, 0.38].map((x, i) => <Vessel key={x} at={[x, 0.72, 0]} scale={i ? 0.7 : 0.9} color={i ? '#d9d1b9' : '#b4c4c1'} />)}
    {[-0.25, 0.25].map((x) => <Block key={x} at={[x, 0.2, 0]} size={[0.35, 0.2, 0.28]} tex="woven" color="#8891a1" />)}
  </group>
}

export function TeaTable() {
  return <group>
    {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Block key={`${x}${z}`} at={[x * 0.35, 0, z * 0.2]} size={[0.07, 0.4, 0.07]} tex="wood" />))}
    <Block at={[0, 0.4, 0]} size={[0.9, 0.07, 0.55]} tex="wood" />
    <Block at={[0, 0.17, 0]} size={[0.72, 0.055, 0.05]} tex="wood" />
    <TeaSet at={[0, 0.47, 0]} />
  </group>
}

/** Small glazed cups have a visible inner wall and tea surface below the rim. */
export function TeaSet({ at = [0, 0, 0] }) {
  const cup = useMemo(() => new THREE.LatheGeometry([
    [0, 0], [0.032, 0], [0.043, 0.015], [0.052, 0.065],
    [0.046, 0.065], [0.038, 0.018], [0, 0.012],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 16), [])
  const spout = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.12, 0.085, 0), new THREE.Vector3(-0.2, 0.13, 0), new THREE.Vector3(-0.22, 0.19, 0),
  ]), 12, 0.022, 8, false), [])
  return <group position={at}>
    <Block size={[0.7, 0.018, 0.4]} tex="wood" color="#b69a72" />
    {[-1, 1].map((s) => <Block key={s} at={[s * 0.34, 0.018, 0]} size={[0.018, 0.022, 0.4]} color="#7e6240" />)}
    <group position={[-0.12, 0.022, -0.04]}>
      <mesh position={[0, 0.09, 0]} scale={[0.12, 0.09, 0.1]} castShadow><sphereGeometry args={[1, 18, 12]} /><Painted kind="ceramic" color="#c4d4cf" /></mesh>
      <mesh geometry={spout}><Painted kind="ceramic" color="#c4d4cf" side={THREE.DoubleSide} /></mesh>
      <mesh position={[0.115, 0.105, 0]}><torusGeometry args={[0.065, 0.014, 6, 16]} /><Painted kind="ceramic" color="#b9c9c1" /></mesh>
      <mesh position={[0, 0.165, 0]} scale={[1, 0.45, 0.85]}><sphereGeometry args={[0.075, 16, 8]} /><Painted kind="ceramic" color="#c4d4cf" /></mesh>
      <mesh position={[0, 0.202, 0]}><sphereGeometry args={[0.016, 10, 6]} /><meshStandardMaterial color="#6c8791" roughness={0.35} /></mesh>
    </group>
    {[[-0.01, 0.12], [0.18, 0.1], [0.22, -0.12]].map(([x, z]) => <group key={x} position={[x, 0.02, z]}>
      <mesh><cylinderGeometry args={[0.069, 0.061, 0.01, 16]} /><Painted kind="ceramic" /></mesh>
      <mesh geometry={cup} position={[0, 0.006, 0]} castShadow><Painted kind="ceramic" /></mesh>
      <mesh position={[0, 0.052, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.043, 16]} /><meshStandardMaterial color="#805529" roughness={0.22} metalness={0.08} /></mesh>
    </group>)}
  </group>
}

export function FlowerVase({ at, scale = 1 }) {
  return <group position={at} scale={scale}>
    <Vessel color="#d7e0d6" />
    {[-1, 0, 1].map((i) => <group key={i} position={[i * 0.055, 0.36, 0]} rotation={[0, i, i * 0.16]}>
      <mesh position={[0, 0.13, 0]}><cylinderGeometry args={[0.008, 0.008, 0.27, 5]} /><meshStandardMaterial color="#52663c" /></mesh>
      <mesh position={[0.035, 0.12, 0]} rotation={[0, 0, -0.8]} scale={[0.045, 0.1, 0.018]}><sphereGeometry args={[1, 8, 6]} /><meshStandardMaterial color="#60754c" /></mesh>
      {Array.from({ length: 5 }, (_, k) => <mesh key={k} position={[Math.cos(k * Math.PI * 0.4) * 0.035, 0.28, Math.sin(k * Math.PI * 0.4) * 0.035]} scale={[0.04, 0.025, 0.04]}><sphereGeometry args={[1, 8, 6]} /><meshStandardMaterial color={i ? '#d9c881' : '#d8a6a3'} roughness={0.9} /></mesh>)}
    </group>)}
  </group>
}

/** An overhead timber grid; its underside clears a standing visitor. */
export function TimberFrame({ at, width, depth, color = PAL.wood }) {
  return <group position={at}>
    {[-1, 1].map((s) => <Block key={s} at={[s * width / 2, 0, 0]} size={[0.12, 0.16, depth]} tex="wood" color={color} />)}
    {[-0.5, 0, 0.5].map((t) => <Block key={t} at={[0, 0, t * depth]} size={[width, 0.14, 0.12]} tex="wood" color={color} />)}
    {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Beam key={`${x}${z}`} from={[x * width / 2, -0.4, z * depth * 0.45]} to={[x * (width / 2 - Math.min(0.5, width * 0.18)), 0, z * depth * 0.45]} radius={0.045} color={color} />))}
  </group>
}

export function WallLamp({ at, dark }) {
  return <group position={at}>
    <Block at={[0, -0.25, -0.07]} size={[0.16, 0.45, 0.08]} tex="wood" />
    <mesh><sphereGeometry args={[0.12, 12, 10]} /><meshStandardMaterial color="#f1d6a4" emissive="#ffb660" emissiveIntensity={dark ? 1.2 : 0.25} roughness={0.6} /></mesh>
    <Block at={[0, 0.12, 0]} size={[0.32, 0.035, 0.26]} color="#5f4732" />
  </group>
}
