/** Three's renderer needs WebGL2. Release the probe context immediately. */
export function webglAvailable(createCanvas = () => document.createElement('canvas')) {
  try {
    const canvas = createCanvas(), context = canvas.getContext('webgl2')
    if (!context) return false
    context.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch { return false }
}
