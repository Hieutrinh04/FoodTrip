/** Presentation only: retain stored identifiers and payment modes verbatim. */
export function serviceDisplayName(value, lang = 'vi') {
  if (typeof value !== 'string') return value
  return value.replace(/FoodTrip Air Demo/gi, 'FoodTrip Air')
    .replace(/\bdemo\b/gi, lang === 'vi' ? 'mô phỏng' : 'simulation')
}

export function displaySummary(item, lang) {
 const text = serviceDisplayName(item.summary, lang) ?? ''
 if (item.kind !== 'hotel') return text
 return text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1')
   .replace(/(\d+) khách$/, (_, n) => lang === 'vi' ? n + ' khách' : n + (Number(n) === 1 ? ' guest' : ' guests'))
}
