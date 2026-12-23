import {useEffect,useState} from 'react'
import {useLanguage} from '../../i18n/LanguageContext.jsx'
import {usePaymentItinerary} from '../../hooks/usePaymentItinerary.js'
import ItineraryPaymentReview from './ItineraryPaymentReview.jsx'
import {serviceDisplayName} from '../../lib/serviceDisplayName.js'
import {registerCustomPlaces} from '../../data/destinations.js'

export default function PaymentItineraryGate({children,servicesShown=false,rows=[],signature='',plan:storedPlan,onReady}){
 const {lang}=useLanguage(),live=usePaymentItinerary()
 const plan=storedPlan??live.plan
 if(plan)registerCustomPlaces(plan.days.flat().map(stop=>stop.placeSnapshot).filter(Boolean))
 const key=JSON.stringify([plan,rows,signature])
 const [accepted,setAccepted]=useState(null)
 const confirmed=accepted===key
 useEffect(()=>{onReady?.(confirmed)},[confirmed,onReady])
 return <>
  <ItineraryPaymentReview plan={plan} required lang={lang} confirmed={confirmed} canEdit={!storedPlan}
   onConfirm={()=>setAccepted(key)} onRevoke={()=>setAccepted(null)} rows={rows}>
   <ol className={servicesShown ? "hidden print:block" : "space-y-3"}>{rows.map((row,index)=><li key={index} className="rounded-xl border border-line p-3 text-sm"><p className="font-semibold">{serviceDisplayName(row.title,lang)}</p><p className="mt-1 whitespace-pre-line text-ink-muted">{row.summary}</p>{row.total!=null&&<p className="mt-1">{Number(row.total).toLocaleString(lang==='vi'?'vi-VN':'en-US')}đ</p>}</li>)}</ol>
  </ItineraryPaymentReview>
  {confirmed&&<div className="no-print">{children}</div>}
 </>
}
