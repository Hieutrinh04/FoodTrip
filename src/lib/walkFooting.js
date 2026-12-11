import { blocked, floorAt } from './walk.js'

const UPPER = 0.22, LOWER = Math.hypot(0.235,0.055), REST = Math.atan2(0.055,0.235)
export const WALK_LEG_REACH = UPPER + LOWER - 0.002
const clamp = (x,a,b)=>Math.max(a,Math.min(b,x))
const cycle = phase=>((phase%(Math.PI*2))+Math.PI*2)%(Math.PI*2)/(Math.PI*2)
export const createWalkFoot = ()=>({valid:false,planted:false,released:false,wasStance:false,x:0,y:0,z:0,nx:0,ny:1,nz:0,yaw:0})
const angle = (a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
const ease = t=>t*t*(3-2*t)

export const createWalkRest = ()=>({active:-1,next:0,elapsed:0,goal:createWalkFoot(),from:createWalkFoot(),sample:createWalkFoot()})
export function resetWalkRest(state) {state.active=-1;state.elapsed=0}

/** Settle one foot at a time after braking, or step around the support foot
 * during a stationary turn. World-space support anchors never slide. */
export function updateWalkRest(state,feet,world,root,dt,motion=true) {
  dt=clamp(dt,0,.1)
  // Every foot enters a fresh takeoff on resume, including a support foot
  // already aligned with its resting position and needing no settling step.
  for(const foot of feet)foot.wasMoving=false
  const sin=Math.sin(root.yaw),cos=Math.cos(root.yaw)
  if(!motion){
    resetWalkRest(state)
    for(let i=0;i<2;i++){
      const side=i===0?-1:1,foot=feet[i]
      foot.valid=footSupport(world,root.x+cos*side*.095+sin*.055,root.z-sin*side*.095+cos*.055,root.y,root.yaw,foot)
      foot.planted=foot.valid;foot.wasStance=true;foot.wasMoving=false
    }
    return false
  }
  if(state.active<0){
    for(let n=0;n<2;n++){
      const i=(state.next+n)%2,side=i===0?-1:1,foot=feet[i]
      const valid=footSupport(world,root.x+cos*side*.095+sin*.055,root.z-sin*side*.095+cos*.055,root.y,root.yaw,state.goal)
      if(!valid)continue
      if(!foot.valid){Object.assign(foot,state.goal);foot.valid=foot.planted=true;foot.wasStance=true;foot.wasMoving=false;continue}
      if(foot.planted&&Math.hypot(foot.x-state.goal.x,foot.z-state.goal.z)<.035&&Math.abs(foot.y-state.goal.y)<.015&&Math.abs(angle(foot.yaw,root.yaw))<.28)continue
      state.active=i;state.elapsed=0
      Object.assign(state.from,foot)
      // A lifted stopping foot lands sooner; a pivot gets a clear small step.
      state.duration=foot.planted?.22:.16
      foot.planted=false
      break
    }
  }
  if(state.active<0)return false
  const foot=feet[state.active],from=state.from,to=state.goal
  state.elapsed+=dt
  const t=clamp(state.elapsed/state.duration,0,1),u=ease(t)
  foot.x=from.x+(to.x-from.x)*u;foot.z=from.z+(to.z-from.z)*u
  foot.y=from.y+(to.y-from.y)*u+Math.sin(t*Math.PI)*(.065+Math.abs(to.y-from.y)*.5)
  foot.yaw=from.yaw+angle(from.yaw,to.yaw)*u
  foot.nx=from.nx+(to.nx-from.nx)*u;foot.ny=from.ny+(to.ny-from.ny)*u;foot.nz=from.nz+(to.nz-from.nz)*u
  const normal=Math.hypot(foot.nx,foot.ny,foot.nz)
  foot.nx/=normal;foot.ny/=normal;foot.nz/=normal
  foot.valid=true;foot.planted=false;foot.wasMoving=false
  if(t===1){
    Object.assign(foot,to);foot.valid=foot.planted=true;foot.wasStance=true;foot.released=false;foot.wasMoving=false
    state.next=1-state.active;state.active=-1
    state.steps=(state.steps??0)+1
  }
  return true
}

/** Sample authored surfaces, never arbitrary overhead meshes. A planted sole
 * fits inside one tread instead of bridging a riser. Output is reused. */
export function footSupport(world,x,z,fromY,yaw,out,settle=true) {
  let ground=world.water?null:0, surface=null
  for(const f of world.floors){
    const y=floorAt(f,x,z)
    if(y!=null&&y<=fromY+0.35&&(ground==null||y>=ground)){ground=y;surface=f}
  }
  if(ground==null||ground<fromY-.6)return false
  if(settle&&surface?.steps){
    const axis=surface.along==='x'?'x':'z', i=axis==='x'?0:1, low=surface.rect[i], high=surface.rect[i+2]
    const rise=Math.abs(surface.y[1]-surface.y[0])/surface.steps
    const step=clamp(Math.round((ground-Math.min(surface.y[0],surface.y[1]))/rise)-1,0,surface.steps-1)
    const forward=surface.y[1]>surface.y[0]
    const a=low+(high-low)*(forward?step/surface.steps:1-(step+1)/surface.steps)
    const b=a+(high-low)/surface.steps
    const extent=axis==='x'?Math.abs(Math.sin(yaw))*.115+Math.abs(Math.cos(yaw))*.075:Math.abs(Math.cos(yaw))*.115+Math.abs(Math.sin(yaw))*.075
    if(b-a<2*(extent+.008))return false
    if(axis==='x')x=clamp(x,a+extent+.008,b-extent-.008)
    else z=clamp(z,a+extent+.008,b-extent-.008)
  }
  if(blocked(world,x,z,ground,.115,.14))return false
  let nx=0,nz=0,ny=1
  if(surface&&!surface.steps&&Array.isArray(surface.y)){
    const i=surface.along==='x'?0:1, slope=(surface.y[1]-surface.y[0])/(surface.rect[i+2]-surface.rect[i])
    ny=1/Math.hypot(1,slope)
    if(i===0)nx=-slope*ny;else nz=-slope*ny
  }
  out.x=x;out.z=z;out.y=ground+.045/ny;out.ground=ground
  out.nx=nx;out.ny=ny;out.nz=nz;out.yaw=yaw
  return true
}

/** Hold a stance foot in world space; release before overextending the leg.
 * Swing feet clear the sampled tread and never pretend to support water. */
export function updateWalkFoot(foot,world,root,hip,phase,weight,moving,airborne,side,motion=true,dt=0,style) {
  const t=cycle(phase), stance=!moving||!motion||t<.5
  if(moving&&!foot.wasMoving)foot.startAge=0
  foot.startAge=(foot.startAge??0)+clamp(dt,0,.1);foot.wasMoving=moving
  if(airborne){foot.valid=foot.planted=false;foot.wasStance=false;return foot}
  if(stance&&!foot.wasStance)foot.released=false
  if(!moving)foot.released=false
  if(!stance)foot.planted=false
  const headingDelta=Math.abs(Math.atan2(Math.sin(root.yaw-foot.yaw),Math.cos(root.yaw-foot.yaw)))
  if(foot.planted&&(Math.hypot(hip.x-foot.x,hip.y-foot.y,hip.z-foot.z)>WALK_LEG_REACH||headingDelta>.65)){
    foot.planted=false;foot.released=moving
  }
  foot.wasStance=stance
  if(foot.planted&&motion){foot.valid=true;return foot}
  const swing=clamp((t-.5)*2,0,1), blend=swing*swing*(3-2*swing)
  const run=clamp(style?.run??0,0,1),corner=clamp(style?.corner??0,0,1)
  const reach=.18+.025*run-.045*corner
  const forward=moving&&motion?(stance?.055+(.105+.015*run-.025*corner)*weight:-reach+2*reach*blend):.055
  const sin=Math.sin(root.yaw),cos=Math.cos(root.yaw)
  const x=root.x+cos*side*.095+sin*forward,z=root.z-sin*side*.095+cos*forward
  const oldX=foot.x,oldY=foot.y,oldZ=foot.z,oldYaw=foot.yaw,starting=foot.valid&&!foot.planted&&dt>0&&moving&&motion&&foot.startAge<.12
  // Toe direction also eases across repeated turns and the ±pi seam. Choose
  // it before sampling, so a planted shoe still fits its actual stair tread.
  const toeYaw=foot.valid&&dt>0&&moving&&motion?oldYaw+clamp(angle(oldYaw,root.yaw)*(1-Math.exp(-dt*18)),-8*dt,8*dt):root.yaw
  foot.valid=footSupport(world,x,z,root.y,toeYaw,foot,stance&&!foot.released)
  if(!foot.valid)foot.valid=footSupport(world,hip.x,hip.z,root.y,toeYaw,foot)
  if(!foot.valid){foot.planted=false;return foot}
  if(moving&&motion&&(!stance||foot.released))foot.y+=Math.max(foot.released?.055:0,Math.sin(swing*Math.PI)*(.12+.015*run+.015*corner))
  foot.y=Math.min(foot.y,Math.max(foot.ground+.045/foot.ny,hip.y-.04))
  foot.planted=stance&&!foot.released&&motion&&Math.hypot(hip.x-foot.x,hip.y-foot.y,hip.z-foot.z)<=WALK_LEG_REACH
  if(stance&&moving&&motion&&!foot.planted){
    foot.released=true
    foot.y=Math.min(Math.max(foot.y,foot.ground+.1/foot.ny),Math.max(foot.ground+.045/foot.ny,hip.y-.04))
  }
  if(starting){
    const blend=ease(clamp(foot.startAge/.12,0,1))
    foot.x=oldX+(foot.x-oldX)*blend;foot.y=oldY+(foot.y-oldY)*blend;foot.z=oldZ+(foot.z-oldZ)*blend
    foot.yaw=oldYaw+angle(oldYaw,foot.yaw)*blend
    foot.planted=false
  }
  return foot
}

/** Two-bone solve in the pelvis frame; the shoe's existing forward offset is
 * included in the lower segment. Angles use a ZXY hip and the current knee. */
export function solveWalkLeg(x,y,z,out) {
  const distance=Math.hypot(x,y,z), reach=clamp(distance,.07,WALK_LEG_REACH)
  const bend=Math.acos(clamp((reach*reach-UPPER*UPPER-LOWER*LOWER)/(2*UPPER*LOWER),-1,1))
  out.roll=Math.atan2(x,-y)
  out.hip=Math.atan2(-z,Math.hypot(x,y))-Math.atan2(LOWER*Math.sin(bend),UPPER+LOWER*Math.cos(bend))
  out.knee=bend+REST;out.error=Math.abs(distance-reach)
  return out
}
