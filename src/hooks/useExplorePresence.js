import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'
import { countPresence, explorerList } from '../lib/explorePassport.js'

const CHANNEL = 'explore3d'

/**
 * Who else is on the 3D explorer right now — name, colour and the landmark
 * each looks at (Supabase Realtime presence: nothing is stored, a visitor is
 * counted while the tab is open) — and the lanterns and reactions people send.
 * Without Supabase, or offline, it shows only this visitor.
 *
 * identity: { name, fallback, color } from explorerIdentity().
 */
export function useExplorePresence(landmarkId, identity, { onLantern, onReaction } = {}) {
  const [people, setPeople] = useState({ total: 0, byLandmark: {} })
  const [explorers, setExplorers] = useState([])
  const [selfKey] = useState(() => globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2))
  const channel = useRef(null)
  const handlers = useRef({ onLantern, onReaction })
  const me = useRef({ landmark: landmarkId ?? null, ...identity })
  useEffect(() => { handlers.current = { onLantern, onReaction } }, [onLantern, onReaction])
  useEffect(() => { me.current = { landmark: landmarkId ?? null, name: identity.name, fallback: identity.fallback, color: identity.color } }, [landmarkId, identity])

  useEffect(() => {
    if (!supabase) return undefined
    const ch = supabase.channel(CHANNEL, { config: { presence: { key: selfKey }, broadcast: { self: false } } })
    ch.on('presence', { event: 'sync' }, () => { const state = ch.presenceState(); setPeople(countPresence(state)); setExplorers(explorerList(state)) })
      .on('broadcast', { event: 'lantern' }, ({ payload }) => { if (typeof payload?.landmark === 'string') handlers.current.onLantern?.(payload.landmark) })
      .on('broadcast', { event: 'react' }, ({ payload }) => { if (typeof payload?.landmark === 'string' && typeof payload?.emoji === 'string') handlers.current.onReaction?.(payload.landmark, payload.emoji) })
      .subscribe((status) => { if (status === 'SUBSCRIBED') ch.track(me.current).catch(() => {}) })
    channel.current = ch
    return () => { channel.current = null; supabase.removeChannel(ch) }
  }, [selfKey])

  // Tell the others which landmark this visitor has open.
  useEffect(() => {
    const ch = channel.current
    if (ch?.state === 'joined') ch.track({ landmark: landmarkId ?? null, name: identity.name, fallback: identity.fallback, color: identity.color }).catch(() => {})
  }, [landmarkId, identity])

  // Only over the open socket: before it joins, supabase-js would fall back to one HTTP call per message.
  const send = useCallback((event, payload) => {
    const ch = channel.current
    if (ch?.state === 'joined') ch.send({ type: 'broadcast', event, payload }).catch(() => {})
  }, [])
  const sendLantern = useCallback((landmark) => send('lantern', { landmark }), [send])
  const sendReaction = useCallback((landmark, emoji) => send('react', { landmark, emoji }), [send])

  // Offline (or before the first sync) the list holds just this visitor.
  const list = explorers.length ? explorers : [{ key: selfKey, ...me.current }]
  return { people, explorers: list, selfKey, sendLantern, sendReaction }
}
