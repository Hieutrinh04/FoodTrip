import {TripCartContext} from './tripCartStore.js'
import {useSessionDraftState} from '../../hooks/useSessionDraftState.js'
import {partyPrice, pricingOf} from '../../lib/tourPricing.js'
import {tripDate} from '../../lib/tripOrders.js'
import {useLanguage} from '../../i18n/LanguageContext.jsx'
import {mergeTripCart, hotelIdOf} from '../../lib/tripCart.js'
import {draftPrefix, sessionDrafts, queryDraftKey} from '../../lib/sessionDrafts.js'
import {useAuth} from '../../auth/AuthContext.jsx'
import {useNavigate} from 'react-router-dom'
import {discardBookingSession} from '../../lib/endBookingSession.js'

export function TripCartProvider({children}){
 const {user}=useAuth(),navigate=useNavigate()
 const [items,setItems]=useSessionDraftState('trip-cart:items',[])
 const [pending,setPending]=useSessionDraftState('trip-cart:pending',null)
 const [editing,setEditing]=useSessionDraftState('trip-cart:editing',null)
 const {lang} = useLanguage()
 const [selectedTours, setSelectedTours] = useSessionDraftState('planner:selectedTours', [])
 const [itineraryTours, setItineraryTours] = useSessionDraftState('planner:itineraryTours', [])

 function updateTours(tours, people, change) {
  if (pending) throw Error('Hãy kiểm tra đơn đang gửi trước khi thay đổi tour.')
  const previous = new Set(selectedTours.map(tour => tour.id))
  const keep = items.filter(item => item.kind !== 'tour' || !previous.has(item.args.departure))
  const incoming = tours.map(tour => {
   if (!tour.payment?.online) throw Error('Tour này chưa hỗ trợ thanh toán chung.')
   const old = items.find(item => item.identity === 'tour:' + tour.id)
   const pricing = pricingOf(tour)
   const options = pricing.lodgingOptions
   const saved = old?.args
   const party = saved && saved.adults + saved.children + saved.infants === people
    ? { ...saved, singleRooms: saved.singles }
    : { adults: people, children: 0, infants: 0, singleRooms: 0 }
   if (change?.id === tour.id) Object.assign(party, change.values)
   const lodging = options.length ? (options[party.lodging] ? party.lodging : 0) : null
   const quote = partyPrice(tour.price, pricing, { ...party, lodging, singleRooms: options.length ? party.singleRooms : 0 })
   if (quote.error) throw Error('Vui lòng kiểm tra lại số khách và phòng của tour.')
   return {
    id: old?.id ?? crypto.randomUUID(), kind: 'tour', identity: 'tour:' + tour.id,
    fromPlanner: true, title: tour.title, total: quote.total,
    summary: tour.operator_name + ' · ' + tripDate(tour.starts_at, lang) + ' → ' + tripDate(tour.ends_at, lang),
    editHref: '/plan#tour-card-' + (tour.tour_id ?? tour.id),
    args: { departure: tour.id, adults: quote.adults, children: quote.children, infants: quote.infants,
     lodging, singles: quote.singleRooms, lodgingName: quote.lodging, total: quote.total },
   }
  })
  const next = mergeTripCart(keep, incoming)
  if (JSON.stringify(next) !== JSON.stringify(items)) setItems(next)
  if (JSON.stringify(tours) !== JSON.stringify(selectedTours)) {
   setSelectedTours(tours)
   setItineraryTours(tours)
  }
  if (items.some(item => item.id === editing && item.kind === 'tour')) setEditing(null)
 }

 function commitSelections(next) {
  const removed = items.filter(item => !next.some(row => row.id === item.id))
  const keys = []
  for (const item of removed) {
   if (next.some(row => row.identity === item.identity)) continue
   const params = new URLSearchParams(item.editHref?.split('?')[1])
   if (item.kind === 'hotel') keys.push('hotel:' + hotelIdOf(item) + ':selectedRoomKey')
   if (item.kind === 'flight') {
    const prefix = 'flight-search:' + queryDraftKey(params)
    if (!next.some(row => row.kind === 'flight' && row.editHref === item.editHref)) {
     keys.push(prefix + ':selected', prefix + ':seatPick')
    }
   }
   if (item.kind === 'bus') {
    keys.push(item.bundle
     ? 'bus-roundtrip:' + params.get('out') + ':' + params.get('back') + ':' + item.args.seats.length + ':seats'
     : 'bus-trip:' + item.args.trip + ':seats')
   }
  }
  const removedTrips = new Set(removed.filter(item => item.kind === 'bus').map(item => item.args.trip))
  const staleKeys = keys.map(key => draftPrefix(user?.id, key))
  if (removedTrips.size) {
   for (const prefix of ['bus-selection:', 'bus-search:']) {
    for (const [key, value] of sessionDrafts.entries(draftPrefix(user?.id, prefix))) {
     if (key.endsWith(':selected') && (removedTrips.has(value?.out) || removedTrips.has(value?.back))) {
      staleKeys.push(key, key.replace(/:selected$/, ':leg'))
     }
    }
   }
  }
  if (staleKeys.length) sessionDrafts.removeKeys(staleKeys)
  sessionDrafts.write(draftPrefix(user?.id, 'planner:saveTripStatus'), 'idle')
  setItems(next)
  setEditing(null)
 }
 function add(next) {
  if (pending) throw Error('Hãy kiểm tra yêu cầu đặt chung đang gửi trước khi sửa giỏ.')
  const incoming = (Array.isArray(next) ? next : [next]).map(item => ({ ...item, id: item.id ?? crypto.randomUUID() }))
  commitSelections(mergeTripCart(items, incoming, editing))
 }
 function remove(id) {
  if (pending) return
  const item = items.find(row => row.id === id)
  if (item?.kind === 'tour') {
   const keep = tour => tour.id !== item.args.departure
   setSelectedTours(old => old.filter(keep))
   setItineraryTours(old => old.filter(keep))
  }
  if (item) commitSelections(items.filter(row => row.id !== id && (!item.bundle || row.bundle !== item.bundle)))
 }
 function clear(){setItems([]);setEditing(null);setSelectedTours([]);setItineraryTours([])}
 function completeCheckout(){
  clear()
  setPending(null)
  const keys=sessionDrafts.entries(draftPrefix(user?.id,'planner:')).map(([key])=>key)
  sessionDrafts.removeKeys([...keys,draftPrefix(user?.id,'__resume')])
 }
 function endSession(){
  if(pending)throw Error('pending-booking')
  discardBookingSession(user?.id)
  clear()
  navigate('/',{replace:true})
 }
 return <TripCartContext.Provider value={{items,add,selectedTours,itineraryTours,setItineraryTours,updateTours,pending,setPending,editing,startEdit:setEditing,remove,clear,completeCheckout,discard:endSession,endSession}}>{children}</TripCartContext.Provider>
}
