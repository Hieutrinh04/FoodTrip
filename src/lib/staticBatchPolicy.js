import {canSimplifySceneryMaterial} from './sceneryMaterial.js'

/** Match the shader actually drawn. Roughness/metalness/environment uniforms
 * do not exist on a Lambert surface and must not split equivalent batches. */
export function staticMaterialKey(m,mesh,simplify=false,shadows=true) {
  const matte=simplify && canSimplifySceneryMaterial(m)
  const e=m.emissive?m.emissive.getHexString():''
  return [matte?'MeshLambertMaterial':m.type,m.map?.source.uuid??'',m.bumpMap?.source.uuid??'',m.bumpScale??'',m.normalMap?.uuid??'',m.roughnessMap?.uuid??'',e,m.emissiveIntensity??'',matte?'':m.roughness??'',matte?'':m.metalness??'',
    m.transparent?m.opacity:1,m.side,m.flatShading?1:0,m.alphaTest,m.depthWrite?1:0,m.toneMapped?1:0,m.fog?1:0,matte?'':m.envMapIntensity??'',
    shadows&&mesh.castShadow?1:0,shadows&&mesh.receiveShadow?1:0].join('|')
}

const skipHiddenLeafWorld=()=>{}
/** Hidden baked leaf meshes still belong to React. Skip their per-frame world
 * matrix work without detaching them, touching dynamic children or changing
 * geometry. Restore all hooks before React can reuse/dispose the sources. */
export function parkBakedLeaf(mesh) {
  const visible=mesh.visible,update=mesh.updateMatrixWorld
  mesh.visible=false
  if(mesh.children.length===0)mesh.updateMatrixWorld=skipHiddenLeafWorld
  return ()=>{mesh.visible=visible;mesh.updateMatrixWorld=update}
}

/** A baked building still has nested groups even after its meshes are hidden.
 * Stop Three at the highest static group. Ignore independent batches, empty
 * placeholders and moving objects. A new child wakes its branch immediately. */
export function parkBakedBranches(root) {
  const parked = new Set()
  function wake(event) {
    let node = event.target
    while (parked.has(node)) {
      restore(node)
      node = node.parent
    }
  }
  function restore(node) {
    node.removeEventListener('childadded', wake)
    node.visible = true
    delete node.updateMatrixWorld
    parked.delete(node)
  }
  function visit(node) {
    if (node.updateMatrixWorld === skipHiddenLeafWorld) return !node.visible && !node.children.length
    if (!node.isGroup || !node.visible || !node.children.length || node.userData.dynamic ||
      node.userData.batch || Object.hasOwn(node,'updateMatrixWorld')) return false
    let baked = true
    for (const child of node.children) if (!visit(child)) baked = false
    if (baked) {
      node.visible = false
      node.updateMatrixWorld = skipHiddenLeafWorld
      node.addEventListener('childadded', wake)
      parked.add(node)
    }
    return baked
  }
  for (const child of root.children) visit(child)
  return () => { for (const node of parked) restore(node) }
}

/** Combine sparse opaque tiles with identical shaders while keeping dense
 * buildings independently cullable. Limit the extra geometry at street level. */
export function compactWalkTiles(buckets) {
  const pending = new Map(), result = []
  for (const bucket of buckets) {
    const { material, key, parts } = bucket
    if (material.transparent || material.alphaTest || material.polygonOffset) {
      result.push(bucket)
      continue
    }
    const size = parts.reduce((sum,p) => sum + (p.geometry.index?.count ?? p.geometry.attributes.position.count), 0)
    const target = pending.get(key)
    if (target && target.size + size <= 3600) {
      target.parts.push(...parts)
      target.size += size
    } else {
      result.push(bucket)
      if (size < 3600) {
        bucket.size = size
        pending.set(key, bucket)
      }
    }
  }
  return result
}
