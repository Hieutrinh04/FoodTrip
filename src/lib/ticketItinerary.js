export function ticketItineraryRows(ticket,lang='vi'){
 const date=value=>value?new Date(value).toLocaleString(lang==='vi'?'vi-VN':'en-GB',{timeZone:'Asia/Ho_Chi_Minh'}):''
 if(ticket.legs)return ticket.legs.map((leg,index)=>({title:(index===0?(lang==='vi'?'Chuyến bay lượt đi':'Outbound flight'):(lang==='vi'?'Chuyến bay lượt về':'Return flight'))+' · '+(leg.number??'FoodTrip Air'),summary:[leg.origin+' → '+leg.destination,date(leg.departs_at)+' → '+date(leg.arrives_at),(ticket.passengers??[]).map((name,i)=>name+' · '+(leg.seats?.[i]??'')).join('\n')].filter(Boolean).join('\n'),total:leg.price!=null?Number(leg.price)*(ticket.passengers?.length??1):undefined}))
 if(ticket.tickets)return ticket.tickets.flatMap(row=>ticketItineraryRows(row,lang))
 const trip=ticket.trip
 return [{title:trip?.operator?.name??ticket.hotel_name??ticket.tour_title??(lang==='vi'?'Dịch vụ đã chọn':'Selected service'),summary:trip?[trip.route?.from_name+' → '+trip.route?.to_name,date(trip.departs_at)+' → '+date(trip.arrives_at),(ticket.seats??[]).join(', ')].join('\n'):[ticket.room_name,ticket.check_in,ticket.check_out,ticket.starts_at&&date(ticket.starts_at)].filter(Boolean).join(' · '),total:ticket.total_price}]
}
