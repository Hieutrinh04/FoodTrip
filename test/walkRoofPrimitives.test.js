import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TorusGeometry, SphereGeometry } from 'three'
import { WALK_ROOF_CURL, WALK_ROOF_FINIAL } from '../src/lib/walkPrimitiveGeometry.js'

test('shared roof ornaments preserve original tessellation, UVs and shape at map and walking scales', () => {
  for (const height of [.03, .2, 1, 2.6, 5]) {
    for (const [unit, original] of [
      [WALK_ROOF_CURL, new TorusGeometry(height * .13, height * .035, 6, 12, Math.PI * 1.2)],
      [WALK_ROOF_FINIAL, new SphereGeometry(height * .1, 12, 10)],
    ]) {
      assert.deepEqual(unit.index.array, original.index.array)
      assert.deepEqual(unit.attributes.uv.array, original.attributes.uv.array)
      for (let i = 0; i < unit.attributes.position.array.length; i++) {
        assert.ok(Math.abs(unit.attributes.position.array[i] * height - original.attributes.position.array[i]) < 1e-6)
        assert.ok(Math.abs(unit.attributes.normal.array[i] - original.attributes.normal.array[i]) < 1e-6)
      }
      original.dispose()
    }
  }
})
