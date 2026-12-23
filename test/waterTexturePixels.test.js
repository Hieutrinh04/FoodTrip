import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paintWaterTexture, writeWaterTexturePixels } from '../src/lib/waterTexturePixels.js'
import { paintSink } from '../src/lib/paintSink.js'

test('water bitmap covers odd-sized edges, stays opaque and retains paired ripple cells', () => {
  const width = 17, height = 13, colour = new Uint8ClampedArray(width * height * 4), relief = colour.slice()
  writeWaterTexturePixels(width, height, colour, relief)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = (y * width + x) * 4, pair = (Math.floor(y / 2) * 2 * width + Math.floor(x / 2) * 2) * 4
    assert.equal(colour[at + 3], 255); assert.equal(relief[at + 3], 255)
    assert.deepEqual(colour.slice(at, at + 4), colour.slice(pair, pair + 4))
    assert.equal(relief[at], relief[at + 1]); assert.equal(relief[at + 1], relief[at + 2])
  }
  const reliefOnly = relief.slice().fill(0)
  writeWaterTexturePixels(width, height, null, reliefOnly)
  assert.deepEqual(reliefOnly, relief)
})

test('water painter creates and updates only requested maps, without draw-command loops', () => {
  let creates = 0, updates = 0
  const context = { canvas: { width: 16 }, createImageData(w, h) { creates++; return { data: new Uint8ClampedArray(w * h * 4) } }, putImageData() { updates++ } }
  paintWaterTexture(context, paintSink(), 16, 16)
  assert.equal(creates, 1); assert.equal(updates, 1)
  paintWaterTexture(paintSink(), paintSink(), 16, 16)
  assert.equal(creates, 1); assert.equal(updates, 1)
})
