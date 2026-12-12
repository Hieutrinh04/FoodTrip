import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reportPayload, reportResultText, REPORT_REASONS, REPORT_KINDS, NOTE_LIMIT } from '../src/lib/reports.js'

const ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const code = (fn) => { try { fn(); return null } catch (err) { return err.code } }
const t = (vi) => vi

test('a report names a known kind, a uuid and a known reason', () => {
  assert.deepEqual(reportPayload('community_post', ID.toUpperCase(), 'spam', '  '), { p_kind: 'community_post', p_id: ID, p_reason: 'spam', p_note: null })
  assert.equal(code(() => reportPayload('itinerary', ID, 'spam')), 'invalid')
  assert.equal(code(() => reportPayload('community_post', 'not-a-uuid', 'spam')), 'invalid')
  assert.equal(code(() => reportPayload('community_post', ID, 'boring')), 'reason')
})

test('"other" needs a description and notes are capped', () => {
  assert.equal(code(() => reportPayload('place_review', ID, 'other', '')), 'note-required')
  assert.equal(reportPayload('place_review', ID, 'other', ' fake photos ').p_note, 'fake photos')
  assert.equal(code(() => reportPayload('place_review', ID, 'spam', 'x'.repeat(NOTE_LIMIT + 1))), 'note')
})

test('every server answer has its own message, unknown ones a generic retry', () => {
  const answers = ['ok', 'duplicate', 'own', 'not_found', 'limit', 'note-required', 'note', 'not-installed']
  const texts = answers.map((a) => reportResultText(a, t))
  assert.equal(new Set(texts).size, answers.length)
  assert.match(reportResultText('something-new', t), /thử lại/)
})

test('kinds and reasons match the database check constraints', async () => {
  const { readFile } = await import('node:fs/promises')
  const sql = await readFile(new URL('../supabase/migrations/20261118090000_content_reports.sql', import.meta.url), 'utf8')
  for (const k of REPORT_KINDS) assert.match(sql, new RegExp(`'${k}'`))
  for (const r of REPORT_REASONS) assert.match(sql, new RegExp(`'${r.id}'`))
})
