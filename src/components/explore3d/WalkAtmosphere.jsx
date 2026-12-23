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

// A small repeating noise field replaces the extra cloud meshes. The sky
// is drawn after opaque surfaces, so hidden pixels skip the cloud shader.
function cloudNoise() {
  let seed=37
  const bytes=new Uint8Array(64*64)
  for(let i=0;i<bytes.length;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    bytes[i]=seed>>>24
  }
  const texture=new THREE.DataTexture(bytes,64,64,THREE.RedFormat)
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.magFilter=texture.minFilter=THREE.LinearFilter
  texture.needsUpdate=true
  return texture
}

export default function WalkAtmosphere({ id, lighting, period, weather, scene, selfPos, low, motion, input }) {
  const { gl, scene: rendered } = useThree()
  const config = useMemo(() => environmentLight(period, weather, scene.radius), [period, weather, scene.radius])
  const mist = useRef(null)
  const sun = useRef(null), hemisphere = useRef(null), interior = useRef(null), disc = useRef(null)
  const [state] = useState(() => ({ fog: new THREE.Fog(config.horizon, config.near, config.far), top: new THREE.Color(config.top),
    horizon: new THREE.Color(config.horizon), sun: new THREE.Color(config.sun), ground: new THREE.Color(config.ground), indoor: new THREE.Color('#ffd39a'), direction: new THREE.Vector3(...config.direction) }))
  const target = useMemo(() => ({ top: new THREE.Color(config.top), horizon: new THREE.Color(config.horizon), sun: new THREE.Color(config.sun), ground: new THREE.Color(config.ground), direction: new THREE.Vector3(...config.direction) }), [config])
  useLayoutEffect(() => {
    lighting.current = state
    const previous = rendered.fog
    rendered.fog = state.fog
    return () => { lighting.current = null; if (rendered.fog === state.fog) rendered.fog = previous }
  }, [rendered, state, lighting])
  const sky = useMemo(() => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: state.top }, bottom: { value: state.fog.color }, noiseMap:{value:cloudNoise()},
      sunlight:{value:state.sun}, direction:{value:state.direction}, phase:{value:0}, cover:{value:0}, dusk:{value:0} },
    vertexShader: `varying vec3 vP;
      void main(){
        vP=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `uniform vec3 top,bottom,sunlight,direction;
      uniform float phase,cover,dusk;
      uniform sampler2D noiseMap;
      varying vec3 vP;
      void main(){
        vec3 ray=normalize(vP);
        vec3 rgb=mix(bottom,top,smoothstep(-.05,.62,ray.y));
        if(ray.y>.015){
          vec2 p=ray.xz/(.25+ray.y)*vec2(.086,.13)+phase*vec2(.0016,.0006);
          float field=.56*texture2D(noiseMap,p).r+.29*texture2D(noiseMap,p*2.15).r+.15*texture2D(noiseMap,p*5.13).r;
          float cloud=smoothstep(.49-cover*.18,.80-cover*.15,field);
          float glow=pow(max(0.,dot(ray,normalize(direction))),9.);
          vec3 edge=mix(bottom,sunlight,.3+.53*glow);
          vec3 tint=mix(edge,top*.62,cover*.63+cloud*.18);
          float fade=smoothstep(.015,.22,ray.y);
          rgb=mix(rgb,tint,fade*cloud*(.76-.54*dusk));
          rgb+=sunlight*glow*fade*(1.-cover)*(.22+.20*cloud)*(1.-dusk*.83);
        }
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [state])
  // A single open cylinder keeps the haze beyond the playable space. Its
  // vertical profile varies around the valley and fades at both edges.
  const valley=id==='trang-an'||id==='ruong-bac-thang-sa-pa'
  const veil=useMemo(()=>new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.BackSide,
    uniforms:{noiseMap:sky.uniforms.noiseMap,phase:sky.uniforms.phase,
      tint:sky.uniforms.bottom,density:{value:0}},
    vertexShader:`varying vec2 strip;
      void main(){
        strip=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`uniform sampler2D noiseMap;
      uniform vec3 tint;
      uniform float phase,density;
      varying vec2 strip;
      void main(){
        vec2 p=strip*vec2(1.,.055)+vec2(.003*phase,0.);
        float n=texture2D(noiseMap,p).r*.6+texture2D(noiseMap,p*2.+.35).r*.4;
        float band=1.-smoothstep(.02,.45,abs(strip.y-.32-n*.24));
        gl_FragColor=vec4(tint,density*band*smoothstep(.12,.82,n));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }),[sky])
  useEffect(()=>()=>veil.dispose(),[veil])
  useEffect(() => () => {sky.uniforms.noiseMap.value.dispose();sky.dispose()}, [sky])
  useEffect(() => {
    Object.assign(gl.domElement.dataset, { weather, period, precipitation: weather === 'rain' && motion ? 'on' : 'off' })
  }, [gl, weather, period, motion])
  useFrame((_, dt) => {
    const k = motion ? 1 - Math.exp(-Math.min(dt, 0.1) * 2.2) : 1, p = selfPos.current
    const density=veil.uniforms.density
    const targetDensity=weather==='mist'?.66:valley?(weather==='rain'?.38:.23):0
    density.value+=(targetDensity-density.value)*k
    if(mist.current) mist.current.visible=density.value>.005
    const u=sky.uniforms
    if(motion) u.phase.value+=Math.min(dt,.1)*(weather==='rain'?2.2:1)
    u.cover.value+=((weather==='rain'?1:weather==='mist'?.65:0)-u.cover.value)*k
    u.dusk.value+=(Number(period==='night')-u.dusk.value)*k
    state.top.lerp(target.top, k); state.horizon.lerp(target.horizon, k); state.sun.lerp(target.sun, k); state.ground.lerp(target.ground, k); state.direction.lerp(target.direction, k)
    // Keep atmospheric depth relative to the grounds when orbiting high above them.
    const offset = input.current.aerial ? Math.max(0, (input.current.camera?.distance ?? 0) - scene.radius) : 0
    const aerial = Boolean(input.current.aerial)
    state.fog.color.copy(state.horizon)
    if (aerial) state.fog.color.lerp(state.top, 0.3)
    state.fog.near += ((aerial && weather === 'clear' ? scene.radius + 7 : config.near) + offset - state.fog.near) * (offset || state.aerial ? 1 : k)
    state.fog.far += (config.far + offset - state.fog.far) * (offset || state.aerial ? 1 : k)
    if (sun.current && aerial !== Boolean(state.aerial)) {
      const camera = sun.current.shadow.camera
      const extent = aerial ? scene.radius * 1.32 : 22
      Object.assign(camera, {left: -extent, right: extent, top: extent, bottom: -extent, far: aerial ? 200 : 90})
      camera.updateProjectionMatrix()
      sun.current.shadow.normalBias = aerial ? 0.06 : 0
    }
    state.aerial = aerial
    gl.toneMappingExposure += (config.exposure - gl.toneMappingExposure) * k
    if (sun.current) {
      sun.current.color.copy(state.sun); sun.current.intensity += (config.direct - sun.current.intensity) * k
      if (aerial) {
        sun.current.position.copy(state.direction).normalize().multiplyScalar(98)
        sun.current.target.position.set(0, 0, 0)
      } else {
        sun.current.position.copy(state.direction); sun.current.position.x += p.x; sun.current.position.y += p.y; sun.current.position.z += p.z
        sun.current.target.position.set(p.x, p.y, p.z)
      }
      sun.current.target.updateMatrixWorld()
    }
    if (hemisphere.current) { hemisphere.current.color.copy(state.horizon).lerp(state.top, aerial ? 0.34 : 0); hemisphere.current.groundColor.copy(state.ground); hemisphere.current.intensity += (config.ambient - hemisphere.current.intensity) * k }
    if (interior.current) {
      const room = !aerial && input.current.environment?.indoors
      interior.current.position.set(p.x, p.y + 2.4, p.z + 0.6)
      state.indoor.set(room === 'cave' ? '#b1c7c8' : '#ffd39a'); interior.current.color.lerp(state.indoor, k)
      interior.current.intensity += ((room ? room === 'cave' ? 0.8 : period === 'night' ? 1.7 : 1.25 : 0) - interior.current.intensity) * k
    }
    if (disc.current) { disc.current.position.copy(state.direction).normalize().multiplyScalar(170); disc.current.position.x += p.x; disc.current.position.z += p.z; disc.current.material.opacity += ((weather === 'clear' ? 0.8 : 0) - disc.current.material.opacity) * k; disc.current.material.color.copy(state.sun) }
  })
  return <>
    <mesh ref={mist} material={veil} position={[0,valley?7:3,0]}>
      <cylinderGeometry args={[scene.radius+9,scene.radius+9,valley?22:13,48,1,true]}/>
    </mesh>
    <mesh material={sky} renderOrder={4}><sphereGeometry args={[260, 32, 16]} /></mesh>
    <mesh ref={disc}><sphereGeometry args={[period === 'night' ? 2 : 3, 16, 12]} /><meshBasicMaterial color={config.sun} transparent opacity={weather === 'clear' ? 0.8 : 0} fog={false} depthWrite={false} /><SunHalo color={state.sun} period={period} weather={weather} motion={motion} /></mesh>
    <hemisphereLight ref={hemisphere} args={[config.horizon, config.ground, config.ambient]} />
    <directionalLight ref={sun} color={config.sun} intensity={config.direct} castShadow={!low && weather !== 'rain'} shadow-mapSize={[2048, 2048]} shadow-radius={weather === 'mist' ? 5 : 3}
      shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={22} shadow-camera-bottom={-22} shadow-camera-far={90} shadow-bias={-0.0004} />
    <pointLight ref={interior} color="#ffd39a" intensity={0} distance={7} decay={2} />
    <NightStars period={period} weather={weather} low={low} motion={motion} />
    <WetGround scene={scene} selfPos={selfPos} low={low} weather={weather} motion={motion} />
    {weather === 'rain' && <RainField scene={scene} selfPos={selfPos} low={low} motion={motion} />}
  </>
}
