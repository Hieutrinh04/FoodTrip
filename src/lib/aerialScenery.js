import {addLandmarkDetails} from './aerialLandmarks.js'
import {BufferGeometry, Color, Float32BufferAttribute} from 'three'

// One indexed mesh for distant scenery. Keep it outside the walkable world,
// and use the same seed on every visit, including after a quality change.
export function aerialScenery(id, radius, shadow=()=>{}) {
  let seed = 1709
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = list => list[Math.floor(rand() * list.length)]
  const positions = [], colors = [], indices = [], palette = new Map()
  function vertex(x,y,z,tint,light=1) {
    if (!palette.has(tint)) palette.set(tint,new Color(tint))
    const {r,g,b}=palette.get(tint)
    colors.push(r*light,g*light,b*light)
    positions.push(x,y,z)
    return positions.length/3-1
  }
  function quad(a,b,c,d) { indices.push(a,b,c,a,c,d) }
  function strip(x,z,w,d,y,color,light=1) {
    const l=x-w/2,r=x+w/2,top=z-d/2,end=z+d/2
    quad(vertex(l,y,top,color,light),vertex(l,y,end,color,light),
      vertex(r,y,end,color,light),vertex(r,y,top,color,light))
  }

  // Irregular rings give each canopy its own silhouette and shade the lower leaves.
  function crown(x,y,z,r,h,color,segments=7) {
    const cap=vertex(x,y+h,z,color,1.1)
    const base=vertex(x,y,z,color,0.45)
    const phase=rand()*6
    const ring=[]
    for(let i=0;i<segments;i++){
      const a=phase+i*2*Math.PI/segments, size=r*(0.8+rand()*0.36)
      ring.push(vertex(x+Math.cos(a)*size,y+h*(0.32+rand()*0.29),z+Math.sin(a)*size,color,0.57+rand()*0.3))
    }
    ring.forEach((v,i)=>{
      const next=ring[(i+1)%segments]
      indices.push(cap,next,v,base,v,next)
    })
  }
  const leaves=['#315e43','#427355','#56804b','#6e914f','#456c45','#82944a']
  function tree(x,z,r) {
    const color=pick(leaves)
    shadow(x,z,r*3.1,r*2.8,2*r,0.116,true)
    crown(x,0,z,r*0.16,r*1.8,'#593c29',4)
    crown(x,r*0.7,z,r,r*1.85,color)
    crown(x+r*0.49,r*1.2,z-r*0.3,r*0.72,r*1.63,pick(leaves))
    crown(x-r*0.45,r*0.84,z+r*0.32,r*0.63,r*1.3,color)
  }
  const tiles=['#9a5540','#854735','#6f5144','#b66847','#814b39','#985a40']
  const walls=['#d8b776','#e2c797','#bd9d70','#d8d1b8']
  function house(x,z,w,d,h) {
    const roof=pick(tiles), wall=pick(walls)
    // Hard normals at plaster corners, deep eaves, a ridge cap and recessed shutters.
    shadow(x,z,w+3,d+3,h)
    const rise=Math.min(2,w*0.27)
    for(const side of [-1,1]){
      const X=x+side*w/2,Z=z+side*d/2
      quad(vertex(X,0,z-d/2,wall,0.47),vertex(X,0,z+d/2,wall,0.47),
        vertex(X,h,z+d/2,wall),vertex(X,h,z-d/2,wall))
      quad(vertex(x-w/2,0,Z,wall,0.47),vertex(x+w/2,0,Z,wall,0.47),
        vertex(x+w/2,h,Z,wall),vertex(x-w/2,h,Z,wall))
      indices.push(vertex(x-w/2,h,Z,wall,0.7),vertex(x+w/2,h,Z,wall,0.7),vertex(x,h+rise,Z,wall))
      for(let i=-1;i<=1;i++){
        const mid=z+i*d*0.28, u=X+side*0.025
        quad(vertex(u,h*0.28,mid-0.49,'#604638'),vertex(u,h*0.28,mid+0.49,'#604638'),
          vertex(u,h*0.8,mid+0.49,'#343026'),vertex(u,h*0.8,mid-0.49,'#343026'))
      }
      const lip=X+side*0.42, front=z+d/2+0.35, back=z-d/2-0.35
      quad(vertex(lip,h-0.1,back,roof,0.53),vertex(lip,h-0.1,front,roof,0.53),
        vertex(x,h+rise,front,roof),vertex(x,h+rise,back,roof))
    }
    strip(x,z,0.23,d+0.85,h+rise+0.025,'#735444')
  }

  if(id==='chua-cau'){
    for(const side of [-1,1]){
      strip(side*8.65,0,9.3,184,0.044,'#b9a486')
      strip(side*4.18,0,0.36,184,0.1,'#897965')
      strip(side*11.9,0,2.3,184,0.071,'#90795d')
      strip(side*5.1,0,1.5,184,0.067,'#b7a48b')
      strip(side*5.7,0,0.14,184,0.08,'#897460')
      strip(side*10.55,0,0.14,184,0.08,'#897460')
      for(let i=-45;i<46;i++){
        for(let j=0;j<4;j++)strip(side*(6.35+j*1.2),i*2+(j%2)*0.9,1.18,1.96,0.066,'#b8a486',0.76+rand()*0.22)
      }
      for(let i=-7;i<=7;i++){
        const z=i*12
        strip(side*22.6,z,6.6,11.8,0.035,pick(['#969668','#918369','#818e5b']))
        tree(side*(21.2+rand()*2),z-3,1.6+rand()*1.7)
        if(i%3) house(side*22.5,z+2.2,4.8,4,2+rand()*1.8)
        else tree(side*23,z+2,2.4)
        if(Math.abs(i)>=2) tree(side*6.3,z+rand()*3,1.35+rand()*0.85)
        if(Math.abs(i)===1) {
          const x=side*10.6
          tree(x,z,1.8)
          for(let j=0;j<6;j++) crown(x+Math.cos(j)*1.2,1.95+0.4*Math.sin(j),z+Math.sin(j)*1.2,0.65,0.95,pick(['#bc4562','#dd6b87','#de9e64']))
        }
      }
      // The first two house rows are the detailed street models.
      for(let col=0;col<4;col++){
        const x=side*(39+col*13)
        strip(x,0,10.6,184,0.018,'#667c50')
        for(let row=-9;row<=9;row++){
          const z=row*9.5
          if(row%5===0)continue
          if(rand()<0.64) house(x,z,6+rand()*3,5+rand()*3,3+rand()*4)
          else tree(x,z,3+rand()*2)
          tree(x+side*4.8,z-3.8,1.3+rand()*1.45)
        }
      }
      for(const z of [-90,90]) for(let i=0;i<70;i++){
        tree(side*(6+rand()*80),z+Math.sign(z)*rand()*47,2+rand()*3.8)
      }
    }
  } else {
    addLandmarkDetails(id,radius,{vertex,quad,strip,tree,crown,shadow,house,rand,pick})
  }
  const mesh=new BufferGeometry()
  mesh.setAttribute('position',new Float32BufferAttribute(positions,3))
  mesh.setAttribute('color',new Float32BufferAttribute(colors,3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  mesh.computeBoundingSphere()
  return mesh
}
