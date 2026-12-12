import { Frustum, Group, Matrix4 } from 'three'

/** Compile only visible, in-view draws. Renderer.compileAsync normally traverses
 * hidden source meshes too, which would undo static batching's startup savings.
 * The temporary list borrows objects without changing their parents or resources. */
export function warmWalkShaders(renderer, world, camera, scene, enabled = true) {
  if (!enabled || !renderer.compileAsync || !renderer.extensions.has('KHR_parallel_shader_compile')) return null
  world.updateWorldMatrix(true, true); camera.updateMatrixWorld()
  const view = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem)
  const draws = new Group()
  world.traverseVisible((object) => {
    if (!(object.isMesh || object.isPoints || object.isLine || object.isSprite) || !object.layers.test(camera.layers)) return
    if (object.frustumCulled && !(object.isSprite ? view.intersectsSprite(object) : view.intersectsObject(object))) return
    draws.children.push(object)
  })
  try {
    return Promise.resolve(renderer.compileAsync(draws, camera, scene)).then(() => true, () => false).finally(() => { draws.children.length = 0 })
  } catch {
    draws.children.length = 0
    return null // Normal rendering and the existing WebGL error boundary remain the fallback.
  }
}
