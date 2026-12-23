export function focusBookingStep(id){
 const element=document.getElementById(id)
 if(!element)return
 element.focus({preventScroll:true})
 element.scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
}
