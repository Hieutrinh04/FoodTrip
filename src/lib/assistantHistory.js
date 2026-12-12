import { supabase, hasSupabase } from './supabaseClient.js'

// A signed-in traveller's past conversations with the assistant, kept in their
// account (supabase/migrations/20261128100000_assistant_conversations.sql) so a
// chat can be picked up later or on another device. Guests keep only the
// current tab's conversation: on a shared computer the next person must not
// read it.

export const KEEP_MESSAGES = 40
export const HISTORY_LIMIT = 30

/**
 * What of a conversation is kept: its last messages, the trip being discussed
 * and the question the assistant asked back. The person's own bookings are
 * dropped from an answer that listed them (they are read fresh when asked);
 * a hand-off to staff and errors are not history.
 */
export function storableState({ messages = [], trip = null, pending = null } = {}) {
  const kept = messages
    .filter((m) => m && ['user', 'bot'].includes(m.from) && !m.handedOff && !m.error)
    .map(({ account, ...m }) => (account ? { ...m, signIn: false } : m))
    .filter((m) => m.from === 'user' || m.reply?.text || m.plan || m.places?.length)
  return { messages: kept.slice(-KEEP_MESSAGES), trip: trip ?? null, pending: pending ?? null }
}

/** The conversation's name in the history list: what the person first asked. */
export function conversationTitle(messages = []) {
  const first = messages.find((m) => m?.from === 'user' && typeof m.text === 'string' && m.text.trim())
  const text = (first?.text ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return null
  return text.length > 80 ? `${text.slice(0, 79).trimEnd()}…` : text
}

/** Whether there is anything worth saving: at least one question asked. */
export const worthSaving = (messages = []) => messages.some((m) => m?.from === 'user')

export async function listConversations() {
  if (!hasSupabase) return []
  const { data, error } = await supabase.from('assistant_conversations')
    .select('id, title, updated_at').order('updated_at', { ascending: false }).limit(HISTORY_LIMIT)
  if (error) throw error
  return data ?? []
}

export async function loadConversation(id) {
  const { data, error } = await supabase.from('assistant_conversations').select('id, state').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) return null
  const state = storableState(data.state ?? {})
  return { id: data.id, ...state }
}

/** Saves the conversation under its id, creating it the first time. */
export async function saveConversation(id, state) {
  if (!hasSupabase) return
  const kept = storableState(state)
  const title = conversationTitle(kept.messages)
  if (!title) return
  const { error } = await supabase.from('assistant_conversations').upsert({ id, title, state: kept }, { onConflict: 'id' })
  if (error) throw error
}

export async function deleteConversation(id) {
  const { error } = await supabase.from('assistant_conversations').delete().eq('id', id)
  if (error) throw error
}
