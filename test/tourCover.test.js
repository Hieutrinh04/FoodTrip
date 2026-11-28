import { test } from 'node:test'
import assert from 'node:assert/strict'
import { destinationPhoto } from '../src/lib/tourCover.js'
import { CITIES } from '../src/data/destinations.js'

test('a tour without a photo gets its destination photo, by the destination first', () => {
  assert.equal(destinationPhoto({ destination: 'Châu Đốc', title: 'Châu Đốc 2 ngày 1 đêm: Núi Sam – Trà Sư' }).src, '/media/cities/chaudoc.jpg')
  assert.equal(destinationPhoto({ destination: 'Vũng Tàu', title: 'Vũng Tàu – Long Hải 2 ngày 1 đêm' }).src, '/media/cities/vungtau.jpg')
  assert.equal(destinationPhoto({ destination: 'Hải Phòng', title: 'Hải Phòng – Cát Bà 2 ngày 1 đêm' }).src, '/media/cities/haiphong.jpg')
  // "Hà Nội – Sa Pa" starts in Hanoi but runs in Sa Pa: the destination field wins.
  assert.equal(destinationPhoto({ destination: 'Sa Pa', title: 'Hà Nội – Sa Pa 3 ngày 2 đêm' }).src, '/media/cities/sapa.jpg')
  assert.equal(destinationPhoto({ destination: 'Miền Tây', title: 'Cần Thơ – chợ nổi' }).src, '/media/cities/cantho.jpg')
  assert.equal(destinationPhoto({ destination: 'Lào Cai', title: 'Một tour' }), null)
})

test('every catalogue city has a photo to fall back on', () => {
  assert.deepEqual(CITIES.filter((c) => !c.image).map((c) => c.id), [])
})
