import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avatarTone } from '../src/lib/avatarTone.js'

test('an author keeps one avatar colour, and names spread over the five', () => {
  assert.equal(avatarTone('Nguyễn Văn Phúc'), avatarTone('Nguyễn Văn Phúc'))
  const tones = new Set(['An', 'Bình', 'Chi', 'Dũng', 'Hà', 'Khoa', 'Lan', 'Minh', 'Nga', 'Phúc'].map(avatarTone))
  assert.ok(tones.size >= 3)
  for (const t of tones) assert.ok(t >= 0 && t < 5)
  assert.equal(avatarTone(), 0)
})
