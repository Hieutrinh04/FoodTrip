import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'
import { cleanChat } from '../lib/walk.js'

const MOVE_EVERY_MS = 100 // while walking: smooth enough, and well inside Realtime's limits
const IDLE_EVERY_MS = 1500 // standing still: a heartbeat, so newcomers see where everyone is
const CHAT_GAP_MS = 1200
const ACT_GAP_MS = 1500

/**
 * One landmark's shared space: who is here (presence), where each stands
 * (positions broadcast while they move), what they say and do. Nothing is
 * stored; it lasts while the tab is open. Positions live in a ref, read by the
 * scene every frame, so ten updates a second never re-render the page.
 */
export function usePlaceRoom(placeId, identity, { onAct, onReact } = {}) {
  const [selfKey] = useState(() => globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2))
  const [peers, setPeers] = useState([]) // [{ key, name, fallback, color }]
  const [chat, setChat] = useState([]) // [{ id, key, text, at }]
  const positions = useRef(new Map()) // key → { x, y, z, r, moving, at }
  const channel = useRef(null)
  const lastSent = useRef({ at: 0, x: NaN, y: NaN, z: NaN, moving: false })
  const lastChat = useRef(0), lastAct = useRef(0)
  const handlers = useRef({ onAct, onReact })
  useEffect(() => { handlers.current = { onAct, onReact } }, [onAct, onReact])
  const me = useRef(identity)
  useEffect(() => { me.current = identity }, [identity])

  const pushChat = useCallback((key, text) => {
    setChat((list) => [...list.slice(-39), { id: `${Date.now()}-${Math.random()}`, key, text, at: Date.now() }])
  }, [])

  useEffect(() => {
    if (!supabase || !placeId) return undefined
    const ch = supabase.channel(`explore3d:${placeId}`, { config: { presence: { key: selfKey }, broadcast: { self: false } } })
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState()
      const list = Object.entries(state).map(([key, metas]) => ({ key, ...(metas?.[0] ?? {}) })).filter((p) => p.key !== selfKey)
      for (const key of positions.current.keys()) if (!state[key]) positions.current.delete(key)
      setPeers(list)
    })
      .on('broadcast', { event: 'pos' }, ({ payload: p }) => {
        if (!p || typeof p.k !== 'string' || p.k === selfKey || ![p.x, p.z, p.r].every(Number.isFinite)) return
        positions.current.set(p.k, { x: p.x, y: Number.isFinite(p.y) ? p.y : 0, z: p.z, r: p.r, moving: Boolean(p.m), at: performance.now() })
      })
      .on('broadcast', { event: 'chat' }, ({ payload: p }) => {
        const text = cleanChat(p?.t)
        if (typeof p?.k === 'string' && text) pushChat(p.k, text)
      })
      .on('broadcast', { event: 'act' }, ({ payload: p }) => { if (typeof p?.k === 'string' && typeof p?.spot === 'string') handlers.current.onAct?.(p.k, p.spot) })
      .on('broadcast', { event: 'react' }, ({ payload: p }) => { if (typeof p?.k === 'string' && typeof p?.e === 'string') handlers.current.onReact?.(p.k, p.e.slice(0, 4)) })
      .subscribe((status) => { if (status === 'SUBSCRIBED') ch.track({ name: me.current.name, fallback: me.current.fallback, color: me.current.color }).catch(() => {}) })
    channel.current = ch
    const positionMap = positions.current
    return () => { channel.current = null; positionMap.clear(); supabase.removeChannel(ch) }
  }, [placeId, selfKey, pushChat])

  const joined = () => channel.current?.state === 'joined'

  /** Called by the scene every frame with this visitor's place; sends only as often as needed. */
  const reportPosition = useCallback((x, z, r, moving, y = 0) => {
    if (!joined()) return
    const now = performance.now(), last = lastSent.current
    const changed = Math.hypot(x - last.x, z - last.z, y - last.y) > 0.02 || moving !== last.moving
    if (now - last.at < (changed ? MOVE_EVERY_MS : IDLE_EVERY_MS)) return
    lastSent.current = { at: now, x, y, z, moving }
    channel.current.send({ type: 'broadcast', event: 'pos', payload: { k: selfKey, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), r: +r.toFixed(2), m: moving ? 1 : 0 } }).catch(() => {})
  }, [selfKey])

  /** Says something to everyone here; returns false when it may not be sent (see cleanChat) or too soon. */
  const say = useCallback((raw) => {
    const text = cleanChat(raw)
    if (!text || Date.now() - lastChat.current < CHAT_GAP_MS) return false
    lastChat.current = Date.now()
    pushChat(selfKey, text)
    if (joined()) channel.current.send({ type: 'broadcast', event: 'chat', payload: { k: selfKey, t: text } }).catch(() => {})
    return true
  }, [selfKey, pushChat])

  /** Does a spot's action: shown here at once, and to everyone else. */
  const act = useCallback((spot) => {
    if (Date.now() - lastAct.current < ACT_GAP_MS) return false
    lastAct.current = Date.now()
    handlers.current.onAct?.(selfKey, spot)
    if (joined()) channel.current.send({ type: 'broadcast', event: 'act', payload: { k: selfKey, spot } }).catch(() => {})
    return true
  }, [selfKey])

  const react = useCallback((emoji) => {
    handlers.current.onReact?.(selfKey, emoji)
    if (joined()) channel.current.send({ type: 'broadcast', event: 'react', payload: { k: selfKey, e: emoji } }).catch(() => {})
  }, [selfKey])

  return { selfKey, peers, positions, chat, reportPosition, say, act, react }
}
