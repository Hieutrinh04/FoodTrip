// Editing replaces the selected service, including both legs of an explicit
// bus bundle. Adding an unrelated service leaves the edited choice intact.
export function mergeTripCart(items,incoming,editingId=null){
 const edited=items.find(item=>item.id===editingId)
 const replacing=edited&&incoming.every(item=>item.kind===edited.kind)
 const replaced = items.filter(item => (replacing && item.id === edited.id) ||
   incoming.some(next => next.identity === item.identity ||
     (item.kind === 'hotel' && next.kind === 'hotel') ||
     (item.kind === next.kind && item.routes?.some(route => next.routes?.includes(route)))))
 const bundles = new Set(replaced.map(item => item.bundle).filter(Boolean))
 const keep = items.filter(item => !replaced.includes(item) && !bundles.has(item.bundle))
 const result=[...keep,...incoming]
 if(result.length>20)throw Error('Giỏ chuyến đi tối đa 20 dịch vụ.')
 return result
}

export function hotelIdOf(item) {
  if (item?.kind !== 'hotel') return null
  return item.hotelId ?? item.identity?.split(':')[1] ?? null
}

export function itineraryServices(items) {
  return items.filter(item => ['hotel', 'bus', 'flight'].includes(item.kind))
    .map(({ kind, title, summary, total }) => ({ kind, title, summary, total }))
}

export function hotelSelection(hotel, room, stay) {
  const { checkIn, checkOut, guests } = stay
  const total = Number(room.total_price)
  const params = new URLSearchParams({ in: checkIn, out: checkOut, guests, room: room.id, source: 'planner' })
  return {
    kind: 'hotel', hotelId: hotel.id, identity: 'hotel:' + hotel.id + ':' + checkIn + ':' + checkOut,
    title: hotel.name, summary: room.name + ' · ' + checkIn + ' → ' + checkOut + ' · ' + guests + ' khách',
    total, editHref: '/booking/' + encodeURIComponent(hotel.id) + '?' + params,
    args: { room: room.id, checkIn, checkOut, guests, total },
  }
}
