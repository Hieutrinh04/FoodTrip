import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { sceneryMaterial } from '../src/lib/sceneryMaterial.js'

test('matte scenery keeps colour textures, emissive glow and depth settings with lighter lighting', () => {
  const map = new THREE.Texture(), source = new THREE.MeshStandardMaterial({ color: '#783923', map,
    roughness: 0.9, emissive: '#231107', emissiveIntensity: 0.6, side: THREE.DoubleSide, fog: true, polygonOffset: true, polygonOffsetFactor: 2 })
  const lighter = sceneryMaterial(source)
  assert.equal(lighter.type, 'MeshLambertMaterial')
  assert.equal(lighter.map, map); assert.equal(lighter.color.getHex(), source.color.getHex())
  assert.equal(lighter.emissive.getHex(), source.emissive.getHex()); assert.equal(lighter.emissiveIntensity, 0.6)
  assert.equal(lighter.side, source.side); assert.equal(lighter.depthWrite, source.depthWrite)
  assert.equal(lighter.polygonOffsetFactor, 2)
  lighter.color.set('white'); assert.notEqual(source.color.getHex(), lighter.color.getHex())
  lighter.dispose(); assert.equal(source.map, map)
})

test('metals, smooth surfaces, glass, relief and custom shaders retain their original shading', () => {
  for (const properties of [{ metalness: 0.4 }, { roughness: 0.2 }, { transparent: true }, { bumpMap: new THREE.Texture() }]) {
    const source = new THREE.MeshStandardMaterial({ roughness: 0.9, ...properties })
    assert.equal(sceneryMaterial(source).type, 'MeshStandardMaterial')
  }
  const custom = new THREE.MeshStandardMaterial({ roughness: 1 }); custom.onBeforeCompile = () => {}
  assert.equal(sceneryMaterial(custom).type, custom.type)
})
