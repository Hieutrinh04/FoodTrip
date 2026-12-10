import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Color, DoubleSide, HalfFloatType, Vector3 } from 'three'
import { createWalkEnvironmentMap } from '../src/lib/walkEnvironmentMap.js'

test('small reflection map preserves warm panels, direction and day/night/rain lighting', () => {
  for (const [period, weather, color, power, intensity] of [
    ['day', 'clear', '#fff4dd', 1.2, 0.85],
    ['sunset', 'clear', '#ffc48a', 1.2, 0.85],
    ['night', 'clear', '#fff4dd', 0.6, 0.6],
    ['day', 'rain', '#b8cbd7', 1.2, 0.55],
    ['night', 'rain', '#b8cbd7', 0.6, 0.55],
  ]) {
    const map = createWalkEnvironmentMap(period, weather), panels = map.scene.children.filter((o) => o.isMesh)
    assert.equal(map.target.width, 64); assert.equal(map.target.texture.type, HalfFloatType)
    assert.equal(map.intensity, intensity)
    assert.equal(panels.length, 2)
    assert.ok(panels[0].material.color.equals(new Color(color).multiplyScalar(power)))
    assert.ok(panels[1].material.color.equals(new Color('#ffd9b0').multiplyScalar(0.6)))
    for (const panel of panels) {
      assert.equal(panel.material.side, DoubleSide)
      assert.equal(panel.material.toneMapped, false)
      const facing = new Vector3(0, 0, 1).applyQuaternion(panel.quaternion)
      assert.ok(facing.dot(panel.position.clone().negate().normalize()) > 0.999)
    }
    map.dispose()
  }
})

test('capture restores renderer state on failure and all owned resources dispose exactly once', () => {
  const map = createWalkEnvironmentMap('day', 'clear'), panels = map.scene.children.filter((o) => o.isMesh)
  const renderer = { autoClear: false }
  map.scene.children.at(-1).update = () => { assert.equal(renderer.autoClear, true); throw new Error('context lost') }
  assert.throws(() => map.capture(renderer), /context lost/)
  assert.equal(renderer.autoClear, false)
  const resources = new Set([map.target, ...panels.flatMap((p) => [p.geometry, p.material])])
  let disposed = 0
  for (const resource of resources) resource.addEventListener('dispose', () => disposed++)
  map.dispose(); map.dispose()
  assert.equal(disposed, resources.size)
  assert.equal(map.scene.children.length, 0)
})
