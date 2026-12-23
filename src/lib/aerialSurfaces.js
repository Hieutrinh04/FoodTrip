import {BufferGeometry, Color, Float32BufferAttribute, ShaderMaterial, UniformsLib, UniformsUtils, Vector3} from 'three'

// Flat receivers only. Each patch shares the same shader, including the stepped
// rice field. Water precedes translucent penumbrae in the index buffer.
export function aerialSurfaces(id, generate) {
  const positions=[], uv=[], params=[], colors=[], indices=[]
  const tint=new Color()
  function patch(x,y,z,w,d,kind,height,color) {
    const start=positions.length/3
    tint.set(color)
    for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
      positions.push(x+w*u/2,y,z+d*v/2)
      uv.push(u,v)
      params.push(kind,height)
      colors.push(tint.r,tint.g,tint.b)
    }
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  const shadow=(x,z,w,d,h,y=0.115,round=false)=>patch(x,y,z,w,d,round?1:2,h,'#142531')
  let waterIndices=0
  const water=(x,z,w,d,color,y=0.061)=>{
    patch(x,y,z,w,d,0,0,color)
    waterIndices+=6
  }
  const light=(x,z,r,y=0.13)=>patch(x,y,z,r,r,3,0,'#ffb253')
  const shadows=[]
  // Collect tree and house footprints during the existing seeded build.
  const scenery=generate((...args)=>shadows.push(args))
  switch(id){
    case 'chua-mot-cot':
      water(0,0,13.96,13.96,'#397967',0.169)
      shadow(0,0,7,7,6,0.18)
      shadow(0,-30,16,11,5)
      break
    case 'ngo-mon-hue':
      for(const s of [-1,1])for(const z of [24,-26])water(s*55,z,20,15,'#35786b',0.09)
      shadow(0,-2,44,15,9)
      shadow(0,-54,24,15,7)
      for(const s of [-1,1]){
        shadow(s*16,7,12,14,7)
        shadow(s*62,-2,93,6,5)
      }
      break
    case 'cau-rong':
      water(0,0,320,28,'#247296')
      shadow(0,0,10,30,4)
      break
    case 'chua-cau':
      water(0,0,8,320,'#28756e')
      shadow(0,0,16,7,5)
      break
    case 'thap-ba-ponagar':
      water(0,-42,320,10,'#297997')
      water(0,-122,360,120,'#216d90')
      for(const [x,z,r,h] of [[0,-6,10,17],[-9,-8,7,10],[8.5,-7,6,9],[8,-13.5,5,7]])shadow(x,z,r,r,h,3.12)
      break
    case 'cho-ben-thanh':
      shadow(0,-11,43,31,7)
      shadow(0,4.5,10,8,13)
      for(const s of [-1,1])shadow(s*20.5,-10,5,29,2.5)
      break
    case 'trang-an':
      water(0,0,240,240,'#236e64')
      shadow(0,-9,18,17,22,0.09,true)
      shadow(0,25,20,16,0.5)
      break
    case 'ruong-bac-thang-sa-pa':
      patch(0,1.818,-12,40.8,30.8,-1,0,'#679488')
      shadow(0,-13.5,8,7,3,5.46)
      break
  }
  for(const args of shadows)shadow(...args)
  // Pools of warm light along the paths, never additional point lights.
  for(const s of [-1,1]){
    if(id==='chua-cau'||id==='cau-rong'){
      for(let j=-7;j<=7;j++){
        if(id==='chua-cau')light(s*6,j*9,5)
        else light(j*12,s*17,7)
      }
    }else if(id==='trang-an'){
      for(let j=0;j<5;j++)light(s*10.3,17+j*2.2,2.8,0.42)
    }else if(id==='ruong-bac-thang-sa-pa'){
      light(s*2,-12,4,5.48)
    }else{
      for(let j=0;j<5;j++)light(s*6.6,8+j*3,4.2)
    }
  }
  const surface=new BufferGeometry()
  for(const [name,values,size] of [['position',positions,3],['uv',uv,2],['patchInfo',params,2],['tint',colors,3]]){
    surface.setAttribute(name,new Float32BufferAttribute(values,size))
  }
  surface.setIndex(indices)
  return {scenery,surface,waterIndices}
}

