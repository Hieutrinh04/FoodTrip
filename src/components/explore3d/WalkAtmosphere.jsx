import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { environmentLight, rainSurface, shelteredAt, writeRain } from '../../lib/walkEnvironment.js'
import { NightStars, SunHalo, WetGround } from './WeatherDetails.jsx'

function RainField({ scene, selfPos, low, motion }) {
  const count = low ? 160 : 480, splashes = useRef(null)
  const data = useMemo(() => {
    const seeds = new Float32Array(count * 3), positions = new Float32Array(count * 6)
    let seed = 71
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    for (let i = 0; i < count; i++) { seeds[i * 3] = (random() - 0.5) * 36; seeds[i * 3 + 1] = (random() - 0.5) * 36; seeds[i * 3 + 2] = random() }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage))
    return { seeds, positions, geometry, transform: new THREE.Object3D() }
  }, [count])
  useEffect(() => () => data.geometry.dispose(), [data])
  useFrame(({ clock }) => {
    if (!motion) return
    const time = clock.elapsedTime
    writeRain(data.positions, data.seeds, time, selfPos.current, scene)
    data.geometry.attributes.position.needsUpdate = true
    if (splashes.current) {
      for (let i = 0; i < 18; i++) {
        const phase = (time * 1.6 + data.seeds[i * 3 + 2]) % 1
        const x = selfPos.current.x + data.seeds[i * 3] * 0.65, z = selfPos.current.z + data.seeds[i * 3 + 1] * 0.65
        const t = data.transform
        t.position.set(x, rainSurface(scene, x, z) + 0.035, z); t.rotation.set(-Math.PI / 2, 0, 0)
        t.scale.setScalar(phase < 0.8 && !shelteredAt(scene, x, z) ? 0.08 + phase * 0.3 : 0); t.updateMatrix()
        splashes.current.setMatrixAt(i, t.matrix)
      }
      splashes.current.instanceMatrix.needsUpdate = true
    }
  })
  if (!motion) return null
  return <group>
    <lineSegments geometry={data.geometry} frustumCulled={false}>
      <lineBasicMaterial color="#c4d9e0" transparent opacity={0.36} depthWrite={false} />
    </lineSegments>
    <instancedMesh ref={splashes} args={[null, null, 18]} frustumCulled={false}>
      <ringGeometry args={[0.75, 1, 16]} /><meshBasicMaterial color="#c0d6dc" transparent opacity={0.18} depthWrite={false} side={THREE.DoubleSide} />
    </instancedMesh>
  </group>
}

function Clouds({ config, selfPos, motion, weather }) {
  const group = useRef(null), clouds = useRef(null)
  const transform = useMemo(() => new THREE.Object3D(), [])
  useLayoutEffect(() => {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.39996
      transform.position.set(Math.cos(a) * (70 + i % 3 * 16), 48 + i % 4 * 5, Math.sin(a) * (70 + i % 3 * 16))
      transform.scale.set(15 + i % 3 * 7, 2 + i % 3, 8 + i % 4 * 3); transform.updateMatrix()
      clouds.current.setMatrixAt(i, transform.matrix)
    }
    clouds.current.instanceMatrix.needsUpdate = true
  }, [transform])
  useFrame(({ clock }) => {
    if (!group.current) return
    group.current.position.set(selfPos.current.x, 0, selfPos.current.z)
    group.current.rotation.y = motion ? Math.sin(clock.elapsedTime * 0.008) * 0.15 : 0
  })
  return <group ref={group}><instancedMesh ref={clouds} args={[null, null, 12]} frustumCulled={false}>
    <sphereGeometry args={[1, 12, 8]} /><meshBasicMaterial color={config.horizon} transparent opacity={weather === 'rain' ? 0.16 : 0.1} depthWrite={false} fog={false} />
  </instancedMesh></group>
}

