import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { WALK_PLANTING } from '../data/walkDetails.js'

// Accent flowers and seed heads around the existing beds. Keep the centre
// paths, piers and boat channel clear. Dimensions are in scene metres.
const palette={
  'chua-mot-cot':['#f599af','#ffe0cb'],
  'ngo-mon-hue':['#d28ceb','#fcf2d0'],
  'cau-rong':['#ff9c52','#ffe590'],
  'chua-cau':['#f9558a','#ffb5c9'],
  'thap-ba-ponagar':['#fff5db','#ffc03f'],
  'cho-ben-thanh':['#ffb329','#ff6442'],
  'trang-an':['#edd2a2','#fff1c9'],
  'ruong-bac-thang-sa-pa':['#ffb9cb','#f8eee0'],
}

export function plantingBeds(id) {
  const beds=[...WALK_PLANTING[id]]
  for(const s of [-1,1]) {
    if(id==='trang-an') {
      for(const z of [3,12,16]) beds.push([s*1.46,.04,z,.12,.91])
      beds.push([s*8.3,.05,17.3,.48,.34])
    }
    if(id==='chua-mot-cot') beds.push([s*4.6,.17,6.6,1.65,.29])
    if(id==='chua-cau') beds.push([s*8.6,.02,2.34,1.25,.18],[s*8.6,.02,-2.34,1.25,.18])
    if(id==='chua-cau') for(const z of [-13,-8,10,16]) beds.push([s*3.78,.07,z,.2,1.2])
    if(id==='cau-rong') beds.push([s*8,.03,17.5,2.3,.46])
    if(id==='ngo-mon-hue') beds.push([s*9,.03,21,1.8,.42])
    if(id==='cho-ben-thanh') beds.push([s*16,.02,17.4,1.6,.3])
    if(id==='ruong-bac-thang-sa-pa') beds.push([s*4.2,.02,13,1.8,.9])
    if(id==='thap-ba-ponagar') beds.push([s*6,.03,20,1.2,.7])
  }
  return beds
}

export function meadowGeometry(id, low) {
  const positions=[], colors=[], bends=[], indices=[]
  const reed=id==='trang-an'
  const shade=new Color(), tip=new Color('#b4c95a')
  let seed=id.length*1721
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function vertex(x,y,z,tint,bend) {
    positions.push(x,y,z)
    colors.push(tint.r,tint.g,tint.b)
    bends.push(bend)
  }
  for(const [cx,y,cz,w,d] of plantingBeds(id)){
    const count=low?10:20
    for(let i=0;i<count;i++){
      const a=random()*Math.PI*2, r=Math.sqrt(random())
      const x=cx+w*r*Math.cos(a), z=cz+d*r*Math.sin(a)
      const h=(.54+.46*random())*(reed?1.16:.69)
      const leaves=low?4:7
      for(let j=0;j<leaves;j++){
        const angle=j*2.4+a, dx=Math.cos(angle), dz=Math.sin(angle)
        const len=h*(.42+.55*random()), width=reed?.021:.048
        const reach=j===0?0:len*(.37+random()*.53)
        const base=positions.length/3
        shade.set(j%2?'#426633':'#547442').multiplyScalar(.76+random()*.32)
        vertex(x,y-.04,z,shade,0)
        const mx=x+dx*reach*.24, mz=z+dz*reach*.24
        shade.multiplyScalar(1.45)
        vertex(mx-width*dz,y+len*.58,mz+width*dx,shade,len*.31)
        vertex(mx+width*dz,y+len*.58,mz-width*dx,shade,len*.31)
        shade.lerp(tip,.32)
        vertex(x+reach*dx,y+(j===0?h:len*.82),z+reach*dz,shade,j===0?h:len)
        indices.push(base,base+1,base+2,base+2,base+1,base+3)
      }
      if(i%3===0) continue
      const petal=palette[id][i%2], size=reed?.035:.072
      const start=positions.length/3
      vertex(x,y+h,z,shade.set('#f4b43f'),h)
      for(let k=0;k<10;k++){
        const angle=a+k*Math.PI/5, radius=k%2?size:size*.45
        vertex(x+Math.cos(angle)*radius,y+h+(k%2?(reed?.16:.043):.012),z+Math.sin(angle)*radius,
          shade.set(petal).multiplyScalar(k%2?1:.67),h)
        indices.push(start,start+k+1,start+1+(k+1)%10)
      }
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.setAttribute('bend',new Float32BufferAttribute(bends,1))
  geometry.setIndex(indices)
  return geometry
}
