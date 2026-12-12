import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCENES } from '../src/data/landmarks.js'
import { WALK_FURNITURE } from '../src/data/walkDetails.js'
import { blocked, worldOf } from '../src/lib/walk.js'

test('new furnishings stop a visitor at the visible furniture, at the correct storey', () => {
  for (const [id, x, y, z] of [
    ['ruong-bac-thang-sa-pa', 1.95, 5.4, -12.75],
    ['ruong-bac-thang-sa-pa', 1.55, 5.4, -14.65],
    ['ruong-bac-thang-sa-pa', -1.5, 5.4, -14.6],
    ['ngo-mon-hue', -8, 4.2, -3.6],
  ]) {
    const scene = SCENES[id]
    const before = worldOf({ ...scene, decor: scene.decor.filter((d) => !WALK_FURNITURE[id].includes(d)) })
    assert.equal(blocked(before, x, z, y), false, `${id}: point was clear without new furniture`)
    assert.equal(blocked(worldOf(scene), x, z, y), true, `${id}: furniture has a real blocker`)
  }
})
