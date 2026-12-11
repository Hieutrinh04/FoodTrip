// Signals contain no booking IDs, passenger details or payment information.
const eventName='foodtrip-bookings-changed'
const channelName='foodtrip-booking-updates'
export function announceBookingChange(){
  if(typeof window==='undefined')return
  window.dispatchEvent(new Event(eventName))
  window.dispatchEvent(new Event('foodtrip-notifications-changed'))
  try{
    const channel=new BroadcastChannel(channelName)
    channel.postMessage('changed');channel.close()
  }catch{/* Focus and polling still refresh when messaging is unavailable. */}
}
export function subscribeBookingChanges(callback){
  if(typeof window==='undefined')return ()=>{}
  let timer,channel
  const schedule=()=>{
    clearTimeout(timer)
    timer=setTimeout(()=>{if(document.visibilityState!=='hidden')callback()},100)
  }
  window.addEventListener(eventName,schedule)
  try{channel=new BroadcastChannel(channelName);channel.onmessage=e=>{if(e.data==='changed')schedule()}}catch{/* Optional browser capability. */}
  return ()=>{clearTimeout(timer);window.removeEventListener(eventName,schedule);channel?.close()}
}
