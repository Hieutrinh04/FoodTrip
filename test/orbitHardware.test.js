import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CylinderGeometry, ExtrudeGeometry, Matrix4, Mesh, Shape} from 'three'
import {roofGeometry, terraceContour, terraceSurfaces} from '../src/lib/landmarkGeometry.js'
import {roofMaterialSurfaces} from '../src/lib/roofMaterialSurfaces.js'
import {mergeStaticGeometry} from '../src/lib/staticGeometry.js'
import {orbitGeometry} from '../src/lib/orbitGeometry.js'
import {sampleRenderScale} from '../src/lib/walkControls.js'

test('terrace batches preserve every face, UV and normal without copying vertex data',()=>{
  const g = new ExtrudeGeometry(new Shape(terraceContour(12,3,1)),{depth:0.04,bevelEnabled:false,curveSegments:1})
  g.rotateX(-Math.PI/2)
  const surfaces=terraceSurfaces(g)
  assert.equal(surfaces.length,2)
  for(const [key,attr] of Object.entries(g.attributes)){
    assert.deepEqual(surfaces.flatMap(s=>Array.from(s.attributes[key].array)),Array.from(attr.array))
    for(const s of surfaces)assert.equal(s.attributes[key].array.buffer,attr.array.buffer)
  }
})

test('the distant street roofs retain the full fascia, eaves and valid indices',()=>{
  const g=roofGeometry({width:7,depth:6,height:2,lift:0.25,gable:true,segmentsX:16,segmentsZ:12})
  const [top,base]=roofMaterialSurfaces(g,{nx:16,nz:12})
  for(const part of [top,base]){
    const pos=part.attributes.position
    const indices=part.userData.orbitIndex
    assert.ok(indices.length<part.index.count*0.75)
    assert.ok(indices.every(i=>Number.isInteger(i)&&i>=0&&i<pos.count))
    const used=new Set(indices)
    for(let i=0;i<pos.count;i++){
      if(Math.abs(pos.getX(i))===3.5 || Math.abs(pos.getZ(i))===3)assert.ok(used.has(i))
    }
  }
  assert.deepEqual(base.userData.orbitIndex.slice(-336),Array.from(base.index.array.slice(-336)))
})

test('closed and open cylinders retain correct caps at distance',()=>{
  for(const open of [false,true])for(const [top,bottom] of [[1,1],[0,1],[1,0]]){
    const g=new CylinderGeometry(top,bottom,1,14,1,open)
    const parts=[new Mesh(g)]
    const full=mergeStaticGeometry(parts,new Matrix4())
    const lod=orbitGeometry(full,parts)
    assert.equal(lod.index.count,7*3*(top+bottom)*(open?1:2))
    assert.ok(lod.index.array.every(i=>i<g.attributes.position.count))
  }
})

test('smooth orbit responds to two sustained slow windows and ignores isolated spikes',()=>{
  const state={}
  for(let i=0;i<60;i++)assert.equal(sampleRenderScale(state,1/60,1,true),null)
  assert.equal(sampleRenderScale(state,0.09,1,true),null)
  let target=null
  for(let i=0;i<70 && !target;i++)target=sampleRenderScale(state,1/30,1,true)
  assert.equal(target,0.85)
  for(let i=0;i<600;i++)assert.equal(sampleRenderScale(state,1/60,target,true),null)
})
