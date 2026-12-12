import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { warmWalkShaders } from '../src/lib/warmWalkShaders.js'

test('shader warmup excludes hidden batching sources, offscreen draws and other layers without reparenting', async () => {
  const world = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100), scene = new THREE.Scene()
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial()
  const add = (x, z) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, 0, z); world.add(mesh); return mesh }
  const visible = add(0, -4), hidden = add(0, -5), offscreen = add(80, -4), otherLayer = add(0, -6)
  hidden.visible = false; otherLayer.layers.set(1)
  const invisibleGroup = new THREE.Group(); invisibleGroup.visible = false; invisibleGroup.add(new THREE.Mesh(geometry, material)); world.add(invisibleGroup)
  let list, complete
  const renderer = { extensions: { has: () => true }, compileAsync: (draws, receivedCamera, receivedScene) => {
    list = draws
    assert.deepEqual(draws.children, [visible])
    assert.equal(receivedCamera, camera); assert.equal(receivedScene, scene)
    return new Promise((resolve) => { complete = resolve })
  } }
  const warming = warmWalkShaders(renderer, world, camera, scene)
  assert.equal(visible.parent, world); assert.equal(world.children.includes(offscreen), true)
  complete(); assert.equal(await warming, true)
  assert.equal(list.children.length, 0)
  assert.equal(visible.parent, world)
  geometry.dispose(); material.dispose()
})

test('unsupported, disabled and failed warmups allow the normal render path', async () => {
  const world = new THREE.Group(), camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene()
  let calls = 0
  const renderer = { extensions: { has: () => false }, compileAsync: () => { calls++; return Promise.resolve() } }
  assert.equal(warmWalkShaders(renderer, world, camera, scene), null)
  renderer.extensions.has = () => true
  assert.equal(warmWalkShaders(renderer, world, camera, scene, false), null)
  assert.equal(calls, 0)
  renderer.compileAsync = () => { throw new Error('lost context') }
  assert.equal(warmWalkShaders(renderer, world, camera, scene), null)
  renderer.compileAsync = () => Promise.reject(new Error('compile failed'))
  assert.equal(await warmWalkShaders(renderer, world, camera, scene), false)
})
