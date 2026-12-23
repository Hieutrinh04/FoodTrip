import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { writeFile } from 'node:fs/promises'

test('water bitmap matches the original canvas ripples and relief', async ({ page }, info) => {
  await mockBackend(page)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { paintWaterTexture } = await import('/src/lib/waterTexturePixels.js')
    const context = () => { const c = document.createElement('canvas'); c.width = c.height = 512; return c.getContext('2d') }
    const legacy = (g, b, w, h) => {
      g.fillStyle = '#e1e8e1'; g.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
        const wave = Math.sin(x / w * Math.PI * 12 + Math.sin(y / h * Math.PI * 4)) * .55 + Math.cos(y / h * Math.PI * 16 + x / w * Math.PI * 4) * .45
        const shade = Math.round(128 + wave * 48)
        b.fillStyle = `rgb(${shade},${shade},${shade})`; b.fillRect(x, y, 2, 2)
        g.fillStyle = `rgba(255,255,245,${Math.max(0, wave) * .14})`; g.fillRect(x, y, 2, 2)
      }
    }
    const before = [context(), context()], after = [context(), context()]
    let start = performance.now()
    legacy(...before, 512, 512)
    const oldPixels = before.map(g => g.getImageData(0, 0, 512, 512).data), legacyMs = performance.now() - start
    start = performance.now()
    paintWaterTexture(...after, 512, 512)
    const newPixels = after.map(g => g.getImageData(0, 0, 512, 512).data), bitmapMs = performance.now() - start
    const maxErrors = oldPixels.map((pixels, index) => {
      let max = 0
      for (let i = 0; i < pixels.length; i++) max = Math.max(max, Math.abs(pixels[i] - newPixels[index][i]))
      return max
    })
    return { legacyMs, bitmapMs, maxErrors }
  })
  await info.attach('water-bitmap-comparison', { body: JSON.stringify(result), contentType: 'application/json' })
  await writeFile(info.outputPath('water-bitmap-comparison.json'), JSON.stringify(result, null, 2))
  expect(result.maxErrors[0]).toBeLessThanOrEqual(1)
  expect(result.maxErrors[1]).toBe(0)
})
