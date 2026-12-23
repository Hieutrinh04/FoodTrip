import { draftPrefix, sessionDrafts } from './sessionDrafts.js'
import { clearTransportSession } from './transportSession.js'

const bookingDraft = /^(?:planner:|bus-search:|bus-selection:|bus-trip:|bus-roundtrip:|flight-search:|hotel:|tour-reserve:|trip-cart:|__resume$)/

export function discardBookingSession(owner, store = sessionDrafts, clearTransport = clearTransportSession) {
  const prefix = draftPrefix(owner, '')
  const drafts = store.entries(prefix).filter(([key]) => bookingDraft.test(key.slice(prefix.length)))
  // Keep recovery payloads intact until a submitted booking's result is known.
  if (drafts.some(([key, value]) => /:(pending|pendingRequest)$/.test(key) && value)) {
    throw Error('pending-booking')
  }
  store.removeKeys(drafts.map(([key]) => key))
  clearTransport()
}
