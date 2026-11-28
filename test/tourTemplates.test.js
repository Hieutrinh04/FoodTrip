import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CITIES } from '../src/data/destinations.js'
import { TOUR_TEMPLATES, TEMPLATE_KINDS, templateDetails, templatesFor } from '../src/data/tourTemplates.js'
import { createToursFromTemplates } from '../src/lib/tours.js'

test('every template fits what tour_create and tour_update_details accept', () => {
  const ids = new Set()
  for (const x of TOUR_TEMPLATES) {
    assert.ok(!ids.has(x.id), `duplicate ${x.id}`); ids.add(x.id)
    assert.ok(x.title.length >= 3 && x.title.length <= 200, x.id)
    assert.ok(x.destination.length >= 2 && x.destination.length <= 200, x.id)
    assert.ok(x.description.length >= 20 && x.description.length <= 10000, x.id)
    assert.ok(x.summary.length <= 600, x.id)
    assert.ok(x.highlights.length >= 3 && x.highlights.length <= 10, x.id)
    assert.ok(x.schedule.length >= 1 && x.schedule.length <= 15, x.id)
    for (const day of x.schedule) assert.ok(day.title.trim() && day.title.length <= 200 && day.meals.length <= 120 && day.body.length <= 4000, x.id)
    assert.ok(x.includes.length >= 1 && x.includes.length <= 30 && x.excludes.length <= 30, x.id)
    for (const item of [...x.highlights, ...x.includes, ...x.excludes]) assert.ok(item.length <= 300, x.id)
    assert.ok(x.transport.length <= 120 && x.notes.length <= 3000, x.id)
    assert.ok(TEMPLATE_KINDS[x.kind], x.id)
  }
})

test('templates name real catalogue cities and cover every one', () => {
  const names = new Map(CITIES.map((c) => [c.id, c.name.vi]))
  for (const x of TOUR_TEMPLATES) assert.equal(names.get(x.city), x.destination, x.id)
  assert.deepEqual(new Set(TOUR_TEMPLATES.map((x) => x.city)), new Set(names.keys()))
})

test('templates state no price, phone, link, date or policy of their own', () => {
  for (const x of TOUR_TEMPLATES) {
    const text = JSON.stringify(templateDetails(x)) + x.title + x.description
    assert.doesNotMatch(text, /\d[\d.,]*\s*(?:đ|vnd|vnđ|k\b|triệu|usd|\$)/i, `${x.id}: price`)
    assert.doesNotMatch(text, /https?:|www\.|\b0\d{9}\b|@/i, `${x.id}: contact or link`)
    assert.doesNotMatch(text, /\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/, `${x.id}: date`)
    const details = templateDetails(x)
    assert.equal(details.cancel_policy, '', x.id)
    assert.equal(details.child_policy, '', x.id)
    assert.deepEqual(details.gallery, [], x.id)
  }
})

test("an operator's own cities come first", () => {
  const list = templatesFor(['Huế'])
  assert.equal(list[0].destination, 'Huế')
  assert.equal(list.length, TOUR_TEMPLATES.length)
})

test('each chosen template becomes one draft; failures are reported without stopping the rest', async () => {
  const [a, b, c] = TOUR_TEMPLATES
  const calls = []
  const rpc = async (name, args) => {
    calls.push([name, args])
    if (name === 'tour_create') {
      if (args.p_title === b.title) throw Object.assign(new Error('not-your-operator'), { code: 'not-your-operator' })
      return `id-${args.p_title}`
    }
    if (args.p_tour === `id-${c.title}`) throw new Error('details failed')
  }
  const { created, failed } = await createToursFromTemplates('op-1', [a, b, c], 'Số 1 phố Hàng Bạc', { rpc })
  assert.deepEqual(created.map((x) => x.template.id), [a.id])
  assert.deepEqual(failed.map((x) => [x.template.id, x.tourId]), [[b.id, null], [c.id, `id-${c.title}`]])
  assert.deepEqual(calls[0], ['tour_create', { p_operator: 'op-1', p_title: a.title, p_destination: a.destination, p_description: a.description, p_meeting: 'Số 1 phố Hàng Bạc' }])
  assert.equal(calls.filter(([name]) => name === 'tour_publish').length, 0, 'never published')
})
