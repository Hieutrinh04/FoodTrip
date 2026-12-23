import { BufferAttribute, BufferGeometry } from 'three'

// Keep every eave vertex so the distant tile and soffit meshes still meet
// their original fascia. Only the interior grid uses a wider spacing.
function distantGrid(nx,nz,remap,underside) {
  const stride=nx+1, offset=underside ? stride*(nz+1) : 0
  const at=(x,z)=>remap.get(offset+z*stride+x)
  const result=[]
  const face=(a,b,c)=>underside ? result.push(a,c,b) : result.push(a,b,c)
  for(let z=0;z<nz;z+=2)for(let x=0;x<nx;x+=2){
    const a=at(x,z), b=at(x+2,z), c=at(x,z+2), d=at(x+2,z+2)
    if(x>0 && x+2<nx && z>0 && z+2<nz){
      face(a,c,b)
      face(b,c,d)
      continue
    }
    const rim=[a]
    if(!x)rim.push(at(x,z+1))
    rim.push(c)
    if(z+2===nz)rim.push(at(x+1,z+2))
    rim.push(d)
    if(x+2===nx)rim.push(at(x+2,z+1))
    rim.push(b)
    if(!z)rim.push(at(x+1,z))
    const center=at(x+1,z+1)
    rim.forEach((v,i)=>face(v,rim[(i+1)%rim.length],center))
  }
  return result
}

/** Split the existing material ranges without losing faces, normals or UVs.
 * Compact vertices so a batch does not copy an unused second roof layer. */
export function roofMaterialSurfaces(source, grid) {
  return source.groups.map(group => {
    const remap = new Map(), vertices = [], indices = []
    for (let i = group.start; i < group.start + group.count; i++) {
      const old = source.index.getX(i)
      if (!remap.has(old)) { remap.set(old, vertices.length); vertices.push(old) }
      indices.push(remap.get(old))
    }
    const geometry = new BufferGeometry()
    for (const [name, attribute] of Object.entries(source.attributes)) {
      const data = new attribute.array.constructor(vertices.length * attribute.itemSize)
      vertices.forEach((old, index) => {
        for (let j = 0; j < attribute.itemSize; j++) data[index * attribute.itemSize + j] = attribute.array[old * attribute.itemSize + j]
      })
      geometry.setAttribute(name, new BufferAttribute(data, attribute.itemSize, attribute.normalized))
    }
    if(grid && group.materialIndex<2 && grid.nx%2===0 && grid.nz%2===0){
      geometry.userData.orbitIndex=distantGrid(grid.nx,grid.nz,remap,group.materialIndex===1)
      if(group.materialIndex===1)geometry.userData.orbitIndex.push(...indices.slice(grid.nx*grid.nz*6))
    }
    geometry.setIndex(indices)
    geometry.computeBoundingBox(); geometry.computeBoundingSphere()
    return geometry
  })
}
