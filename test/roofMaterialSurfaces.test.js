import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roofGeometry} from '../src/lib/landmarkGeometry.js'
import {roofEdgingGeometry} from '../src/lib/walkSceneryGeometry.js'
import {roofMaterialSurfaces} from '../src/lib/roofMaterialSurfaces.js'

const options={width:6.4,depth:5.8,height:1.6,lift:.25,gable:true}

test('background roof budget preserves sampled profile and bounds with fewer triangles',()=>{
  const full=roofGeometry(options),light=roofGeometry({...options,segmentsX:16,segmentsZ:12})
  assert.equal(full.attributes.position.count,2*33*25)
  assert.equal(light.attributes.position.count,2*17*13)
  assert.ok(light.index.count<full.index.count*.3)
  assert.deepEqual(light.boundingBox,full.boundingBox)
  for(let layer=0;layer<2;layer++)for(let z=0;z<=12;z++)for(let x=0;x<=16;x++){
    const a=layer*17*13+z*17+x,b=layer*33*25+z*2*33+x*2
    for(let axis=0;axis<3;axis++)assert.equal(light.attributes.position.array[a*3+axis],full.attributes.position.array[b*3+axis])
  }
  const fullEdge=roofEdgingGeometry(options),lightEdge=roofEdgingGeometry({...options,edgeSegments:12})
  assert.equal(lightEdge.index.count,fullEdge.index.count/2)
  for(const g of [full,light,fullEdge,lightEdge])g.dispose()
})

test('batchable roof surfaces retain every material face, normal and texture coordinate',()=>{
  for(const gable of [true,false]){
    const source=roofGeometry({...options,gable,segmentsX:16,segmentsZ:12})
    const surfaces=roofMaterialSurfaces(source)
    assert.equal(surfaces.length,2)
    assert.equal(surfaces.reduce((n,g)=>n+g.index.count,0),source.index.count)
    surfaces.forEach((surface,material)=>{
      const group=source.groups[material]
      assert.equal(surface.groups.length,0)
      assert.ok(surface.attributes.position.count<source.attributes.position.count)
      assert.ok(surface.boundingBox&&surface.boundingSphere)
      for(let i=0;i<group.count;i++)for(const [name,attribute] of Object.entries(source.attributes)){
        const a=source.index.getX(group.start+i),b=surface.index.getX(i)
        for(let axis=0;axis<attribute.itemSize;axis++)assert.equal(surface.attributes[name].array[b*attribute.itemSize+axis],attribute.array[a*attribute.itemSize+axis])
      }
      surface.dispose()
    })
    source.dispose()
  }
})
