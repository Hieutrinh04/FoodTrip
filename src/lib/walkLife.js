import { spawnOf } from './walk.js'
import { rayBox } from './walkCamera.js'

const doors = {
  'chua-mot-cot': [1.51, 3.4, 1.1, 1.68],
  'ruong-bac-thang-sa-pa': [-11.48, 5.4, 1.4, 2.1],
  'trang-an': [-20.99, .4, 1.6, 2],
}

export function withGuide(scene) {
  const start=spawnOf(scene)
  const [x,z]=scene.guideAt ?? [start.x+1.65,start.z-2], y=start.y
  return {...scene, guidePosition:{x,y,z}, walls:[...scene.walls,[x-.22,z-.22,x+.22,z+.22,y,y+1.35]]}
}

export function fixtures(id, scene) {
  const {x,y,z}=scene.guidePosition ?? withGuide(scene).guidePosition
  const items = [{kind:'talk', x,y,z, approach:[x,z+1.2], yaw:Math.PI}]
  for (const [type,x,z,yaw=0,y=0] of scene.decor) {
    if (type === 'bench') items.push({ kind:'sit', x,z,y,yaw, approach:[x+Math.sin(yaw),z+Math.cos(yaw)] })
  }
  if (doors[id]) {
    const [z,y,width,height] = doors[id]
    items.push({kind:'door', x:0,z,y,width,height,yaw:Math.PI,approach:[.1,z+.43]})
  }
  if (id === 'trang-an') items.push({kind:'boat',x:2.55,z:15.95,y:.4,yaw:Math.PI,approach:[2.55,18.65]})
  return items.map((item,i)=>({...item,id:'life-'+i}))
}

export function pickFixture(origin, direction, scene, items) {
  let distance = Infinity, selected
  for (const item of items) {
    const {kind,x,z,y,yaw,width,height} = item
    const w = kind==='door'?width/2:kind==='boat'?.68:kind==='sit'?.32+.52*Math.abs(Math.cos(yaw)):.34
    const d = kind==='boat'?2:kind==='sit'?.32+.52*Math.abs(Math.sin(yaw)):kind==='door'?.1:.34
    const hit = rayBox(origin,direction,{rect:[x-w,z-d,x+w,z+d],y0:kind==='boat'?0:y,y1:y+(height??(kind==='talk'?1.52:.86))},distance,0)
    if (hit != null && hit < distance) { distance=hit; selected=item }
  }
  if (!selected) return null
  for (const [a,b,c,d,y0=-Infinity,y1=Infinity] of scene.walls) {
    if (selected.kind==='talk' && scene.guidePosition && a===selected.x-.22 && b===selected.z-.22) continue
    if (rayBox(origin,direction,{rect:[a,b,c,d],y0,y1},distance,0)!=null) return null
  }
  return selected
}

export function paddle(job) {
  if (job?.kind==='boat' && job.active && !job.leaving && job.offset<13)
    job.strokes=Math.min(3,job.strokes+1)
}

// Keep the physics position on safe ground while the rendered rider boards or sits.
export function lifeFrame(job, ground, dt, motion) {
  job.age += dt
  if (job.kind==='door' && job.age>1.85) job.leaving=true
  if (job.kind==='boat' && (job.leaving || job.strokes>0) && job.blend>=1) {
    const amount=Math.min(dt*1.22,1-job.phase)
    const travel=amount+.09*(Math.sin(job.phase*2*Math.PI)-Math.sin((job.phase+amount)*2*Math.PI))
    job.phase+=amount
    job.offset=Math.max(0,Math.min(13,job.offset+travel*(job.leaving?-2.9:1.8)))
    if (job.phase>=1 || (job.leaving && !job.offset)) {
      job.phase=0
      job.strokes=job.offset>=13?0:Math.max(0,job.strokes-1)
    }
  }
  const exit=job.leaving && !job.offset
  job.blend=motion?Math.min(1,Math.max(0,job.blend+dt*(exit?-2.4:1.65))):exit?0:1
  if (exit && !job.blend) return null
  const t=job.blend**2*(3-2*job.blend)
  job.weight=t
  if (job.kind!=='boat' && job.kind!=='sit') return ground
  job.bob=job.kind==='boat' && motion?.028*Math.sin(job.age*2.3):0
  const y=job.kind==='boat'?.025+job.bob:job.y+.045
  return {x:ground.x+(job.x-ground.x)*t,z:ground.z+(job.z-job.offset-ground.z)*t,
    y:ground.y+(y-ground.y)*t+(job.kind==='boat'?.23:.09)*Math.sin(t*Math.PI)}
}

export function guideReply(landmark, lang, question, index) {
  const vi=lang==='vi', key=vi?'vi':'en'
  const text=question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  if (/chao|hello|^hi\b/.test(text)) return vi?'Chào bạn! Mình là An, người dẫn đường ở '+landmark.name.vi+'.':'Hi! I’m An, your guide at '+landmark.name.en+'.'
  if (/lich su|nam nao|history|when|xay dung/.test(text)) return landmark.era[key]+' · '+landmark.blurb[key]
  if (/thu vi|dac biet|fact|ke them|more/.test(text) && landmark.facts.length) return landmark.facts[index%landmark.facts.length][key]
  if (/gioi thieu|about|noi nay|o dau/.test(text)) return landmark.blurb[key]
  return vi?'Mình có thể giới thiệu nơi này, kể về lịch sử hoặc chia sẻ điều thú vị. Bạn muốn nghe gì?':'Ask me about this place, its history or a fun fact.'
}

// Match explicit requests only. Keep the current recording for ambiguous questions.
export function requestedStop(scene, question) {
  const text=question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase()
  const topics={
    lantern:/tha den|hoa dang|lantern/,
    incense:/thap huong|ban tho|incense|mieu/,
    photo:/chup anh|chup hinh|goc chup|photo/,
    fire:/phun lua|phun nuoc|fire/,
    flute:/tieng sao|thoi sao|flute/,
    drum:/danh trong|tieng trong|drum/,
    food:/am thuc|mon an|an gi|food/,
  }
  return scene.spots.find(spot=>topics[spot.kind]?.test(text))
}
