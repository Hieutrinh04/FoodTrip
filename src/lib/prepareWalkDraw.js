import { Vector2, Vector4 } from 'three'

/** Upload the first view's buffers and images before revealing it. Use the same
 * framebuffer/material variants, but rasterize only a tiny scissored area.
 * No extra render target, image copy or retained GPU cache is created. */
export function prepareWalkDraw(renderer, scene, camera) {
  const viewport = renderer.getViewport(new Vector4()), scissor = renderer.getScissor(new Vector4())
  const originalSize = renderer.getSize(new Vector2())
  const clipped = renderer.getScissorTest(), canvas = renderer.domElement
  const size = Math.max(1, Math.ceil(1 / renderer.getPixelRatio()))
  canvas.dataset.preparingDraw = 'true'
  try {
    // Three's tone-mapping pass owns an internal target; viewport/scissor alone
    // do not shrink that pass. Resize without changing CSS, then restore in the
    // same callback while the opaque loading layer still covers the canvas.
    renderer.setSize(size, size, false)
    renderer.setViewport(0, 0, size, size)
    renderer.setScissor(0, 0, size, size); renderer.setScissorTest(true)
    renderer.render(scene, camera)
  } finally {
    renderer.setSize(originalSize.x, originalSize.y, false)
    renderer.setViewport(viewport); renderer.setScissor(scissor); renderer.setScissorTest(clipped)
    delete canvas.dataset.preparingDraw
    renderer.info.reset()
  }
}
