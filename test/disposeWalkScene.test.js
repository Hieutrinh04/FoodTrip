import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { disposeWalkScene } from '../src/lib/disposeWalkScene.js'

test('switching releases hidden/shared world geometry and textures once, preserving the Canvas environment', () => {
  const root = new THREE.Group(), geometry = new THREE.BoxGeometry(), map = new THREE.Texture(), environment = new THREE.Texture(), uniform = new THREE.Texture()
  const material = new THREE.MeshStandardMaterial({ map, envMap: environment })
  root.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material))
  const hidden = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: { mask: { value: uniform } } })); hidden.visible = false; root.add(hidden)
  const instances = new THREE.InstancedMesh(geometry, material, 2), light = new THREE.DirectionalLight()
  light.shadow.map = new THREE.WebGLRenderTarget(4, 4)
  root.add(instances, light)
  const disposed = { geometry: 0, map: 0, environment: 0, uniform: 0, material: 0, instances: 0, shadow: 0 }
  for (const [key, asset] of Object.entries({ geometry, map, environment, uniform, material, instances, shadow: light.shadow.map })) asset.addEventListener('dispose', () => disposed[key]++)
  disposeWalkScene(root, [environment])
  assert.deepEqual(disposed, { geometry: 1, map: 1, environment: 0, uniform: 1, material: 1, instances: 1, shadow: 1 })
  assert.equal(geometry.attributes.position.count, 24)
  material.dispose(); hidden.material.dispose(); environment.dispose()
})
