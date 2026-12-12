import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

/** A single line and instanced waymarks, updated without re-rendering the scene. */
export default function WalkRouteTrail({ input }) {
  const group = useRef(null), marks = useRef(null), cached = useRef(null)
  const geometry = useMemo(() => new THREE.BufferGeometry(), [])
  const transform = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(() => {
    const guide = input.current.guide, path = guide?.path
    if (!group.current) return
    group.current.visible = Boolean(path?.length > 1 && guide.status === 'following')
    if (!group.current.visible) return
    if (cached.current !== path) {
      const points = new Float32Array(path.length * 3)
      path.forEach((p, i) => { points[i * 3] = p.x; points[i * 3 + 1] = p.y + 0.075; points[i * 3 + 2] = p.z })
      geometry.setAttribute('position', new THREE.BufferAttribute(points, 3)); geometry.computeBoundingSphere()
      cached.current = path
    }
    geometry.setDrawRange(Math.max(0, guide.index - 1), path.length - Math.max(0, guide.index - 1))
    for (let i = 0; i < 10; i++) {
      const p = path[guide.index + 1 + i * 3]
      transform.position.set(p?.x ?? 0, (p?.y ?? 0) + 0.09, p?.z ?? 0)
      transform.rotation.set(-Math.PI / 2, 0, 0); transform.scale.setScalar(p ? 1 : 0); transform.updateMatrix()
      marks.current.setMatrixAt(i, transform.matrix)
    }
    marks.current.instanceMatrix.needsUpdate = true
  })
  return <group ref={group} visible={false}>
    <line geometry={geometry}><lineBasicMaterial color="#f3bd47" transparent opacity={0.9} depthWrite={false} /></line>
    <instancedMesh ref={marks} args={[null, null, 10]} frustumCulled={false}>
      <ringGeometry args={[0.095, 0.15, 12]} /><meshBasicMaterial color="#f6c65b" transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} />
    </instancedMesh>
  </group>
}
