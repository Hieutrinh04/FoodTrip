import { draftPrefix, queryDraftKey, sessionDrafts } from './sessionDrafts.js'

// A fresh click from the planner starts with its route; reloading a ticket
// page still restores the customer's in-progress edits as usual.
export function resetPlannerTicketDraft(owner, path) {
  const params = new URLSearchParams(path.split('?')[1])
  if (params.get('source') !== 'planner') return
  const type = params.get('type') === 'flight' ? 'flight' : 'bus'
  const prefix = draftPrefix(owner, `${type}-search:${queryDraftKey(params)}:`)
  sessionDrafts.removeKeys([prefix + 'form', prefix + 'roundTrip'])
}
