import { paintSink } from './paintSink.js'

// Consume the same random stream even when one channel is absent. This keeps
// window colours and lighting identical across day/night and cache misses.
export function paintFacade(wall, trim, floors, cols, style, colour, glow) {
  const W = 64 * cols, H = 64 * floors
  const g = colour ?? paintSink(), ge = glow ?? paintSink()
  let seed = (floors * 31 + cols * 7 + wall.length) >>> 0
  const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H)
  g.fillStyle = wall; g.fillRect(0, 0, W, H)
  for (let i = 0; i < (W * H) / 70; i++) { g.fillStyle = `rgba(70,50,30,${r() * 0.07})`; g.fillRect(r() * W, r() * H, 3, 3) }
  for (let f = 0; f < floors; f++) for (let k = 0; k < cols; k++) {
    const x = k * 64, y = f * 64, ground = f === floors - 1, lit = r() < 0.55
    if (style === 'glass') {
      g.fillStyle = r() < 0.5 ? '#5f8099' : '#4d6d86'; g.fillRect(x + 3, y + 5, 58, 52)
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + 3, y + 5, 18, 52)
      if (lit) { ge.fillStyle = r() < 0.7 ? '#ffd9a0' : '#cfe6ff'; ge.fillRect(x + 3, y + 5, 58, 52) }
      continue
    }
    if (ground && style !== 'plain') {
      g.fillStyle = '#3a2c22'; g.fillRect(x + 6, y + 14, 52, 50)
      g.fillStyle = trim; g.fillRect(x + 6, y + 10, 52, 6)
      if (style === 'wood') { g.fillStyle = '#6a3a22'; for (let p = 0; p < 4; p++) g.fillRect(x + 8 + p * 13, y + 18, 10, 44) }
      ge.fillStyle = '#ffb35c'; ge.fillRect(x + 8, y + 18, 48, 44)
      continue
    }
    g.fillStyle = '#2a2622'; g.fillRect(x + 20, y + 12, 24, 36)
    g.fillStyle = trim; g.fillRect(x + 9, y + 12, 10, 36); g.fillRect(x + 45, y + 12, 10, 36)
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 18, y + 48, 28, 4)
    if (style === 'balcony') { g.fillStyle = '#3a3a3a'; g.fillRect(x + 4, y + 54, 56, 3); for (let p = 0; p < 7; p++) g.fillRect(x + 6 + p * 8, y + 54, 2, 10) }
    if (lit) { ge.fillStyle = '#ffcf8a'; ge.fillRect(x + 20, y + 12, 24, 36) }
  }
}

/** CPU images only: create the lighting channel when a night material needs it. */
export function createFacadeImages(args, cached = [], createCanvas = () => document.createElement('canvas')) {
  const images = cached?.slice() ?? []
  const prepare = (needGlow = false) => {
    const missingColour = !images[0], missingGlow = needGlow && !images[1]
    if (!missingColour && !missingGlow) return
    const context = (channel) => {
      const canvas = createCanvas()
      canvas.width = 64 * args[3]; canvas.height = 64 * args[2]
      images[channel] = canvas
      return canvas.getContext('2d')
    }
    // A cold night visit paints both channels in one pass; a day -> night
    // change paints only glow and leaves the existing colour image untouched.
    paintFacade(...args, missingColour ? context(0) : null, missingGlow ? context(1) : null)
  }
  return {
    prepare,
    colour() { prepare(); return images[0] },
    glow() { prepare(true); return images[1] },
    snapshot: () => images.slice(),
  }
}
