import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asksEvents, eventsAnswer } from '../src/lib/assistantEvents.js'

const NOW = Date.parse('2026-11-06T12:00:00Z') // Friday 19:00 in Vietnam

test('event questions are recognised; booking and partner questions are not', () => {
  for (const q of ['Có lễ hội gì ở Đà Lạt không?', 'chợ đêm Hà Nội mở mấy giờ', 'cuối tuần này có sự kiện ẩm thực nào', 'phố đi bộ Huế', 'any food festival in Hoi An?']) assert.equal(asksEvents(q), true, q)
  for (const q of ['Quán phở ngon ở Hà Nội', 'Huỷ phòng có được hoàn tiền không?', 'Lên lịch 2 ngày ở Đà Lạt', 'đăng ký đối tác sự kiện']) assert.equal(asksEvents(q), false, q)
})

test('events in the city: on now and coming, soonest first, each linked', async () => {
  const list = async ({ cityId }) => {
    assert.equal(cityId, 'hanoi')
    return [
      { id: 'past', title_vi: 'Đã qua', starts_at: '2026-10-01T10:00:00+07:00', ends_at: '2026-10-01T12:00:00+07:00' },
      { id: 'later', title_vi: 'Lễ hội tháng 12', starts_at: '2026-12-01T10:00:00+07:00', ends_at: '2026-12-01T20:00:00+07:00' },
      { id: 'now', title_vi: 'Chợ đêm phố cổ', weekly_days: [5, 6], weekly_start: '18:00', weekly_end: '23:00' },
    ]
  }
  const reply = await eventsAnswer({ cityId: 'hanoi' }, 'vi', { list, now: NOW })
  const lines = reply.text.split('\n')
  assert.match(lines[1], /^• Chợ đêm phố cổ — Thứ 6, Thứ 7 · 18:00–23:00 \(đang diễn ra\)$/)
  assert.match(lines[2], /^• Lễ hội tháng 12 — .*\(sắp diễn ra\)$/)
  assert.equal(lines.length, 3)
  assert.deepEqual(reply.links.map((l) => l.to), ['/su-kien/now', '/su-kien/later', '/su-kien?city=hanoi'])
})

test('asks the city, says what is missing, and never invents events', async () => {
  assert.equal((await eventsAnswer({}, 'vi', { list: async () => [] })).need, 'dest')
  assert.match((await eventsAnswer({ destinationQuery: 'Pleiku' }, 'vi', { list: async () => [] })).text, /chưa có Pleiku/)
  assert.match((await eventsAnswer({ cityId: 'hue' }, 'vi', { list: async () => [], now: NOW })).text, /Chưa có sự kiện ẩm thực nào được đăng ở Huế/)
  assert.match((await eventsAnswer({ cityId: 'hue' }, 'vi', { list: async () => { throw new Error('PGRST205') } })).text, /chưa tải được/)
})
