import { useCallback, useLayoutEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { draftPrefix, matchesDraft, sessionDrafts } from '../lib/sessionDrafts.js'

/** Same setter contract as useState; restores only a bounded, expiring form draft. */
export function useSessionDraftState(name, initial, validate) {
  const { user, loading } = useAuth()
  const owner = loading ? 'pending-auth' : user?.id ?? 'guest'
  const key = draftPrefix(owner, name)
  const create = carry => {
    const fallback = typeof initial === 'function' ? initial() : initial
    const saved = owner === 'pending-auth' ? undefined : sessionDrafts.read(key)
    const accepted = matchesDraft(saved, fallback) && (!validate || validate(saved))
    return { key, owner, name, value: accepted ? saved : carry ?? fallback }
  }
  const [stored, setStored] = useState(() => create())
  let current = stored
  if (stored.key !== key) {
    // Signing in from the form keeps guest edits. Switching accounts never carries them.
    const carry = stored.name === name && stored.owner === 'guest' && owner !== 'guest' ? stored.value : undefined
    current = create(carry)
    setStored(current)
  }
  useLayoutEffect(() => {
    if (owner !== 'pending-auth') sessionDrafts.write(key, current.value)
  }, [key, owner, current.value])
  const setValue = useCallback(next => setStored(previous => previous.key === key
    ? { ...previous, value: typeof next === 'function' ? next(previous.value) : next }
    : previous), [key])
  return [current.value, setValue]
}

/** Keep an uncertain booking retry id stable across navigation/reload. */
export function useDraftRequestKey(name, signature) {
  const [request, setRequest] = useSessionDraftState(`${name}:request`, () => ({ signature, key: crypto.randomUUID() }))
  if (request.signature !== signature) {
    const next = { signature, key: crypto.randomUUID() }
    setRequest(next)
    return next.key
  }
  return request.key
}
