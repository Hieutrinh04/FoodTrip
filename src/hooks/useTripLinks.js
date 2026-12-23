import {useCallback} from 'react'
import {useBusResource} from './useBusResource.js'
import {tripOrderRpc} from '../lib/tripOrders.js'

// Components that read these links are keyed by the current account.
// Keep the request scope with its result so switching plans cannot flash old data.
export function useTripLinks({plan=null,ref=null,enabled=true}={}){
 const load=useCallback(async()=>({
  plan,ref,links:enabled?await tripOrderRpc('my_trip_links',{p_plan:plan,p_ref:ref}):[],
 }),[plan,ref,enabled])
 const {data,error,refresh}=useBusResource(load,enabled?15000:0)
 const links=enabled&&data?.plan===plan&&data.ref===ref?data.links:null
 return {links,error,refresh}
}
