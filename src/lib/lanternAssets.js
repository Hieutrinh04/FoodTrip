import {SphereGeometry,CylinderGeometry,MeshStandardMaterial} from 'three'
import {sceneAssets} from './sceneAssets.js'

/** Shared source assets for one world's repeated silk lanterns. Static
 * batching still owns/disposes its baked output geometry and materials. */
export function createLanternAssets() {
  const shapes=new Map(),bodies=new Map(),caps=new Map()
  return {
    geometry(size,detail) {
      const key=`${size}/${detail}`
      if(!shapes.has(key))shapes.set(key,{
        body:new SphereGeometry(size,detail?14:8,detail?12:6),
        cap:new CylinderGeometry(size*.45,size*.45,size*.18,10),
        tassel:new CylinderGeometry(size*.08,size*.02,size*.6,6),
      })
      return shapes.get(key)
    },
    body(color,glow) {
      const key=`${color}/${glow}`
      if(!bodies.has(key))bodies.set(key,new MeshStandardMaterial({color,emissive:color,emissiveIntensity:glow,roughness:.6}))
      return bodies.get(key)
    },
    gold(color) {
      if(!caps.has(color))caps.set(color,new MeshStandardMaterial({color}))
      return caps.get(color)
    },
    clear() {
      for(const group of shapes.values())for(const geometry of Object.values(group))geometry.dispose()
      for(const material of [...bodies.values(),...caps.values()])if(!material.userData.retiredForScene)material.dispose()
      shapes.clear();bodies.clear();caps.clear()
    },
    stats(){return {geometries:shapes.size*3,materials:bodies.size+caps.size}},
  }
}
export const lanternAssets=createLanternAssets()
sceneAssets.register(()=>lanternAssets.clear())
