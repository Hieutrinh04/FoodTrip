import * as THREE from 'three'

/** Bake transforms and texture repeats while retaining shared indexed vertices. */
export function bakeStaticGeometry(mesh, toBatch) {
  const geometry = mesh.geometry.clone()
  for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name)
  if (!geometry.attributes.normal) geometry.computeVertexNormals()
  const count = geometry.attributes.position.count
  if (!geometry.index) {
    const indices = count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
    for (let i = 0; i < count; i++) indices[i] = i
    geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  }
  if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  const map = mesh.material.map
  if (map) {
    map.updateMatrix()
    const uv = geometry.attributes.uv, point = new THREE.Vector3()
    for (let i = 0; i < uv.count; i++) { point.set(uv.getX(i), uv.getY(i), 1).applyMatrix3(map.matrix); uv.setXY(i, point.x, point.y) }
  }
  geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toBatch, mesh.matrixWorld))
  const color = mesh.material.color ?? new THREE.Color(1, 1, 1), colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) { colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.clearGroups()
  return geometry
}

/** Write directly into one final buffer instead of cloning every part and then
 * copying all those temporary buffers again during merge. */
export function mergeStaticGeometry(parts, toBatch, { compactNormals = false } = {}) {
  const vertices = parts.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count, 0)
  const indexCount = parts.reduce((sum, mesh) => sum + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count), 0)
  const positions = new Float32Array(vertices * 3)
  // WebGL decodes normalized signed shorts before lighting. Keep positions,
  // colours and UVs untouched; scenery normals retain ~15 bits of precision.
  const normals = compactNormals ? new Int16Array(vertices * 3) : new Float32Array(vertices * 3)
  const uvs = new Float32Array(vertices * 2), colors = new Float32Array(vertices * 3)
  const indices = vertices > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount)
  const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3(), point = new THREE.Vector3(), uv = new THREE.Vector2()
  let vertexOffset = 0, indexOffset = 0
  for (const mesh of parts) {
    let geometry = mesh.geometry
    const temporary = !geometry.attributes.normal
    if (temporary) { geometry = geometry.clone(); geometry.computeVertexNormals() }
    const p = geometry.attributes.position, n = geometry.attributes.normal, tex = geometry.attributes.uv
    const map = mesh.material.map, color = mesh.material.color
    if (map) map.updateMatrix()
    matrix.multiplyMatrices(toBatch, mesh.matrixWorld); normalMatrix.getNormalMatrix(matrix)
    for (let i = 0; i < p.count; i++) {
      const out = vertexOffset + i
      point.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(positions, out * 3)
      point.fromBufferAttribute(n, i).applyNormalMatrix(normalMatrix)
      if (compactNormals) {
        normals[out * 3] = Math.round(THREE.MathUtils.clamp(point.x, -1, 1) * 32767)
        normals[out * 3 + 1] = Math.round(THREE.MathUtils.clamp(point.y, -1, 1) * 32767)
        normals[out * 3 + 2] = Math.round(THREE.MathUtils.clamp(point.z, -1, 1) * 32767)
      } else point.toArray(normals, out * 3)
      uv.set(tex?.getX(i) ?? 0, tex?.getY(i) ?? 0)
      if (map) uv.applyMatrix3(map.matrix)
      uv.toArray(uvs, out * 2)
      colors[out * 3] = color?.r ?? 1; colors[out * 3 + 1] = color?.g ?? 1; colors[out * 3 + 2] = color?.b ?? 1
    }
    const count = geometry.index?.count ?? p.count
    for (let i = 0; i < count; i++) indices[indexOffset++] = vertexOffset + (geometry.index?.getX(i) ?? i)
    vertexOffset += p.count
    if (temporary) geometry.dispose()
  }
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3, compactNormals))
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  merged.setIndex(new THREE.BufferAttribute(indices, 1))
  return merged
}

/** Hysteresis avoids switching character rigs repeatedly at the same distance. */
export function characterDetail(distanceSquared, wasDetailed, fullQuality) {
  const range = fullQuality ? 22 : 12
  return distanceSquared < (range + (wasDetailed ? 2 : -2)) ** 2
}

/** CPU-only representation after GPU disposal; arrays are retained without copies. */
export function staticGeometryBuffers(geometry) {
  return {
    attributes: Object.fromEntries(Object.entries(geometry.attributes).map(([name, attribute]) => [name, { array: attribute.array, itemSize: attribute.itemSize, normalized: attribute.normalized }])),
    index: geometry.index?.array ?? null,
    sphere: geometry.boundingSphere ? { center: geometry.boundingSphere.center.toArray(), radius: geometry.boundingSphere.radius } : null,
  }
}

export function restoreStaticGeometry(buffers) {
  const geometry = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(buffers.attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(attribute.array, attribute.itemSize, attribute.normalized))
  if (buffers.index) geometry.setIndex(new THREE.BufferAttribute(buffers.index, 1))
  if (buffers.sphere) geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...buffers.sphere.center), buffers.sphere.radius)
  return geometry
}
