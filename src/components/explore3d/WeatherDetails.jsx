/* oxlint-disable react/only-export-components -- shared atmospheric layers */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { wetPatches } from '../../lib/walkEnvironment.js'

export function WetGround({ scene, selfPos, low, weather, motion }) {
  const mesh = useRef(null), cell = useRef('')
  const transform = useMemo(() => new THREE.Object3D(), [])
  const geometry = useMemo(() => {
    const result = new THREE.CircleGeometry(1, 24), positions = result.attributes.position
    for (let i = 1; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), angle = Math.atan2(y, x)
      const radius = 1 + Math.sin(angle * 3) * 0.11 + Math.cos(angle * 5) * 0.07
      positions.setXY(i, x * radius, y * radius)
    }
    result.computeBoundingSphere()
    return result
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame((_, dt) => {
    if (!mesh.current) return
    const p = selfPos.current, key = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`
    if (key !== cell.current) {
      cell.current = key
      const patches = wetPatches(scene, p, low)
      mesh.current.count = patches.length
      patches.forEach((patch, i) => {
        transform.position.set(patch.x, patch.y, patch.z)
        transform.rotation.set(-Math.PI / 2, 0, patch.yaw)
        transform.scale.set(patch.rx, patch.rz, 1); transform.updateMatrix()
        mesh.current.setMatrixAt(i, transform.matrix)
      })
      mesh.current.instanceMatrix.needsUpdate = true
      mesh.current.computeBoundingSphere()
    }
    const material = mesh.current.material, target = weather === 'rain' ? 0.24 : 0
    material.opacity += (target - material.opacity) * (motion ? 1 - Math.exp(-Math.min(dt, 0.1) * 1.8) : 1)
    mesh.current.visible = material.opacity > 0.002
  })
  // Changing the quality profile rebuilds placement without allocating in a frame loop.
  useEffect(() => { cell.current = '' }, [scene, low])
  return <instancedMesh ref={mesh} args={[geometry, null, 25]} frustumCulled={false} receiveShadow>
    <meshStandardMaterial color="#66787b" roughness={0.17} metalness={0.2} transparent opacity={0} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
  </instancedMesh>
}

export function NightStars({ period, weather, low, motion }) {
  const points = useRef(null)
  const geometry = useMemo(() => {
    const count = low ? 100 : 240, positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const yaw = i * 2.399963, y = 0.05 + ((i + 0.5) / count) ** 1.8 * 0.9, r = Math.sqrt(1 - y * y)
      positions.set([Math.cos(yaw) * r * 220, y * 220, Math.sin(yaw) * r * 220], i * 3)
    }
    const result = new THREE.BufferGeometry(); result.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return result
  }, [low])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame((_, dt) => {
    if (!points.current) return
    const material = points.current.material, target = period === 'night' ? weather === 'clear' ? 0.7 : weather === 'mist' ? 0.15 : 0 : 0
    material.opacity += (target - material.opacity) * (motion ? 1 - Math.exp(-Math.min(dt, 0.1) * 2.2) : 1)
    points.current.visible = material.opacity > 0.002
  })
  return <points ref={points} geometry={geometry} frustumCulled={false}>
    <pointsMaterial color="#dce6f4" size={0.7} sizeAttenuation transparent opacity={0} depthWrite={false} fog={false} />
  </points>
}

export function SunHalo({ color, period, weather, motion }) {
  const sprite = useRef(null)
  const map = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64
    const context = canvas.getContext('2d'), glow = context.createRadialGradient(32, 32, 3, 32, 32, 32)
    glow.addColorStop(0, 'rgba(255,255,255,0.5)'); glow.addColorStop(0.35, 'rgba(255,255,255,0.18)'); glow.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = glow; context.fillRect(0, 0, 64, 64)
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }, [])
  useEffect(() => () => map.dispose(), [map])
  useFrame((_, dt) => {
    if (!sprite.current) return
    const material = sprite.current.material
    material.color.copy(color)
    material.opacity += ((weather === 'clear' ? 0.45 : 0.08) - material.opacity) * (motion ? 1 - Math.exp(-Math.min(dt, 0.1) * 2.2) : 1)
  })
  return <sprite ref={sprite} scale={period === 'night' ? [11, 11, 1] : [17, 17, 1]}>
    <spriteMaterial map={map} color={color} transparent opacity={0} depthWrite={false} fog={false} />
  </sprite>
}
