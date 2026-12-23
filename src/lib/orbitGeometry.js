import {BufferGeometry, BufferAttribute} from 'three'

// Use the source topology, never the colour or the texture, to decide which
// vertices can be skipped. All indices still address the original GPU buffers.
const shapes = new WeakMap()
function coarseIndices(g) {
  if (shapes.has(g)) return shapes.get(g)
  const p = g.parameters
  const out = []
  if (g.type === 'SphereGeometry' && p.widthSegments >= 8 && p.heightSegments >= 6) {
    const w = p.widthSegments, h = p.heightSegments
    const cols = Math.max(5, Math.ceil(w / 2)), rows = Math.max(3, Math.ceil(h / 2))
    for (let y = 0; y < rows; y++) {
      const v = Math.round(y*h/rows)*(w+1), next = Math.round((y+1)*h/rows)*(w+1)
      for (let x = 0; x < cols; x++) {
        const l = Math.round(x*w/cols), r = Math.round((x+1)*w/cols)
        if (y || p.thetaStart > 0) out.push(v+r,v+l,next+r)
        if (y < rows-1 || p.thetaStart+p.thetaLength < Math.PI) out.push(v+l,next+l,next+r)
      }
    }
  } else if (g.type === 'CylinderGeometry' && p.radialSegments >= 10 && p.heightSegments === 1 && g.index) {
    // Reuse vertices along the seam and cap rims, including open-ended posts.
    const n = p.radialSegments, columns = Math.max(6, Math.ceil(n/2))
    const stride = n+1
    for (let x=0; x<columns; x++) {
      const l = Math.round(x*n/columns), r = Math.round((x+1)*n/columns)
      if (p.radiusTop > 0) out.push(l,stride+l,r)
      if (p.radiusBottom > 0) out.push(stride+l,stride+r,r)
      if (p.openEnded) continue
      let center = 2*stride
      if (p.radiusTop > 0) {
        out.push(center+n+l,center+n+r,center+l)
        center += 2*n+1
      }
      if (p.radiusBottom > 0) out.push(center+n+r,center+n+l,center+l)
    }
  } else if (g.type === 'IcosahedronGeometry' && p.detail === 1 && !g.index && g.attributes.position.count === 240) {
    // Each original triangular face is subdivided into four triangles.
    for (let i=0; i<240; i+=12) out.push(i+6,i+10,i+2)
  }
  const result = out.length ? out : null
  shapes.set(g,result)
  return result
}

export function orbitGeometry(source, parts) {
  const full = source.index.array
  let count = 0, base = 0, offset = 0
  const ranges = []
  for (const part of parts) {
    const g = part.geometry
    const n = g.index?.count ?? g.attributes.position.count
    if (!g.boundingSphere) g.computeBoundingSphere()
    const radius = g.boundingSphere.radius * part.matrixWorld.getMaxScaleOnAxis()
    const coarse = g.userData.orbitIndex ?? (radius < 0.115 ? [] : radius < 3.5 ? coarseIndices(g) : null)
    ranges.push({base,offset,n,coarse})
    count += coarse ? coarse.length : n
    base += g.attributes.position.count
    offset += n
  }
  if (count > full.length * 0.84 || offset !== full.length) return source
  const index = new full.constructor(count)
  let cursor = 0
  for (const {base,offset,n,coarse} of ranges) {
    if (coarse) {
      for (const i of coarse) index[cursor++] = base+i
    } else {
      index.set(full.subarray(offset,offset+n),cursor)
      cursor += n
    }
  }
  const lod = new BufferGeometry()
  for (const [key,attr] of Object.entries(source.attributes)) lod.setAttribute(key,attr)
  lod.setIndex(new BufferAttribute(index,1))
  lod.boundingSphere = source.boundingSphere
  return lod
}

// Build at most once per batch and release both variants together. The cache
// only sees the full geometry, even when switching place from aerial mode.
export function orbitBatch(mesh,parts) {
  const full = mesh.geometry
  let distant
  return {
    set(active) {
      if (active) distant ??= orbitGeometry(full,parts)
      mesh.geometry = active ? distant : full
      mesh.visible = mesh.geometry.index.count !== 0
    },
    dispose() {
      mesh.geometry = full
      if (distant && distant !== full) distant.dispose()
    },
  }
}
