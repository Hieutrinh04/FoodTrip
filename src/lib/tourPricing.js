// A tour party's price, exactly as public.tour_party_price computes it on the
// server (which has the final word: a mismatch is refused as price-changed).
//   adult  = departure price + the chosen lodging's surcharge
//   child  = adult × child_price_pct %   (adult price when the tour sets none)
//   infant = free (at most one per adult, no seat)
//   + single-room supplement × rooms
// Pure: no I/O.

export const MAX_SEATS = 20

/**
 * The tour's pricing rules with safe defaults (older rows have none). Reads
 * either the `pricing` object travellers' RPCs return or, for the operator's
 * own tours row, the same-named columns directly.
 */
export function pricingOf(row) {
  const p = row?.pricing ?? row ?? {}
  return {
    tourCode: p.tour_code ?? null,
    childPct: p.child_price_pct ?? null,
    childAgeMin: p.child_age_min ?? null,
    childAgeMax: p.child_age_max ?? null,
    lodging: p.lodging ?? null,
    lodgingOptions: Array.isArray(p.lodging_options) ? p.lodging_options : [],
  }
}

/**
 * The quote for a party, or { error } with the same code the server raises.
 * `party`: { adults, children, infants, lodging (index or null), singleRooms }.
 */
export function partyPrice(departurePrice, pricing, party) {
  const adults = Math.trunc(Number(party.adults) || 0)
  const children = Math.trunc(Number(party.children) || 0)
  const infants = Math.trunc(Number(party.infants) || 0)
  const singleRooms = Math.trunc(Number(party.singleRooms) || 0)
  const options = pricing.lodgingOptions
  if (adults < 1 || children < 0 || infants < 0 || adults + children > MAX_SEATS) return { error: 'invalid-seats' }
  if (infants > adults || infants > 10) return { error: 'too-many-infants' }
  let option = null
  if (options.length) {
    const i = party.lodging
    if (i == null || i < 0 || i >= options.length) return { error: 'lodging-required' }
    option = options[i]
  } else if (party.lodging != null) return { error: 'lodging-unavailable' }
  if (singleRooms < 0 || singleRooms > adults) return { error: 'invalid-single-rooms' }
  if (singleRooms > 0 && !options.length) return { error: 'lodging-unavailable' }
  const adultUnit = Number(departurePrice) + Number(option?.extra ?? 0)
  // Postgres round() on numeric rounds halves away from zero, as Math.round does for positives.
  const childUnit = pricing.childPct == null ? adultUnit : Math.round((adultUnit * pricing.childPct) / 100)
  const singleUnit = Number(option?.single ?? 0)
  return {
    total: adults * adultUnit + children * childUnit + singleRooms * singleUnit,
    adultUnit, childUnit, singleUnit, adults, children, infants, singleRooms,
    seats: adults + children, lodging: option?.name ?? null,
  }
}

/** "4–11 tuổi" / "ages 4–11", or null when the tour gives no ages. */
export function childAgeLabel(pricing, lang = 'vi') {
  const { childAgeMin: min, childAgeMax: max } = pricing
  if (min == null && max == null) return null
  const range = min != null && max != null ? `${min}–${max}` : min != null ? `${min}+` : `≤${max}`
  return lang === 'vi' ? `${range} tuổi` : `ages ${range}`
}

/** Price rows for the tour page: one per lodging standard (or one without). */
export function priceTable(departurePrice, pricing) {
  const rows = pricing.lodgingOptions.length ? pricing.lodgingOptions : [null]
  return rows.map((option, i) => {
    const q = partyPrice(departurePrice, pricing, { adults: 1, children: 0, infants: 0, lodging: option ? i : null, singleRooms: 0 })
    const child = pricing.childPct == null ? null : Math.round((q.adultUnit * pricing.childPct) / 100)
    return { name: option?.name ?? null, adult: q.adultUnit, child, single: option ? Number(option.single ?? 0) : null }
  })
}

/** "2 người lớn, 1 trẻ em, 1 em bé · Khách sạn 4 sao · 1 phòng đơn" (or "3 người" for older rows). */
export function partyLabel(r, t) {
  const kids = Number(r.children ?? 0); const babies = Number(r.infants ?? 0)
  const adults = r.adults ?? (Number(r.seats) - kids)
  const who = kids || babies
    ? [t(`${adults} người lớn`, `${adults} adult(s)`), kids && t(`${kids} trẻ em`, `${kids} child(ren)`), babies && t(`${babies} em bé`, `${babies} infant(s)`)].filter(Boolean).join(', ')
    : t(`${r.seats} người`, `${r.seats} people`)
  return [who, r.lodging_option ?? r.lodging, Number(r.single_rooms) > 0 && t(`${r.single_rooms} phòng đơn`, `${r.single_rooms} single room(s)`)].filter(Boolean).join(' · ')
}
