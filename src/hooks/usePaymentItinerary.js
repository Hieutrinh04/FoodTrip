import { hotelIdOf } from '../lib/tripCart.js'
import { useSyncExternalStore } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { draftPrefix, sessionDrafts } from '../lib/sessionDrafts.js'
import { getCity, registerCustomPlaces } from '../data/destinations.js'

export function usePaymentItinerary() {
  const {user}=useAuth()
  useSyncExternalStore(sessionDrafts.subscribe,sessionDrafts.revision,()=>0)

    const read=name=>sessionDrafts.read(draftPrefix(user?.id,'planner:'+name))
    const days=read('days'),active=Number(read('step'))>0
    if(read('step')!==5||!Array.isArray(days)||!days.length)return {active,plan:null}
    const city=read('destMode')==='custom'?read('customCity'):getCity(read('cityId'))
    if(!city?.name)return {active,plan:null}
    registerCustomPlaces([...(read('confirmedCustomPlaces')??[]),...days.flat().map(stop=>stop.placeSnapshot).filter(Boolean)])
    const items = sessionDrafts.read(draftPrefix(user?.id, 'trip-cart:items')) ?? []
    const selectedHotelId = hotelIdOf(items.find(item => item.kind === 'hotel'))
    return {active,plan:{
      city,days,hotels:read('hotels')??[],selectedHotelId,tours:read('itineraryTours')??[],
      startDate:read('startDate'),people:read('people')??1,budget:read('budget')??0,
      transport:read('transport')??'walk',originId:read('originId'),prefs:read('prefs')??[],
      savedTripId:read('saveTripStatus')==='saved'?read('savedTripId'):null,
    }}

}
