// Offers from partners (migration 20261104100000): free entry, a discount or a
// combo a stay or tour operator announces, valid between two dates. An offer
// is information only — it never changes a booking's price or payment; the
// partner confirms it to the guest.

import { supabase, hasSupabase } from './supabaseClient.js'

export const OFFER_TYPES = {
  free: { vi: 'Miễn phí', en: 'Free' },
  discount: { vi: 'Giảm giá', en: 'Discount' },
  combo: { vi: 'Combo', en: 'Combo' },
}

/** Current public offers, optionally of one city, one hotel or one tour. Null when unavailable. */
export async function activeOffers({ cityId = null, hotel = null, tourId = null } = {}, { rpc = hasSupabase ? (args) => supabase.rpc('active_offers', args) : null } = {}) {
  if (!rpc) return null
  try {
    const { data, error } = await rpc({ p_city: cityId, p_hotel: hotel, p_tour: tourId })
    return !error && Array.isArray(data) ? data : null
  } catch {
    return null
  }
}

const COLUMNS = 'id,property_id,operator_id,tour_id,city_id,title,details,offer_type,terms_note,valid_from,valid_until,status,admin_hidden,hidden_note,created_at,updated_at'

/** A partner's own offers (RLS: its owner, staff, managers and guides). */
export async function partnerOffers({ propertyId = null, operatorId = null }) {
  let query = supabase.from('partner_offers').select(COLUMNS).order('valid_until', { ascending: false })
  query = propertyId ? query.eq('property_id', propertyId) : query.eq('operator_id', operatorId)
  const { data, error } = await query
  if (error) throw error
  return data
}

const todayVn = (now = Date.now()) => new Date(now + 7 * 3600 * 1000).toISOString().slice(0, 10)

/** Where an offer stands for its partner: running, scheduled, ended, paused or hidden by FoodTrip. */
export function offerState(offer, now = Date.now()) {
  if (offer.admin_hidden) return 'hidden'
  if (offer.status === 'paused') return 'paused'
  const today = todayVn(now)
  if (today < offer.valid_from) return 'scheduled'
  if (today > offer.valid_until) return 'ended'
  return 'running'
}

/** The row to save from the form, or { error } naming the field that is wrong. */
export function offerPayload(form, { propertyId = null, operatorId = null } = {}, now = Date.now()) {
  const text = (v) => String(v ?? '').trim()
  const row = {
    city_id: text(form.city_id), title: text(form.title), details: text(form.details),
    offer_type: form.offer_type, terms_note: text(form.terms_note) || null,
    valid_from: text(form.valid_from) || todayVn(now), valid_until: text(form.valid_until),
    tour_id: operatorId && form.tour_id ? form.tour_id : null,
  }
  if (!propertyId === !operatorId) return { error: 'target' }
  if (row.title.length < 3) return { error: 'title' }
  if (row.details.length < 10) return { error: 'details' }
  if (!OFFER_TYPES[row.offer_type]) return { error: 'offer_type' }
  if (!/^[a-z]{2,20}$/.test(row.city_id)) return { error: 'city_id' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.valid_until) || row.valid_until < row.valid_from) return { error: 'valid_until' }
  const days = (Date.parse(row.valid_until) - Date.parse(row.valid_from)) / 86400000
  if (days > 366) return { error: 'too_long' }
  return { row: propertyId ? { ...row, property_id: propertyId } : { ...row, operator_id: operatorId } }
}

export async function saveOffer(row, id = null) {
  const { property_id: _p, operator_id: _o, ...changes } = row
  const { error } = id
    ? await supabase.from('partner_offers').update(changes).eq('id', id)
    : await supabase.from('partner_offers').insert(row)
  if (error) throw error
}

export async function setOfferPaused(id, paused) {
  const { error } = await supabase.from('partner_offers').update({ status: paused ? 'paused' : 'active' }).eq('id', id)
  if (error) throw error
}

export async function deleteOffer(id) {
  const { error } = await supabase.from('partner_offers').delete().eq('id', id)
  if (error) throw error
}

export async function adminListOffers() {
  const { data, error } = await supabase.rpc('admin_list_offers')
  if (error) throw error
  return data ?? []
}

export async function adminSetOfferHidden(id, hidden, note = null) {
  const { error } = await supabase.from('partner_offers').update({ admin_hidden: hidden, hidden_note: hidden ? note || null : null }).eq('id', id)
  if (error) throw error
}
