import { CubeCamera, DoubleSide, HalfFloatType, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, WebGLCubeRenderTarget } from 'three'

/** The walk scene uses two painted light panels, not an external HDR image.
 * Keep its small reflection map independent of image loaders and portals. */
export function createWalkEnvironmentMap(period, weather) {
  const night = period === 'night', scene = new Scene()
  const geometry = new PlaneGeometry(1, 1), materials = []
  const panel = (position, scale, color, intensity) => {
    const material = new MeshBasicMaterial({ color, side: DoubleSide, toneMapped: false })
    material.color.multiplyScalar(intensity); materials.push(material)
    const mesh = new Mesh(geometry, material)
    mesh.position.set(...position); mesh.scale.set(...scale); mesh.lookAt(0, 0, 0)
    scene.add(mesh)
  }
  panel([0, 8, 0], [20, 20, 1], period === 'sunset' ? '#ffc48a' : weather === 'rain' ? '#b8cbd7' : '#fff4dd', night ? 0.6 : 1.2)
  panel([-10, 3, 6], [10, 4, 1], '#ffd9b0', 0.6)
  const target = new WebGLCubeRenderTarget(64)
  target.texture.type = HalfFloatType
  const camera = new CubeCamera(0.1, 1000, target)
  scene.add(camera)
  let disposed = false
  return {
    scene, target,
    intensity: weather === 'rain' ? 0.55 : night ? 0.6 : 0.85,
    capture(renderer) {
      const autoClear = renderer.autoClear
      try { renderer.autoClear = true; camera.update(renderer, scene) }
      finally { renderer.autoClear = autoClear }
    },
    dispose() {
      if (disposed) return
      disposed = true
      target.dispose(); geometry.dispose()
      for (const material of materials) material.dispose()
      scene.clear()
    },
  }
}
