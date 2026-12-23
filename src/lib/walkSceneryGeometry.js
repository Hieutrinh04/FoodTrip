import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roofHeight } from './landmarkGeometry.js'

function merge(parts) {
  const geometry = mergeGeometries(parts, false)
  parts.forEach((part) => part.dispose())
  geometry.computeBoundingBox()
  return geometry
}

/** Rolled ceramic edges follow the actual roof shell, including raised corners. */
export function roofEdgingGeometry(options) {
  const { width, depth, height, gable } = options
  const radius = Math.min(width, depth) * 0.009
  const curves = []
  const segments = options.edgeSegments ?? 24
  const add = (point) => {
    const points = Array.from({ length: 25 }, (_, i) => {
      const [x, z] = point(i / 24)
      return new THREE.Vector3(x, roofHeight(x, z, options) + radius * 0.1, z)
    })
    curves.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 6, false))
  }
  for (const side of [-1, 1]) {
    add((t) => [(t - 0.5) * width, side * depth / 2])
    add((t) => [side * width / 2, (t - 0.5) * depth])
  }
  // Raised hip caps resolve the transition between the four tiled slopes.
  if (!gable && height > 0) for (const x of [-1, 1]) for (const z of [-1, 1]) {
    add((t) => [x * t * width / 2, z * t * depth / 2])
  }
  return merge(curves)
}

/** A gently irregular crown, with smooth normals and no extra material draws. */
export function foliageCrownGeometry(detail = 2) {
  const geometry = new THREE.IcosahedronGeometry(1, detail)
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const radius = 1 + 0.085 * Math.sin(x * 7 + z * 3) * Math.cos(y * 8 - z * 4) + 0.04 * Math.sin(z * 13 + x * 5)
    p.setXYZ(i, x * radius, y * radius, z * radius)
  }
  geometry.deleteAttribute('normal'); geometry.deleteAttribute('uv')
  const smooth = mergeVertices(geometry)
  geometry.dispose()
  smooth.computeVertexNormals()
  smooth.computeBoundingBox()
  return smooth
}

/** Open, cupped petals in two staggered rings, rather than a solid cone. */
export function lotusPetalsGeometry() {
  const parts = []
  for (let ring = 0; ring < 2; ring++) for (let petal = 0; petal < 7; petal++) {
    const geometry = new THREE.PlaneGeometry(1, 1, 4, 7)
    const p = geometry.attributes.position
    const yaw = petal / 7 * Math.PI * 2 + ring * Math.PI / 7
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + 0.5, across = p.getX(i)
      const radial = 0.004 + Math.sin(t * Math.PI * 0.65) * (ring ? 0.017 : 0.028)
      const width = across * Math.sin(t * Math.PI) * (ring ? 0.018 : 0.024)
      p.setXYZ(i, Math.sin(yaw) * radial + Math.cos(yaw) * width, t * t * (ring ? 0.04 : 0.025) + across * across * 0.008, Math.cos(yaw) * radial - Math.sin(yaw) * width)
    }
    geometry.computeVertexNormals(); parts.push(geometry)
  }
  return merge(parts)
}

/** One small tuft: several curved, tapered blades share a single instance. */
export function grassTuftGeometry() {
  const parts = []
  for (let blade = 0; blade < 5; blade++) {
    const geometry = new THREE.PlaneGeometry(0.085, 1, 1, 5).translate(0, 0.5, 0)
    const p = geometry.attributes.position, yaw = blade * 2.4
    const height = 0.7 + (blade % 3) * 0.14
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i), width = p.getX(i) * (1 - t) + t * t * (0.12 + blade * 0.025)
      p.setXYZ(i, Math.cos(yaw) * width, t * height, Math.sin(yaw) * width)
    }
    geometry.computeVertexNormals(); parts.push(geometry)
  }
  return merge(parts)
}

/** Repeatable beds keep plants on their authored surface, away from tour routes. */
export function gardenLayout(placeId, beds) {
  let seed = 2166136261
  for (const letter of placeId) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const grass = [], flowers = [], stones = []
  for (const [x, y, z, spread, height] of beds) {
    for (let i = 0; i < 36; i++) {
      const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * spread
      const plant = { x: x + Math.cos(angle) * radius, y, z: z + Math.sin(angle) * radius, h: height * (0.55 + random() * 0.65), yaw: random() * Math.PI * 2, shade: random() }
      grass.push(plant)
      if (i % 5 === 0) flowers.push({ ...plant, y: y + plant.h * 0.85 })
    }
    for (let i = 0; i < 7; i++) {
      const angle = random() * Math.PI * 2, radius = spread * (0.75 + random() * 0.2)
      stones.push({ x: x + Math.cos(angle) * radius, y: y + 0.025, z: z + Math.sin(angle) * radius, h: 0.045 + random() * 0.05, yaw: random() * Math.PI, shade: random() })
    }
  }
  return { grass, flowers, stones }
}
