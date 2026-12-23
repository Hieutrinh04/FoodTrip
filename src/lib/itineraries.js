import { supabase, hasSupabase } from './supabaseClient.js'
import { isUuid } from './communityValidation.js'
import { getPlace, registerCustomPlaces } from '../data/destinations.js'

/**
 * Trip-wide details kept on the first stop, inside the days jsonb: the start
 * date (a copy, for databases without start_date yet) and the home city the
 * traveller sets off from, which has no column of its own.
 */
function daysWithTripMeta(days, { startDate, originId, services }) {
  if (!startDate && !originId && !services.length) return days
  const meta = { ...(services.length ? { _tripServices: services } : {}), ...(startDate ? { _tripStartDate: startDate } : {}), ...(originId ? { _tripOrigin: originId } : {}) }
  const firstDay = days.findIndex(day => day.length > 0)
  return days.map((day, dayIndex) => day.map((stop, stopIndex) => (
    dayIndex === firstDay && stopIndex === 0 ? { ...stop, ...meta } : stop
  )))
}

export function normalizeItinerary(row) {
  if (!row) return row
  registerCustomPlaces((row.days ?? []).flat().map((s) => s.placeSnapshot).filter((p) => p?.id && p.name && p.address))
  const first = row.days?.flat().find(stop => stop._tripStartDate || stop._tripOrigin || stop._tripServices) ?? row.tours?.[0]
  return { ...row, ...(first?._tripServices ? { services: first._tripServices } : {}), start_date: row.start_date ?? first?._tripStartDate ?? null, origin_id: first?._tripOrigin ?? null }
}

export async function saveItinerary({ id, userId, cityId, customCityName, duration, startDate, budget, people, transport, prefs, originId = null, days, hotels, tours = [], services = [], isPublic = false }, { client = supabase } = {}) {
  if (!client) throw new Error('no-supabase')
  const payload = {
    user_id: userId,
    city_id: cityId ?? null,
    custom_city_name: customCityName ?? null,
    duration,
    start_date: startDate ?? null,
    budget,
    people,
    transport,
    prefs,
    // The embedded copy keeps the date available during the rollout window in
    // which the remote database may not have applied start_date yet.
    days: daysWithTripMeta(days.map((day) => day.map((stop) => {
      const place = getPlace(stop.placeId) ?? stop.placeSnapshot
      return place?.source || place?.googlePlaceId ? { ...stop, placeSnapshot: place } : stop
    })), { startDate, originId, services }),
    hotels: hotels ?? [],
    is_public: isPublic,
  }
  // Only sent when there are tours, so a plain trip still saves on a database
  // without the tours column.
  if (tours?.length || id) payload.tours = tours.map((tour, index) => index === 0
    ? { ...tour, ...(services.length && !days.some(day => day.length) ? { _tripServices: services } : {}), _tripStartDate: startDate ?? null, _tripOrigin: originId ?? null } : tour)
  // Editing must preserve an already shared trip's visibility and link.
  if (id && !isPublic) delete payload.is_public
  const write = () => (id
    ? client.from('itineraries').update(payload).eq('id', id).eq('user_id', userId)
    : client.from('itineraries').insert(payload)).select('id').single()
  let { data, error } = await write()
  // Keep saves working while an existing deployment is waiting for the new
  // start_date migration. Once migrated, every new trip retains its dates.
  if (error?.code === 'PGRST204' && error.message?.includes('start_date')) {
    delete payload.start_date
    const fallback = await write()
    data = fallback.data
    error = fallback.error
  }
  if (error) throw error
  return data.id
}

export async function getMyItineraries(userId) {
  if (!hasSupabase) throw new Error('no-supabase')
  const { data, error } = await supabase
    .from('itineraries')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map(normalizeItinerary)
}

export async function deleteItinerary(id) {
  if (!hasSupabase) throw new Error('no-supabase')
  const { error } = await supabase.from('itineraries').delete().eq('id', id).select('id').single()
  if (error) throw error
}

/** Marks a saved itinerary public/private — sharing needs an explicit opt-in. */
export async function setItineraryPublic(id, isPublic) {
  if (!hasSupabase) throw new Error('no-supabase')
  const { error } = await supabase.from('itineraries').update({ is_public: isPublic }).eq('id', id).select('id').single()
  if (error) throw error
}

/** Fetches a shared itinerary by id, for anonymous visitors too. Shared trips can be opened by link but not listed. */
export async function getPublicItinerary(id, { client = supabase } = {}) {
  if (!client || !isUuid(id)) return null
  try {
    const { data, error } = await client.rpc('shared_itinerary', { p_id: id })
    // Fail closed during rollout/network errors; never fall back to table reads.
    if (error || !data) return null
    const publicTrip = { ...data }
    delete publicTrip.user_id
    return normalizeItinerary(publicTrip)
  } catch { return null }
}
