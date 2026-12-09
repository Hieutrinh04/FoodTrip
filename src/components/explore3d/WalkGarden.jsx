import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { WALK_PLANTING } from '../../data/walkDetails.js'

/** Soft foliage is two instanced draws, even when a garden has hundreds of leaves. */
export default function WalkGarden({ id, dark }) {
  const leaves = useRef(null), flowers = useRef(null)
  const blade = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.11, 1, 1, 5).translate(0, 0.5, 0)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i)
      p.setXYZ(i, p.getX(i) * Math.sin(t * Math.PI) + t * t * 0.18, t, Math.sin(t * Math.PI) * 0.045)
    }
    g.computeVertexNormals()
    return g
  }, [])
  const planting = useMemo(() => {
    let seed = id.length * 719
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    return (WALK_PLANTING[id] ?? []).flatMap(([x, y, z, spread, height]) => Array.from({ length: 36 }, () => {
      const a = random() * Math.PI * 2, r = Math.sqrt(random()) * spread
      return { x: x + Math.cos(a) * r, y, z: z + Math.sin(a) * r, h: height * (0.6 + random() * 0.6), yaw: random() * Math.PI * 2, color: random() }
    }))
  }, [id])
  useLayoutEffect(() => {
    if (!leaves.current || !flowers.current) return
    const matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), color = new THREE.Color()
    planting.forEach((p, i) => {
      matrix.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromEuler(e.set(0, p.yaw, 0)), new THREE.Vector3(1, p.h, 1))
      leaves.current.setMatrixAt(i, matrix)
      leaves.current.setColorAt(i, color.set(p.color > 0.5 ? '#72804d' : '#485f3b'))
      matrix.compose(new THREE.Vector3(p.x, p.y + p.h * 0.78, p.z), q.identity(), new THREE.Vector3(0.045, 0.028, 0.045))
      flowers.current.setMatrixAt(i, matrix)
      flowers.current.setColorAt(i, color.set(i % 3 ? '#c8bb86' : '#c69c9a'))
    })
    for (const ref of [leaves, flowers]) {
      ref.current.instanceMatrix.needsUpdate = true
      ref.current.instanceColor.needsUpdate = true
      ref.current.computeBoundingSphere()
    }
  }, [planting])
  if (!planting.length) return null
  return <group>
    <instancedMesh ref={leaves} args={[blade, null, planting.length]}><meshStandardMaterial color={dark ? '#8f9c8d' : '#ffffff'} side={THREE.DoubleSide} roughness={1} /></instancedMesh>
    <instancedMesh ref={flowers} args={[null, null, planting.length]}><sphereGeometry args={[1, 6, 4]} /><meshStandardMaterial color={dark ? '#9d9c92' : '#ffffff'} roughness={0.9} /></instancedMesh>
  </group>
}
