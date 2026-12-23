import { CanvasTexture, SRGBColorSpace } from 'three'
import { paintFacade } from './facadeImages.js'

// Background houses only. Share a colour page (plus a light page at night)
// and bake the tile transform into each wall's UVs during static batching.
export function walkFacadeAtlas(createCanvas = () => document.createElement('canvas')) {
  const pages = [], tiles = new Map()
  function page() {
    const canvas = createCanvas()
    canvas.width = canvas.height = 1024
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    return texture
  }
  function tile(wall, trim, floors, cols, style, night) {
    const key = [wall,trim,floors,cols,style,night].join('|')
    if (tiles.has(key)) return tiles.get(key)
    const index = tiles.size, slot = index % 64
    const sheet = pages[Math.floor(index / 64)] ??= { map: page() }
    if (night) sheet.glow ??= page()
    const x = slot % 8 * 128, y = Math.floor(slot / 8) * 128
    function prepare(tex, background) {
      const ctx = tex.image.getContext('2d')
      ctx.save()
      ctx.fillStyle = background
      ctx.fillRect(x,y,128,128)
      ctx.translate(x+4,y+4)
      ctx.scale(120/(64*cols),120/(64*floors))
      tex.needsUpdate = true
      return ctx
    }
    const colour = prepare(sheet.map,wall)
    const lights = night ? prepare(sheet.glow,'#000') : null
    paintFacade(wall,trim,floors,cols,style,colour,lights)
    colour.restore()
    lights?.restore()
    const map = sheet.map.clone()
    map.repeat.set(120/1024,120/1024)
    map.offset.set((x+4)/1024,1-(y+124)/1024)
    // Emissive UVs share the baked colour transform, so use the whole page.
    const result = { map, glow: night ? sheet.glow : null }
    tiles.set(key,result)
    return result
  }
  function clear() {
    for (const t of tiles.values()) t.map.dispose()
    for (const p of pages) { p.map.dispose(); p.glow?.dispose() }
    tiles.clear()
    pages.length = 0
  }
  return { tile, clear }
}
