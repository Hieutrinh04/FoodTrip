import * as THREE from 'three'

/** Matte surfaces keep painted colour and lit volume without PBR reflections.
 * Callers preserve mapped foreground architecture; metals, glass, relief and
 * custom shaders always retain their original materials. */
export function canSimplifySceneryMaterial(source) {
  return !(source.type !== 'MeshStandardMaterial' || source.roughness < 0.75 || source.metalness > 0.05 ||
    source.transparent || source.normalMap || source.bumpMap || source.roughnessMap || source.metalnessMap || source.aoMap || source.envMap ||
    source.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile)
}
export function sceneryMaterial(source) {
  if (!canSimplifySceneryMaterial(source)) return source.clone()
  return new THREE.MeshLambertMaterial({
    color: source.color, map: source.map, emissive: source.emissive, emissiveMap: source.emissiveMap,
    emissiveIntensity: source.emissiveIntensity, vertexColors: source.vertexColors,
    side: source.side, shadowSide: source.shadowSide, flatShading: source.flatShading,
    alphaTest: source.alphaTest, alphaMap: source.alphaMap, opacity: source.opacity,
    depthTest: source.depthTest, depthWrite: source.depthWrite, colorWrite: source.colorWrite,
    fog: source.fog, toneMapped: source.toneMapped,
    polygonOffset: source.polygonOffset, polygonOffsetFactor: source.polygonOffsetFactor, polygonOffsetUnits: source.polygonOffsetUnits,
  })
}
