import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { fixtures } from '../../lib/walkLife.js'
import CharacterRig from './CharacterRig.jsx'

function Timber({at,size,color='#86482b',rotation}) {
  return <mesh position={at} rotation={rotation} castShadow>
    <boxGeometry args={size}/><meshStandardMaterial color={color}/>
  </mesh>
}

function Door({item,input,motion}) {
  const panels=useRef([])
  const {x,y,z,width,height}=item
  useFrame((_,dt)=>{
    const {position:p,life}=input.current
    const near=p && Math.abs(p.y-y)<.6 && Math.abs(p.x-x)<width/2+.3 && Math.abs(p.z-z)<1.1
    const open=life?.id===item.id ? life.active && life.age>.42 : near
    panels.current.forEach((panel,i)=>{
      if(panel) panel.rotation.y+=((open?(i? -1:1)*1.49:0)-panel.rotation.y)*(motion?1-Math.exp(-dt*5):1)
    })
  })
  return <group position={[x,y,z]}>
    {[-1,1].map((s,i)=><group key={s} position={[s*width/2,0,0]} ref={el=>{panels.current[i]=el}}>
      <Timber at={[-s*width/4,height/2,0]} size={[width/2-.008,height,.06]} color="#713328"/>
      {[.22,.75].map(t=><Timber key={t} at={[-s*width/4,height*t,.035]} size={[width*.39,height*.35,.022]}/>)}
      <mesh position={[-s*(width/2-.13),.92,.065]}><sphereGeometry args={[.052,10,8]}/><meshStandardMaterial color="#efbb58" metalness={.4}/></mesh>
    </group>)}
  </group>
}

function Sampan({item,input}) {
  const hull=useRef(), wake=useRef()
  useFrame(()=>{
    const life=input.current.life
    const aboard=life?.kind==='boat' && life.active
    wake.current.visible=aboard && life.phase>0 && life.phase<1 && life.weight>=.9
    if(wake.current.visible){
      wake.current.scale.set(1+life.phase,1+life.phase,1)
      wake.current.material.opacity=.5*(1-life.phase)
    }
    hull.current.position.set(item.x,aboard?life.bob:0,item.z-(aboard?life.offset:0))
  })
  return <group ref={hull}>
    <mesh ref={wake} visible={false} position={[0,.075,1.9]} rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[.62,.66,32]}/>
      <meshBasicMaterial color="#c9ffff" transparent depthWrite={false}/>
    </mesh>
    <Timber at={[0,.12,0]} size={[1.08,.16,2.46]} color="#533323"/>
    {[-1,1].map(s=><group key={s}>
      <Timber at={[s*.55,.29,0]} size={[.09,.37,2.48]} rotation={[0,0,-s*.18]}/>
      <Timber at={[s*.59,.48,0]} size={[.1,.06,2.5]} color="#27736a"/>
      <Timber at={[0,.35,s*.94]} size={[1.11,.07,.32]} color="#ba8850"/>
      <Timber at={[0,.28,s*1.6]} size={[.93,.32,.86]} rotation={[-s*.25,0,0]} color="#77452b"/>
      {[-1,1].map(k=><Timber key={k} at={[k*.47,.43,s*1.62]} size={[.09,.25,.87]} rotation={[-s*.25,-k*s*.26,0]}/>)}
    </group>)}
    <Timber at={[0,.45,0]} size={[1.12,.075,.36]} color="#d09a59"/>
  </group>
}

function Guide({item,input,motion}) {
  const figure=useRef(), movement=useRef({distance:0,speed:0})
  useFrame((_,dt)=>{
    const {position:p,life}=input.current
    if (!figure.current || !p) return
    const yaw=Math.atan2(p.x-item.x,p.z-item.z)-figure.current.rotation.y
    figure.current.rotation.y+=Math.atan2(Math.sin(yaw),Math.cos(yaw))*(motion?1-Math.exp(-dt*5):1)
    movement.current.speaking=life?.kind==='talk' && life.active && (life.speaking || life.age-(life.spoke??0)<2)
  })
  return <group position={[item.x,item.y,item.z]}><CharacterRig objectRef={figure} movementRef={movement} look="vendor" color="#188678" motion={motion}/></group>
}

export default function LivingProps({scene,id,input,motion}) {
  const items=useMemo(()=>fixtures(id,scene),[id,scene])
  return items.map(item=>{
    const Prop={boat:Sampan,door:Door,talk:Guide}[item.kind]
    return Prop?<Prop key={item.id} item={item} input={input} motion={motion}/>:null
  })
}
