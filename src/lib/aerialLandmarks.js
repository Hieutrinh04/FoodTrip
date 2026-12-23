import {trangAnLayout} from './walkLandscapeLayout.js'
import {roofHeight} from './landmarkGeometry.js'

const sides = [-1, 1]
const tau = Math.PI * 2

// All measurements use the local coordinate system of the corresponding Walkable.
// Emit faces into the same indexed buffer, never a scene node per tile or plant.
export function addLandmarkDetails(id, radius, tools) {
  const {vertex, quad, strip, tree, crown, shadow, house, rand, pick} = tools
  function block(x,y,z,w,h,d,tint,cap=tint) {
    const corners=[[-1,-1],[-1,1],[1,1],[1,-1]]
    for(let i=0;i<4;i++){
      const [ax,az]=corners[i], [bx,bz]=corners[(i+1)%4]
      const a=x+ax*w/2,b=x+bx*w/2,c=z+az*d/2,e=z+bz*d/2
      quad(vertex(a,y,c,tint,0.54),vertex(b,y,e,tint,0.54),
        vertex(b,y+h,e,tint),vertex(a,y+h,c,tint))
    }
    strip(x,z,w,d,y+h,cap)
  }

  // Curved ribbons follow the roof profile, field contours and garden borders.
  function ribbon(n,point,tint) {
    let a,b
    for(let i=0;i<=n;i++){
      const c=vertex(...point(i/n,0),tint),d=vertex(...point(i/n,1),tint)
      if(i)quad(a,b,d,c)
      a=c;b=d
    }
  }
  function ellipse(x,y,z,rx,rz,width,tint){
    ribbon(48,(t,k)=>[x+(rx+k*width)*Math.cos(t*tau),y,z+(rz+k*width)*Math.sin(t*tau)],tint)
  }
  function roof(x,y,z,width,depth,height,lift,gable,trim){
    const shape={width,depth,height,lift,gable}
    const top=(u,v)=>[x+u,y+roofHeight(u,v,shape)+0.065,z+v]
    const ridge=gable?width:Math.max(0,width-depth)
    if(ridge>0)block(x,y+height,z,ridge,0.17,0.28,trim)
    for(const s of sides){
      ribbon(32,(t,k)=>top(width*(t-0.5),s*(depth/2-k*0.18)),trim)
      if(!gable){
        for(const f of sides)ribbon(18,(t,k)=>top(s*(ridge/2+t*(width-ridge)/2-k*0.13),f*t*depth/2),trim)
      }
      for(const f of sides){
        const u=s*(width/2-0.12),v=f*(depth/2-0.1)
        crown(x+u,top(u,v)[1]-0.15,z+v,0.16,0.55,trim,5)
      }
    }
    if(gable){
      for(let u=-width/2+0.6;u<width/2;u+=1.45){
        ribbon(24,(t,k)=>top(u+k*0.075,depth*(t-0.5)),trim)
      }
    }
  }
  function bed(x,z,w,d,y=0.07){
    strip(x,z,w+0.44,d+0.44,y,'#a49272')
    strip(x,z,w,d,y+0.035,'#537747')
    for(let i=0;i<Math.floor(w*d/2);i++){
      const px=x+(rand()-0.5)*(w-0.7),pz=z+(rand()-0.5)*(d-0.7)
      crown(px,y,pz,0.42+rand()*0.46,0.5+rand()*0.5,pick(['#5d893c','#487447','#88a142']),5)
      if(i%3===0)crown(px,y+0.5,pz,0.32,0.4,pick(['#df7e60','#f6c24c','#b53d5b']),5)
    }
  }
  function avenue(x,z,w,d){
    strip(x,z,w,d,0.045,'#686d6d')
    const vertical=d>w
    for(let i=2;i<Math.max(w,d);i+=4){
      strip(vertical?x:x-w/2+i,vertical?z-d/2+i:z,vertical?0.12:2,vertical?2:0.12,0.07,'#e5dcb5')
    }
  }
  function suburb(inner,outer,spacing,skip=()=>false){
    for(let i=-outer;i<=outer;i+=spacing)for(let j=-outer;j<=outer;j+=spacing){
      const r=Math.hypot(i,j)
      if(r<inner || r>outer || skip(i,j))continue
      const x=i+rand()-0.5,z=j+rand()-0.5
      if(rand()<0.66)house(x,z,spacing*0.62,spacing*0.69,3+rand()*5)
      else tree(x,z,2+rand()*2.5)
      tree(i+spacing*0.41,j+spacing*0.39,1.4+rand()*1.2)
    }
  }

  function pagoda(){
    roof(0,5.85,0,5.8,5.8,1.7,0.75,false,'#b8a074')
    roof(0,3.8,-30,14,8.6,2.6,1,false,'#8f7556')
    roof(0,5.8,-30,8,5,1.8,0.7,false,'#a88e61')
    for(const s of sides){
      for(let i=-7;i<=7;i++){
        for(const [x,z] of [[s*7.32,i],[i,s*7.32]]){
          if(z>7 && Math.abs(x)<1.5)continue
          block(x,0.5,z,Math.abs(x)>7?0.65:0.97,0.09,Math.abs(x)>7?0.97:0.65,'#afab94')
        }
      }
      for(const f of sides){
        bed(s*11.4,f*7.8,4.2,6)
        tree(s*13.6,f*10.4,2.55)
        tree(s*7.4,f*14.2,2.25)
        for(let i=0;i<14;i++){
          const x=s*(2.8+rand()*3.7),z=f*(2.5+rand()*4)
          crown(x,0.17,z,0.36,0.08,'#528044',8)
          if(i%3===0)crown(x,0.24,z,0.17,0.32,'#e592a0')
        }
      }
      for(let j=0;j<11;j++)strip(s*1.65,10+j,0.2,0.94,0.05,'#997857')
    }
    ellipse(0,0.046,0,15.3,15.3,0.32,'#978162')
    ellipse(0,0.046,0,18.3,18.3,0.32,'#978162')
    suburb(radius+19,90,10)
  }

  function citadel(){
    roof(0,8.5,-2,25,8.6,1.8,0.7,true,'#8fa77c')
    roof(0,10.8,-2,14,5.6,1.5,0.6,true,'#ffcb51')
    for(const s of sides){
      roof(16*s,7.2,7,9.4,11.4,1.6,0.6,false,'#89a78b')
      // Keep the reflecting pools beyond the courtyard and its existing trees.
      for(const f of sides){
        const z=f>0?24:-26
        strip(s*55,z,21,16,0.052,'#987957')

        for(let j=0;j<75;j++){
          const x=s*(45.6+rand()*18.8),pz=z+rand()*14-7
          strip(x,pz,0.4+rand()*1.2,0.064,0.105,'#89a995')
          if(j%4===0)crown(x,0.092,pz,0.55,0.14,'#7b9e49')
        }
        for(let j=0;j<6;j++){
          tree(s*38.5,z-9+j*3.7,1.7+rand())
          tree(s*(44+j*4),f*12,2+rand())
        }
        for(const x of [13,24,32])strip(s*x,z,6,15,0.055,'#84914f')
      }
      for(let j=0;j<36;j++){
        const z=-38+j*2.15
        if(z>-7 && z<3)continue
        strip(s*3,z,5.88,2.1,0.045,j%2?'#b19170':'#bea37d')
        block(s*6.05,0,z,0.23,0.24,2.12,'#aa8763')
      }
      for(let j=0;j<9;j++){
        bed(s*(9+j*5.8),-38,4,2.3)
        tree(s*(9+j*5.8),39,2.05)
      }
    }
    suburb(65,117,13,(x,z)=>Math.abs(z)<7 || (z>40 && z<66) || Math.abs(x)<12)
  }

  function dragon(){
    for(const side of sides){
      // Gold arch ribs and suspension hangers follow the centreline of the dragon.
      for(let z=-13;z<=12;z+=1.6){
        const top=3.3+6.4*Math.abs(Math.sin(Math.PI*(z+14.5)/28*2.5))
        if(top<4.3)continue
        block(side*0.37,3.45,z,0.09,top-3.45,0.1,'#ca9528')
      }
      strip(side*3.66,0,0.56,28,3.05,'#bda98b')
      strip(side*3.29,0,0.09,28,3.06,'#ffedb0')
      strip(0,side*17.6,240,6.4,0.045,'#c3b392')
      // Planted median and smaller access streets along both embankments.
      strip(0,side*38.5,235,4.7,0.04,'#788552')
      for(let j=-12;j<=12;j++){
        const x=j*9
        if(j%4===0)strip(x,side*39,5,7,0.063,'#626869')
        else tree(x,side*38.5,1.7+rand()*0.7)
      }
      avenue(0,side*32,240,8)
      avenue(0,side*25,8,6)
      for(const f of sides){
        for(let j=0;j<13;j++){
          const x=f*(9+j*8)
          tree(x,side*23.8,1.8+rand()*1.25)
          if(j%2===0)bed(x,side*19,5,2.2)
          if(j%3===0){
            strip(x,side*11.9,2.4,4.8,0.26,'#735342')
            for(let k=0;k<7;k++)strip(x,side*(10+k*0.6),2.4,0.48,0.3,'#b28b61')
          }
        }
        for(let j=0;j<7;j++)strip(f*5.4,side*(29+j),2.6,0.45,0.09,'#e3deca')
      }
    }
    suburb(50,132,12,(_,z)=>Math.abs(z)<75)
  }

  function ponagar(){
    for(const [x,z,y,w,h] of [[0,-6,12,6.4,10],[-9,-8,3,5,12],[8.5,-7,3,4,9.5],[8,-13.5,3,4,7.5]]){
      let level=y
      for(const [width,height] of [[1,0.5],[0.8,0.17],[0.62,0.14],[0.46,0.1]]){
        const edge=w*width/2, rise=h*height
        for(const s of sides){
          for(const k of [-0.72,0,0.72]){
            block(x+s*edge,level,z+k*edge,0.15,rise*0.89,edge*0.22,'#b16240')
            block(x+k*edge,level,z+s*edge,edge*0.22,rise*0.89,0.15,'#b16240')
          }
          block(x+s*edge,level+rise,z,0.18,0.12,2*edge,'#ac6a45')
          block(x,level+rise,z+s*edge,2*edge,0.12,0.18,'#ac6a45')
        }
        level+=rise
      }
    }
    for(let i=0;i<13;i++)strip(0,11+i,4.8,0.95,0.065,i%2?'#bc7958':'#b27150')
    for(const s of sides){
      bed(s*7,0,5,2,3.08)
      bed(s*7,16,3,8)
      for(let j=0;j<10;j++)tree(s*(17+rand()*5),j*4-19,1.9+rand()*1.9)
      for(let j=0;j<22;j++){
        const x=s*(5+rand()*85)
        tree(x,-30+rand()*6,1.6+rand()*2.5)
        strip(x,-57,1.4,0.15,0.08,'#e6d5a3')
      }
    }
    suburb(39,110,11,(_,z)=>z< -32 || (z>30&&z<55))
  }

  function market(){
    for(const z of [-17.25,-4.75]){
      roof(0,5.5,z,37,13.4,2.6,0.2,true,'#94523b')
      // Long clerestories punctuate the two market halls.
      for(let i=-2;i<=2;i++){
        const x=i*6.7
        block(x,7.76,z,5.85,0.84,1.75,'#734938','#aa593e')
        for(const f of sides){
          for(let j=-3;j<=3;j++)block(x+j*0.74,7.93,z+f*0.9,0.57,0.43,0.08,'#467071')
          block(x,8.57,z+f*0.42,6.1,0.15,1.42,'#b97756')
        }
      }
    }
    roof(0,14,4.5,8,5.4,2.4,0.3,false,'#dec291')
    for(const s of sides){
      for(let i=0;i<3;i++)block(s*(3.2+i*0.13),10,4.5,0.15,4.12,4.43,'#c09d67')
      for(let i=0;i<7;i++){
        const z=-21+i*3.8
        const x=s*20.5
        const fabric=pick(['#a35132','#23685e','#c79437','#805356'])
        for(const k of sides)block(x,0,z+k*1.38,0.12,2.45,0.13,'#624035')
        for(let j=0;j<7;j++)strip(x,z+(j-3)*0.46,3.2,0.46,2.5,j%2?fabric:'#e7d4b4')
        block(x,0,z,1.9,0.82,2.7,'#875430')
      }
      for(const z of [11,21])bed(s*16,z,10,4)
      for(let i=-3;i<=3;i++)tree(s*30,i*7,2.4+rand())
      for(let i=0;i<10;i++)tree(s*(5+i*2.4),-31,1.65+rand())
    }
    ellipse(0,0.05,0,40,40,1.3,'#958473')
    for(let j=0;j<9;j++)ellipse(0,0.054,18,2+j*0.73,2+j*0.73,0.18,j%2?'#8a705a':'#c79362')
    suburb(92,145,14,(x,z)=>Math.abs(x+34)<10&&Math.abs(z+96)<12)
  }

  function basin(){
    const {karsts,paddies}=trangAnLayout()
    // Rounded banks taper into the water inside the first boat lane.
    for(const p of paddies){
      for(let j=0;j<12;j++){
        const a=tau*j/12
        const x=p.x+Math.sin(p.rot)*Math.cos(a)*p.d*0.42+Math.cos(p.rot)*Math.sin(a)*p.w*0.47
        const z=p.z+Math.cos(p.rot)*Math.cos(a)*p.d*0.42-Math.sin(p.rot)*Math.sin(a)*p.w*0.47
        crown(x,-0.48,z,1.36,0.92+rand()*0.5,pick(['#789044','#526e35','#8d9947']))
      }
    }
    for(const {x,z,r,h,seed} of [...karsts,{x:0,z:-9,r:6.5,h:24,seed:13}]){
      if(h!==24 || x!==0)shadow(x,z,2.9*r,2.8*r,h*0.75,0.094,true)
      for(let j=0;j<22;j++){
        const a=j*2.4,t=j<9?0:0.78+rand()*0.2
        const spread=r*(t?0.64*((1-t)/0.25)**0.28:0.92)
        const px=x+r*0.14*t*Math.sin(seed)+spread*Math.sin(a)
        const pz=z+spread*Math.cos(a)
        crown(px,h*t-0.75,pz,r*(0.22+rand()*0.16),2.2+rand()*2.6,
          pick(['#486737','#3b633a','#638346','#346049']))
      }
    }
    roof(0,3.7,-24,8.4,8,1.8,0.7,false,'#aa8d5b')
    for(const side of sides){
      // Moorings outside the existing sampans, with wooden pontoons and steps.
      for(let i=0;i<19;i++)block(10.25*side,0.17,17+i*0.49,2.6,0.22,0.465,'#7c5236','#b0865d')
      for(let i=0;i<5;i++)block(11.55*side,0,17+i*2.2,0.28,0.98,0.28,'#543824')
      bed(side*5.8,-24,2.1,7,0.46)
      for(let j=0;j<17;j++){
        const z=-30+j*0.88
        crown(side*(8+rand()),-0.27,z,0.75+rand(),0.76+rand(),'#656957')
        crown(side*(8.4+rand()),0.16,z,0.72,1.1+rand(),pick(['#3d7043','#69843d']))
      }
      for(let i=0;i<12;i++){
        const x=side*(16+rand()*13),z=rand()*46-22
        for(let j=0;j<17;j++){
          const px=x+rand()*3,pz=z+rand()*3
          crown(px,0.09,pz,0.22+rand()*0.33,0.079,'#72994a',6)
          if(j%6===0)crown(px,0.15,pz,0.14,0.22,'#e9adab',5)
        }
      }
    }
    for(let i=0;i<22;i++)strip(0,6.55+i*0.51,2.56,0.045,0.43,'#523928')
    for(let i=0;i<170;i++){
      const a=i*2.4,r=65+rand()*50,x=Math.cos(a)*r,z=Math.sin(a)*r
      const h=4+rand()*9
      crown(x,-1,z,7+rand()*4,h,'#50695b')
      crown(x,h*0.42,z,5+rand()*2,h*0.71,'#456e48')
    }
  }

  function highlands(){
    roof(0,7.8,-13.5,7.2,5.8,1.8,0.2,true,'#684633')
    for(const s of sides){
      for(let i=0;i<5;i++)block(s*3.4,5.4,-15.7+i*1.14,0.13,1.05,0.13,'#855435')
      block(s*3.4,6.18,-13.45,0.13,0.13,4.9,'#a1734a')
    }
    // Preserve the staircase cutout while tracing the six existing rice terraces.
    for(let i=0;i<6;i++){
      const rx=24-3.6*i,rz=18-2.6*i,y=0.9*(i+1)
      for(let j=0;j<5;j++){
        const inset=j*0.46
        const cut=Math.asin(1.3/(rx-inset))
        ribbon(96,(t,k)=>{
          const a=cut+t*(tau-2*cut),dist=inset+k*(j?0.09:0.23)
          return [Math.sin(a)*(rx-dist),y+0.044,-12+Math.cos(a)*(rz-dist)]
        },j===0?'#82672c':i===1?'#b4c9ad':i%2?'#688733':'#cc9f3c')
      }
    }
    // Long, broken contour bands on the far valley slopes.
    for(let sector=0;sector<8;sector++){
      const base=31+rand()*3
      for(let j=0;j<12;j++){
        ribbon(32,(t,k)=>{
          const a=(sector+t*0.99)*tau/8
          const r=base+2.4*j+2.26*k+2*Math.sin(a*7)+1.3*Math.cos(a*11+j*0.15)
          return [r*Math.sin(a),0.064,r*Math.cos(a)]
        },pick(['#799141','#98a94c','#c0a44b','#9ca946','#718641']))
      }
      for(let j=0;j<8;j++){
        const a=tau*sector/8+rand()*0.04,r=33+3*j
        tree(Math.sin(a)*r,Math.cos(a)*r,1.8+rand())
      }
    }
    for(let i=0;i<36;i++){
      const z=i*0.76+6.3
      strip(1.7*Math.sin(i*0.22)*Math.min(1,i/10),z,2.6,0.8,0.05,'#98815a')
    }
    for(const s of sides){
      for(let row=0;row<12;row++){
        const z=8+row*1.6
        ribbon(32,(t,k)=>[s*(3.4+t*17),0.07,z+Math.sin(t*5+row*0.09)*1.4+k*1.49],
          row%5<2?'#b8a04b':row%5===2?'#92a548':'#7c953d')
      }
      for(let i=0;i<120;i++){
        const a=rand()*Math.PI,r=62+rand()*41
        const x=s*Math.sin(a)*r,z=Math.cos(a)*r
        for(let j=0;j<3;j++)crown(x,j*1.7,z,3-j*0.58,5.2-j*0.4,['#274f42','#3d674b','#52764a'][j])
      }
    }
  }

  const build={
    'chua-mot-cot':pagoda, 'ngo-mon-hue':citadel, 'cau-rong':dragon,
    'thap-ba-ponagar':ponagar, 'cho-ben-thanh':market, 'trang-an':basin,
    'ruong-bac-thang-sa-pa':highlands,
  }
  build[id]?.()
}
