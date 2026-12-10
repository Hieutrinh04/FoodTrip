import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCENES } from '../src/data/landmarks.js'
import { advanceTour, arriveTravel, createTravel, tourStops } from '../src/lib/walkTour.js'
import { readTourProgress, restoreTourProgress, saveTourProgress, tourCheckpoint } from '../src/lib/walkTourProgress.js'

const scene = SCENES['chua-mot-cot'], placeId = 'chua-mot-cot'
function memory() {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) }
}

test('reload preserves reached and skipped stops but never restores live motion or stale paths', () => {
  const travel = createTravel(tourStops(placeId, scene), 'tour'), storage = memory()
  arriveTravel(travel); advanceTour(travel); advanceTour(travel, true)
  Object.assign(travel, { status: 'walking', request: 128, cursor: 99, waypoint: 123, retries: 2 })
  saveTourProgress(placeId, travel, scene, storage)
  const saved = readTourProgress(placeId, scene, storage), restored = restoreTourProgress(saved, scene)
  assert.equal(restored.status, 'paused'); assert.equal(restored.stopIndex, 2)
  assert.deepEqual(restored.reached, ['photo']); assert.deepEqual(restored.skipped, ['lantern'])
  assert.equal(restored.request, undefined); assert.equal(restored.cursor, 1)
  assert.equal(restored.waypoint, null); assert.equal(restored.retries, 0)
  assert.equal(readTourProgress('chua-cau', scene, storage), null)
  arriveTravel(restored); advanceTour(restored)
  assert.equal(saveTourProgress(placeId, restored, scene, storage), null)
  assert.equal(readTourProgress(placeId, scene, storage), null)
})

test('malformed, outdated and inconsistent checkpoints are ignored', () => {
  const valid = tourCheckpoint(createTravel(tourStops(placeId, scene), 'tour'), scene)
  for (const changed of [
    { stops: ['removed-stop'] }, { stops: ['photo', 'photo'] }, { stops: 'photo' },
    { stopIndex: -1 }, { stopIndex: 3 }, { stopIndex: 0.5 },
    { reached: ['incense'] }, { reached: ['photo', 'photo'] },
    { stopIndex: 1, reached: ['photo'], skipped: ['photo'] },
    { stopIndex: 1 }, { skipped: ['photo'] }, { reached: null },
  ]) assert.equal(restoreTourProgress({ ...valid, ...changed }, scene), null, JSON.stringify(changed))
  const storage = memory()
  for (const value of ['{broken', 'null', 'false', JSON.stringify({ ...valid, version: 2 })]) {
    storage.setItem(`foodtrip.walk.tour.${placeId}`, value)
    assert.equal(readTourProgress(placeId, scene, storage), null)
  }
})

test('storage denial does not prevent tours, and discard clears the saved checkpoint', () => {
  const travel = createTravel(['photo'], 'tour')
  const denied = { getItem() { throw new Error('denied') }, setItem() { throw new Error('quota') }, removeItem() { throw new Error('denied') } }
  assert.equal(readTourProgress(placeId, scene, denied), null)
  assert.ok(saveTourProgress(placeId, travel, scene, denied))
  assert.equal(saveTourProgress(placeId, null, scene, denied), null)
  const storage = memory()
  saveTourProgress(placeId, travel, scene, storage)
  assert.ok(readTourProgress(placeId, scene, storage))
  saveTourProgress(placeId, null, scene, storage)
  assert.equal(readTourProgress(placeId, scene, storage), null)
})
