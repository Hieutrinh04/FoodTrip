import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { mockBackend } from '../fixtures/backend.js'

test('lazy facade channels match original pixels for every building style', async ({ page }, info) => {
  await mockBackend(page)
  await page.goto('/')
  const original = await readFile('scripts/fixtures/facadePainterOriginal.js.txt', 'utf8')
  const result = await page.evaluate(async original => {
    const { createFacadeImages } = await import('/src/lib/facadeImages.js')
    // The frozen pre-optimization painter has independent colour/glow canvases.
    const legacy = new Function('wall', 'trim', 'floors', 'cols', 'style', 'g', 'ge', `
      const W=64*cols,H=64*floors;
      let seed=(floors*31+cols*7+wall.length)>>>0;
      const seeded=()=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
      ${original}`)
    const results = []
    for (const style of ['wood', 'balcony', 'plain', 'glass']) for (const floors of [1, 2, 4]) {
      const args = ['#e9be4f', '#3f6f5c', floors, 3, style]
      let allocations = 0
      const canvas = () => { const c = document.createElement('canvas'); c.width=192;c.height=64*floors; return c }
      const before = [canvas(), canvas()]
      legacy(...args, ...before.map(c => c.getContext('2d')))
      const day = createFacadeImages(args, null, () => { allocations++; return canvas() })
      const colour = day.colour(), colourOnly = allocations === 1 && day.snapshot().length === 1
      const night = createFacadeImages(args, day.snapshot(), () => { allocations++; return canvas() })
      const coldNight = createFacadeImages(args, null, canvas)
      coldNight.prepare(true)
      const after = [night.colour(), night.glow(), coldNight.colour(), coldNight.glow()]
      const errors = after.map((image, i) => {
        const c = before[i % 2]
        const a = c.getContext('2d').getImageData(0,0,c.width,c.height).data
        const b = image.getContext('2d').getImageData(0,0,c.width,c.height).data
        return a.reduce((max, value, j) => Math.max(max, Math.abs(value-b[j])),0)
      })
      results.push({ style, floors, errors, colourOnly, reused: colour === after[0], allocations })
    }
    return results
  }, original)
  await info.attach('facade-pixels', { body: JSON.stringify(result), contentType: 'application/json' })
  for (const sample of result) {
    expect(sample.errors).toEqual([0,0,0,0])
    expect(sample.colourOnly).toBe(true)
    expect(sample.reused).toBe(true)
    expect(sample.allocations).toBe(2)
  }
})