export default function WalkAtmosphere({ period, weather, scene, selfPos, low, motion, input }) {
  const { gl, scene: rendered } = useThree()
  const config = useMemo(() => environmentLight(period, weather, scene.radius), [period, weather, scene.radius])
  const sun = useRef(null), hemisphere = useRef(null), interior = useRef(null), disc = useRef(null)
  const [state] = useState(() => ({ fog: new THREE.Fog(config.horizon, config.near, config.far), top: new THREE.Color(config.top),
    horizon: new THREE.Color(config.horizon), sun: new THREE.Color(config.sun), ground: new THREE.Color(config.ground), indoor: new THREE.Color('#ffd39a'), direction: new THREE.Vector3(...config.direction) }))
  const target = useMemo(() => ({ top: new THREE.Color(config.top), horizon: new THREE.Color(config.horizon), sun: new THREE.Color(config.sun), ground: new THREE.Color(config.ground), direction: new THREE.Vector3(...config.direction) }), [config])
  useLayoutEffect(() => {
    const previous = rendered.fog
    rendered.fog = state.fog
    return () => { if (rendered.fog === state.fog) rendered.fog = previous }
  }, [rendered, state])
  const sky = useMemo(() => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: state.top }, bottom: { value: state.horizon } },
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ gl_FragColor=vec4(mix(bottom,top,smoothstep(-0.05,0.6,vP.y)),1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }), [state])
  useEffect(() => () => sky.dispose(), [sky])
  useEffect(() => {
    Object.assign(gl.domElement.dataset, { weather, period, precipitation: weather === 'rain' && motion ? 'on' : 'off' })
  }, [gl, weather, period, motion])
  useFrame((_, dt) => {
    const k = motion ? 1 - Math.exp(-Math.min(dt, 0.1) * 2.2) : 1, p = selfPos.current
    state.top.lerp(target.top, k); state.horizon.lerp(target.horizon, k); state.sun.lerp(target.sun, k); state.ground.lerp(target.ground, k); state.direction.lerp(target.direction, k)
    state.fog.color.copy(state.horizon); state.fog.near += (config.near - state.fog.near) * k; state.fog.far += (config.far - state.fog.far) * k
    gl.toneMappingExposure += (config.exposure - gl.toneMappingExposure) * k
    if (sun.current) {
      sun.current.color.copy(state.sun); sun.current.intensity += (config.direct - sun.current.intensity) * k
      sun.current.position.copy(state.direction); sun.current.position.x += p.x; sun.current.position.y += p.y; sun.current.position.z += p.z
      sun.current.target.position.set(p.x, p.y, p.z); sun.current.target.updateMatrixWorld()
    }
    if (hemisphere.current) { hemisphere.current.color.copy(state.horizon); hemisphere.current.groundColor.copy(state.ground); hemisphere.current.intensity += (config.ambient - hemisphere.current.intensity) * k }
    if (interior.current) {
      const room = input.current.environment?.indoors
      interior.current.position.set(p.x, p.y + 2.4, p.z + 0.6)
      state.indoor.set(room === 'cave' ? '#b1c7c8' : '#ffd39a'); interior.current.color.lerp(state.indoor, k)
      interior.current.intensity += ((room ? room === 'cave' ? 0.8 : period === 'night' ? 1.7 : 1.25 : 0) - interior.current.intensity) * k
    }
    if (disc.current) { disc.current.position.copy(state.direction).normalize().multiplyScalar(170); disc.current.position.x += p.x; disc.current.position.z += p.z; disc.current.material.opacity += ((weather === 'clear' ? 0.8 : 0) - disc.current.material.opacity) * k; disc.current.material.color.copy(state.sun) }
  })
  return <>
    <mesh material={sky}><sphereGeometry args={[260, 32, 16]} /></mesh>
    <mesh ref={disc}><sphereGeometry args={[period === 'night' ? 2 : 3, 16, 12]} /><meshBasicMaterial color={config.sun} transparent opacity={weather === 'clear' ? 0.8 : 0} fog={false} depthWrite={false} /><SunHalo color={state.sun} period={period} weather={weather} motion={motion} /></mesh>
    <hemisphereLight ref={hemisphere} args={[config.horizon, config.ground, config.ambient]} />
    <directionalLight ref={sun} color={config.sun} intensity={config.direct} castShadow={!low && weather !== 'rain'} shadow-mapSize={[2048, 2048]} shadow-radius={weather === 'mist' ? 5 : 3}
      shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={22} shadow-camera-bottom={-22} shadow-camera-far={90} shadow-bias={-0.0004} />
    <pointLight ref={interior} color="#ffd39a" intensity={0} distance={7} decay={2} />
    <Clouds config={config} selfPos={selfPos} motion={motion} weather={weather} />
    <NightStars period={period} weather={weather} low={low} motion={motion} />
    <WetGround scene={scene} selfPos={selfPos} low={low} weather={weather} motion={motion} />
    {weather === 'rain' && <RainField scene={scene} selfPos={selfPos} low={low} motion={motion} />}
  </>
}
