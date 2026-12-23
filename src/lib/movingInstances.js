import { parkBakedLeaf, parkBakedBranches } from './staticBatchPolicy.js'
import * as THREE from 'three'
import { sceneryMaterial } from './sceneryMaterial.js'

// Fleet parts share geometry and lighting, with individual paint colours. Textured,
// transparent and custom shader parts retain their ordinary rendering path.
function keyOf(mesh) {
  const m = mesh.material
  if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh || Array.isArray(m) || m?.type !== 'MeshStandardMaterial' ||
    m.transparent || m.vertexColors || m.map || m.bumpMap || m.normalMap || m.roughnessMap || m.metalnessMap || m.alphaMap || m.aoMap || m.emissiveMap || m.envMap ||
    m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || mesh.morphTargetInfluences) return null
  return [mesh.geometry.uuid, m.type, m.roughness, m.metalness, m.emissive.getHex(), m.emissiveIntensity,
    m.flatShading, m.side, m.depthWrite, m.depthTest, m.toneMapped, m.fog, m.envMapIntensity, m.opacity,
    m.alphaTest, m.colorWrite, m.wireframe, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits,
    mesh.castShadow, mesh.receiveShadow].join('|')
}

/** Batch rigid moving props without changing their silhouettes, routes or colours. */
export function movingInstances(root) {
  root.updateWorldMatrix(true, true)
  const buckets = new Map(), actors = [], hidden = []
  const inverse = new THREE.Matrix4(), partMatrix = new THREE.Matrix4(), sphere = new THREE.Sphere()
  for (const object of [...root.children]) {
    const actor = { object, matrix: new THREE.Matrix4(), bounds: new THREE.Sphere(), visible: true }
    const bounds = new THREE.Box3()
    inverse.copy(object.matrixWorld).invert()
    object.traverseVisible((mesh) => {
      const key = keyOf(mesh)
      if (!key) return
      const geometry = mesh.geometry
      if (!geometry.boundingSphere) geometry.computeBoundingSphere()
      partMatrix.multiplyMatrices(inverse, mesh.matrixWorld)
      sphere.copy(geometry.boundingSphere).applyMatrix4(partMatrix)
      bounds.expandByPoint(new THREE.Vector3().copy(sphere.center).addScalar(sphere.radius))
      bounds.expandByPoint(new THREE.Vector3().copy(sphere.center).addScalar(-sphere.radius))
      if (!buckets.has(key)) buckets.set(key, { material: mesh.material, geometry, source: mesh, parts: [] })
      buckets.get(key).parts.push({ actor, local: partMatrix.clone(), bounds: sphere.clone(), color: mesh.material.color.clone(), source: mesh })
    })
    if (!bounds.isEmpty()) { bounds.getBoundingSphere(actor.bounds); actors.push(actor) }
  }
  const batches = []
  for (const bucket of buckets.values()) {
    if (bucket.parts.length < 2) continue
    const material = sceneryMaterial(bucket.material); material.color.set(0xffffff)
    delete material.userData.sharedWalkMaterial
    const mesh = new THREE.InstancedMesh(bucket.geometry, material, bucket.parts.length)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.castShadow = bucket.source.castShadow; mesh.receiveShadow = bucket.source.receiveShadow
    // Individual actors are culled below; the fleet's aggregate bounds must not
    // accidentally hide a vehicle after it crosses to the other side of a road.
    mesh.frustumCulled = false
    mesh.userData.dynamic = true; mesh.userData.fleet = true
    root.add(mesh)
    for (const part of bucket.parts) { hidden.push(parkBakedLeaf(part.source)) }
    batches.push({ mesh, colours: [], parts: bucket.parts, wide: bucket.parts.filter(p => p.bounds.radius >= .38) })
  }
  // Keep each actor root live for its route, but skip fully instanced subtrees.
  for (const actor of actors) hidden.push(parkBakedBranches(actor.object))
  const frustum = new THREE.Frustum(), projection = new THREE.Matrix4(), matrix = new THREE.Matrix4()
  return {
    batches,
    update(camera) {
      root.updateWorldMatrix(true, false)
      inverse.copy(root.matrixWorld).invert()
      camera.updateWorldMatrix(true, false)
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(projection)
      for (const actor of actors) {
        actor.object.updateWorldMatrix(false, false)
        actor.matrix.multiplyMatrices(inverse, actor.object.matrixWorld)
        sphere.copy(actor.bounds).applyMatrix4(actor.object.matrixWorld)
        actor.visible = actor.object.visible
        actor.inside = true
        // A fully visible vehicle needs just six plane tests, regardless of
        // wheel, rider and trim count. Keep per-part culling at the edges.
        for (const plane of frustum.planes) {
          const d = plane.distanceToPoint(sphere.center)
          if (d < -sphere.radius) { actor.visible = false; break }
          if (d < sphere.radius) actor.inside = false
        }
      }
      for (const batch of batches) {
        const { mesh } = batch
        const parts = camera.userData.distantOrbit ? batch.wide : batch.parts
        let count = 0, changed = false
        for (const part of parts) {
          if (!part.actor.visible) continue
          if (!part.actor.inside) {
            sphere.copy(part.bounds).applyMatrix4(part.actor.object.matrixWorld)
            if (!frustum.intersectsSphere(sphere)) continue
          }
          matrix.multiplyMatrices(part.actor.matrix, part.local)
          mesh.setMatrixAt(count, matrix)
          if (batch.colours[count] !== part.color) {
            mesh.setColorAt(count, part.color)
            batch.colours[count] = part.color
            changed = true
          }
          count++
        }
        mesh.count = count
        mesh.visible = count > 0
        if (!count) continue
        mesh.instanceMatrix.needsUpdate = true
        if (changed) mesh.instanceColor.needsUpdate = true
      }
    },
    dispose() {
      for (const { mesh } of batches) { root.remove(mesh); mesh.dispose(); if (!mesh.material.userData.retiredForScene) mesh.material.dispose() }
      for (const restore of hidden) restore()
      // Source geometry/materials belong to React and shared caches.
    },
  }
}
