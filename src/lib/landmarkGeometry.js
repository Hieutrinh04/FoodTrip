import * as THREE from 'three'

/** One surface function shared by roof tiles, soffits and the curved fascia. */
export function roofHeight(x, z, { width, depth, height, lift, gable = false }) {
  const nx = Math.min(1, Math.abs(x) / (width / 2))
  const nz = Math.min(1, Math.abs(z) / (depth / 2))
  const slope = gable ? 1 - nz : Math.min(width / 2 - Math.abs(x), depth / 2 - Math.abs(z)) / (Math.min(width, depth) / 2)
  return height * Math.pow(Math.max(0, Math.min(1, slope)), 1.65)
    + lift * Math.pow(nx * nz, 5) + lift * 0.18 * Math.pow(Math.max(nx, nz), 10)
}

/** A closed roof shell: tiles above; a timber soffit and fascia underneath. */
export function roofGeometry(options) {
  const { width, depth, height } = options
  const nx = options.segmentsX ?? 32, nz = options.segmentsZ ?? 24, stride = nx + 1, count = stride * (nz + 1)
  const positions = [], uv = [], top = [], bottom = [], sides = []
  const thickness = Math.max(height * 0.065, Math.min(width, depth) * 0.012)
  for (let layer = 0; layer < 2; layer++) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = width * (i / nx - 0.5), z = depth * (j / nz - 0.5)
    positions.push(x, roofHeight(x, z, options) - layer * thickness, z)
    uv.push(i / nx, j / nz)
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1
    top.push(a, c, b, b, c, d)
    bottom.push(a + count, b + count, c + count, b + count, d + count, c + count)
  }
  const edge = (a, b) => sides.push(a, b, a + count, b, b + count, a + count)
  for (let i = 0; i < nx; i++) { edge(i, i + 1); edge(nz * stride + i + 1, nz * stride + i) }
  for (let j = 0; j < nz; j++) { edge((j + 1) * stride, j * stride); edge(j * stride + nx, (j + 1) * stride + nx) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex([...top, ...bottom, ...sides])
  g.addGroup(0, top.length, 0)
  g.addGroup(top.length, bottom.length + sides.length, 1)
  g.computeVertexNormals()
  g.computeBoundingBox()
  return g
}

/** Coherent, indexed limestone cliffs. Shared vertices prevent random cracks. */
export function karstGeometry(height, radius, seed, distant = false) {
  // Only the outer basin uses this grid. Keep enough samples for the 11 ridges
  // around each ring and rows at the shoulder (75%) and summit.
  const rings = distant ? 12 : 20, segments = distant ? 28 : 40
  const positions = [], colors = [], indices = []
  const stone = new THREE.Color('#969588'), foliage = new THREE.Color('#4b633c'), damp = new THREE.Color('#526052')
  for (let j = 0; j <= rings; j++) {
    const t = j / rings
    const profile = t === 1 ? 0 : (0.9 - t * 0.18) * (t > 0.75 ? Math.pow((1 - t) / 0.25, 0.28) : 1)
    for (let i = 0; i <= segments; i++) {
      const a = (i % segments) / segments * Math.PI * 2
      const ridge = 1 + 0.14 * Math.sin(a * 5 + seed) + 0.065 * Math.sin(a * 11 - t * 4 + seed * 2) + 0.025 * Math.sin(t * 48 + a * 3)
      const r = radius * profile * ridge
      positions.push(Math.cos(a) * r + radius * 0.14 * t * Math.sin(seed), t * height, Math.sin(a) * r)
      const coverage = THREE.MathUtils.smoothstep(t, 0.6, 0.95) * 0.8 + Math.max(0, Math.sin(a * 3 + seed) - 0.5) * 0.55
      const color = stone.clone().lerp(foliage, THREE.MathUtils.clamp(coverage, 0, 0.85))
      color.lerp(damp, Math.max(0, 1 - t * 10) * 0.7)
      color.multiplyScalar(0.88 + 0.12 * Math.sin(t * 90 + a * 2))
      colors.push(color.r, color.g, color.b)
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segments; i++) {
    const a = j * (segments + 1) + i, b = a + segments + 1
    indices.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  // Match the normals at the periodic seam as well as its positions.
  const normals = g.attributes.normal, v = new THREE.Vector3()
  for (let j = 0; j <= rings; j++) {
    const a = j * (segments + 1), b = a + segments
    v.set(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b), normals.getZ(a) + normals.getZ(b)).normalize()
    normals.setXYZ(a, v.x, v.y, v.z); normals.setXYZ(b, v.x, v.y, v.z)
  }
  g.computeBoundingBox()
  return g
}

/** Nested contours have the same undulations so adjacent rice banks never cross. */
export function terraceContour(radius, seed, scale = 1, segments = 96) {
  return Array.from({ length: segments }, (_, k) => {
    const a = k / segments * Math.PI * 2
    const r = radius * scale * (0.9 + 0.075 * Math.sin(a * 3 + seed) + 0.035 * Math.cos(a * 5 - seed))
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r * 0.8)
  })
}

/** A continuous ridged mountain silhouette, rather than a regular cone. */
export function mountainGeometry(seed = 1) {
  const g = new THREE.ConeGeometry(1, 1, 40, 16).translate(0, 0.5, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i), x = p.getX(i), z = p.getZ(i), length = Math.hypot(x, z)
    if (length < 0.00001) { p.setX(i, t * 0.15); continue }
    const a = Math.atan2(z, x)
    const radius = Math.pow(Math.max(0, 1 - t), 0.78) * (1 + 0.13 * Math.sin(a * 5 + seed) * Math.sin(t * Math.PI) + 0.07 * Math.sin(a * 9 - t * 4 + seed))
    p.setXYZ(i, x / length * radius + t * 0.15, t, z / length * radius)
  }
  g.computeVertexNormals()
  g.computeBoundingBox()
  return g
}

// ExtrudeGeometry stores each material as a contiguous non-indexed range.
// Split without copying so StaticBatch can combine rice and earth separately.
export function terraceSurfaces(geometry) {
  return geometry.groups.map(({start,count}) => {
    const surface = new THREE.BufferGeometry()
    for (const [name,attr] of Object.entries(geometry.attributes)) {
      const values = attr.array.subarray(start*attr.itemSize,(start+count)*attr.itemSize)
      surface.setAttribute(name,new THREE.BufferAttribute(values,attr.itemSize,attr.normalized))
    }
    return surface
  })
}


// Distant fields are concentric, star-shaped and seated on the ground.
// Indexed strips replace the full extrusion at each level. Only the
// exposed annulus between levels is drawn, with a solid cap at the summit.
export function distantTerrace(radius, seed, innerRatio = 0) {
  const contour = terraceContour(radius,seed,1,48)
  const top = [], uv = [], bank = [], faces = [], walls = []
  const n = contour.length
  for (let i=0; i<n; i++) {
    const {x,y} = contour[i]
    const j = (i+1)%n
    top.push(x,.04,-y)
    uv.push(x,y)
    bank.push(x,0,-y,x,.04,-y)
    walls.push(2*i,2*j,2*i+1, 2*j,2*j+1,2*i+1)
    faces.push(i,j,n+i)
    if (innerRatio) faces.push(j,n+j,n+i)
  }
  for (const {x,y} of contour) {
    top.push(x*innerRatio,.04,-y*innerRatio)
    uv.push(x*innerRatio,y*innerRatio)
  }
  function surface(vertices,indices) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
  }
  const rice=surface(top,faces)
  rice.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  return [rice,surface(bank,walls)]
}