// Walking uses only the water triangles. Keep aerial footprints and light pools out of the foreground.
export function walkingWater(id) {
  if (['ruong-bac-thang-sa-pa','cho-ben-thanh','ngo-mon-hue'].includes(id)) return null
  const {surface,waterIndices}=aerialSurfaces(id,()=>null)
  if (!waterIndices) {surface.dispose();return null}
  surface.setDrawRange(0,waterIndices)
  return surface
}

export function aerialMaterial(){
  const uniforms=UniformsUtils.clone(UniformsLib.fog)
  Object.assign(uniforms,{
    sunDir:{value:new Vector3()},sky:{value:new Color()},sunTint:{value:new Color()},
    phase:{value:0},power:{value:1},night:{value:0},rain:{value:0},shade:{value:0.4},
  })
  return new ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,fog:true,
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec2 patchInfo;
      attribute vec3 tint;
      uniform vec3 sunDir;
      varying vec3 vTint,world;
      varying vec2 local;
      varying float kind;
      void main(){
        kind=patchInfo.x;
        local=uv;
        vTint=tint;
        world=position;
        // Shorten the projection near the horizon to keep it on its receiver.
        world.xz-=sunDir.xz/max(0.63,sunDir.y)*patchInfo.y*0.54;
        vec4 mvPosition=modelViewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 sunDir,sky,sunTint;
      uniform float phase,power,night,rain,shade;
      varying vec3 vTint,world;
      varying vec2 local;
      varying float kind;
      void main(){
        float edge=max(abs(local.x),abs(local.y));
        float radial=dot(local,local);
        vec3 rgb=vTint;
        float alpha=1.;
        if(kind>2.5){
          alpha=night*0.42*pow(max(0.,1.-radial),3.);
        }else if(kind>0.5){
          alpha=shade*(kind<1.5 ? 1.-smoothstep(0.06,1.,radial) : 1.-smoothstep(0.65,1.,edge));
        }else{
          if(kind< -0.5 && (radial>1. || (abs(world.x)<1.21 && world.z> -7.)))discard;
          vec2 p=world.xz;
          // Warp the short crests with a long swell so the glints don't form a grid.
          float drift=sin(dot(p,vec2(0.28,-0.37))+phase*0.38);
          float a=sin(dot(p,vec2(0.63,1.87))+phase+drift*2.2);
          float b=sin(dot(p,vec2(-1.46,0.72))-phase*0.77+a*0.75);
          float fine=sin(dot(p,vec2(1.2,5.1))+a+b+phase*1.41);
          float swell=(0.075+rain*0.04)*(kind< -0.5?0.48:1.);
          vec3 normal=normalize(vec3(swell*(a-b),1.,swell*(b+fine)));
          vec3 eye=normalize(cameraPosition-world);
          float wave=0.;
          if(rain>0.01 && distance(cameraPosition,world)<25.){
            vec2 tile=p*1.65;
            vec2 cell=floor(tile);
            float seed=fract(sin(dot(cell,vec2(12.9898,78.233)))*4375.5);
            float age=fract(phase*1.18+seed);
            vec2 delta=fract(tile)-.5+.19*sin(vec2(21.,37.)*seed);
            float d=length(delta)-age*.32;
            wave=(1.-smoothstep(.0,.042,abs(d)))*(1.-age)*rain;
            normal=normalize(normal+vec3(delta.x,0.,delta.y)*wave*1.75);
          }
          float fresnel=1.-clamp(dot(normal,eye),0.,1.);
          float glint=max(0.,dot(normal,normalize(eye+sunDir)));
          float bank=1.-0.37*smoothstep(0.66,1.,edge);
          rgb=vTint*bank*power*(0.94+0.045*a+0.045*b+0.05*fine);
          rgb=mix(rgb,sky,0.065+0.48*fresnel*fresnel);
          vec2 reflected=reflect(-eye,normal).xz-sunDir.xz;
          float path=max(0.,1.-dot(reflected,reflected)*4.);
          rgb+=sky*wave*.3+sunTint*path*path*(.05+.18*night)*smoothstep(.35,1.85,a+fine)*(1.-rain*.72);
          rgb+=sunTint*power*(0.43*pow(glint,52.)+0.13*smoothstep(2.36,3.42,a+b+fine+drift*0.47));
        }
        gl_FragColor=vec4(rgb,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}
