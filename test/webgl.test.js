import { test } from 'node:test'
import assert from 'node:assert/strict'
import { webglAvailable } from '../src/lib/webgl.js'

test('WebGL capability checks handle unsupported contexts and release a successful probe', () => {
  assert.equal(webglAvailable(() => ({ getContext: () => null })), false)
  assert.equal(webglAvailable(() => { throw new Error('blocked') }), false)
  let released = 0
  assert.equal(webglAvailable(() => ({ getContext: (kind) => {
    assert.equal(kind, 'webgl2')
    return { getExtension: () => ({ loseContext() { released++ } }) }
  } })), true)
  assert.equal(released, 1)
})
