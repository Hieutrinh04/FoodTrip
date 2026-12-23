import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { meadowGeometry } from '../../lib/walkMeadow.js'

export default function WalkMeadow({id,low,motion,period,weather}) {
  const geometry=useMemo(()=>meadowGeometry(id,low),[id,low])
  const material=useMemo(()=>new THREE.ShaderMaterial({
    vertexColors:true, fog:true, side:THREE.DoubleSide,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      time:{value:0}, gust:{value:0}, lightTint:{value:new THREE.Color()}},
    vertexShader:`
      #include <fog_pars_vertex>
      uniform float time, gust;
      uniform vec3 lightTint;
      attribute float bend;
      varying vec3 paint;
      void main(){
        vec3 p=position;
        float wave=sin(time*1.5+p.x*.9+p.z*.45)+.36*sin(time*3.1-p.z);
        p.xz+=vec2(1.,.35)*gust*wave*bend*bend;
        paint=color*lightTint;
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 paint;
      void main(){
        gl_FragColor=vec4(paint,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }),[])
  useEffect(()=>()=>geometry.dispose(),[geometry])
  useEffect(()=>()=>material.dispose(),[material])
  const tint=useMemo(()=>new THREE.Color(period==='night'?'#8195b9':period==='sunset'?'#ffd1a5':'#fff8ec')
    .multiplyScalar(weather==='rain'?.62:1),[period,weather])
  useFrame((_,dt)=>{
    const u=material.uniforms
    const k=motion?1-Math.exp(-Math.min(.1,dt)*3):1
    u.lightTint.value.lerp(tint,k)
    if(motion)u.time.value+=Math.min(.1,dt)
    u.gust.value=motion?(weather==='rain'?.144:.066):0
  })
  return <mesh geometry={geometry} material={material}/>
}
