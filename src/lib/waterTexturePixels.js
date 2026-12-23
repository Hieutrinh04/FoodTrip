/** Same two-pixel wave pattern as the canvas painter, without tens of thousands
 * of fillStyle/fillRect commands. Destinations belong to ImageData, not a cache. */
export function writeWaterTexturePixels(width, height, colour, relief) {
  if (!colour && !relief) return
  for (let y = 0; y < height; y += 2) {
    const bend = Math.sin(y / height * Math.PI * 4), row = y / height * Math.PI * 16
    for (let x = 0; x < width; x += 2) {
      const wave = Math.sin(x / width * Math.PI * 12 + bend) * .55 + Math.cos(row + x / width * Math.PI * 4) * .45
      const alpha = Math.max(0, wave) * .14, shade = Math.round(128 + wave * 48)
      for (let dy = 0; dy < 2 && y + dy < height; dy++) for (let dx = 0; dx < 2 && x + dx < width; dx++) {
        const at = ((y + dy) * width + x + dx) * 4
        if (colour) {
          colour[at] = 225 + 30 * alpha; colour[at + 1] = 232 + 23 * alpha; colour[at + 2] = 225 + 20 * alpha; colour[at + 3] = 255
        }
        if (relief) { relief[at] = relief[at + 1] = relief[at + 2] = shade; relief[at + 3] = 255 }
      }
    }
  }
}

export function paintWaterTexture(g, b, width, height) {
  // paintSink has no canvas dimensions: cached colour/disabled relief allocates
  // no ImageData. Only requested maps are built, then one update per map.
  const colour = g.canvas?.width === width ? g.createImageData(width, height) : null
  const relief = b.canvas?.width === width ? b.createImageData(width, height) : null
  writeWaterTexturePixels(width, height, colour?.data, relief?.data)
  if (colour) g.putImageData(colour, 0, 0)
  if (relief) b.putImageData(relief, 0, 0)
}
