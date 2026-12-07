import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sceneOf } from '../src/lib/scenes.js'

test('a scene is the first part of the address, so moving inside one part of the site is not a scene change', () => {
  assert.equal(sceneOf('/'), '')
  assert.equal(sceneOf('/thanh-pho/dalat'), 'thanh-pho')
  assert.equal(sceneOf('/thanh-pho/hoian'), sceneOf('/thanh-pho/dalat'))
  assert.notEqual(sceneOf('/tour/1'), sceneOf('/thanh-pho/dalat'))
  assert.equal(sceneOf(undefined), '')
})
