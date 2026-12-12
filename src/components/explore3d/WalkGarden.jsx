import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { WALK_PLANTING } from '../../data/walkDetails.js'
import { gardenLayout, grassTuftGeometry } from '../../lib/walkSceneryGeometry.js'

/** Mixed grasses, sparse flowers and pebbles cost three instanced draws per garden. */
export default function WalkGarden({ id, dark }) {
  const leaves = useRef(null), flowers = useRef(null), stones = useRef(null)
  const blade = useMemo(grassTuftGeometry, [])
  const planting = useMemo(() => gardenLayout(id, WALK_PLANTING[id] ?? []), [id])
  useLayoutEffect(() => {
    if (!leaves.current || !flowers.current || !stones.current) return
    const matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), color = new THREE.Color()
    const fill = (ref, list, scale, palette) => {
      list.forEach((p, i) => {
        matrix.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromEuler(e.set(0, p.yaw, 0)), scale(p))
        ref.current.setMatrixAt(i, matrix)
        ref.current.setColorAt(i, color.set(palette[Math.min(palette.length - 1, Math.floor(p.shade * palette.length))]))
      })
      ref.current.instanceMatrix.needsUpdate = true
      ref.current.instanceColor.needsUpdate = true
      ref.current.computeBoundingSphere()
    }
    fill(leaves, planting.grass, (p) => new THREE.Vector3(0.8 + p.shade * 0.4, p.h, 0.8 + p.shade * 0.4), ['#485d38', '#75804c', '#607443'])
    fill(flowers, planting.flowers, () => new THREE.Vector3(0.035, 0.022, 0.035), ['#d3bd85', '#c4a5ad', '#d7cdb0'])
    fill(stones, planting.stones, (p) => new THREE.Vector3(p.h * 1.8, p.h * 0.6, p.h), ['#9b9788', '#b1a798', '#7d8174'])
  }, [planting])
  if (!planting.grass.length) return null
  return <group>
    <instancedMesh ref={leaves} args={[blade, null, planting.grass.length]} receiveShadow><meshStandardMaterial color={dark ? '#a0aa99' : '#ffffff'} side={THREE.DoubleSide} roughness={1} /></instancedMesh>
    <instancedMesh ref={flowers} args={[null, null, planting.flowers.length]}><sphereGeometry args={[1, 6, 4]} /><meshStandardMaterial color={dark ? '#b5b2a5' : '#ffffff'} roughness={0.9} /></instancedMesh>
    <instancedMesh ref={stones} args={[null, null, planting.stones.length]} receiveShadow><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial roughness={1} /></instancedMesh>
  </group>
}
