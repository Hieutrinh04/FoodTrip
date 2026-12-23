import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTestDatabase} from '../scripts/lib/pglite-supabase.mjs'

test('combined trip order: inventory, permissions, bank allocation and refunds',async(t)=>{
 const db=await createTestDatabase(),rows=async(sql,args=[])=>(await db.query(sql,args)).rows
 const user='88000000-0000-4000-8000-000000000001',owner='88000000-0000-4000-8000-000000000002',other='88000000-0000-4000-8000-000000000003'
 const as=async(id)=>{await db.exec('reset role');await rows("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);if(id)await db.exec('set role authenticated')}
 try{
  for(const id of [user,owner,other])await rows('insert into auth.users(id,email) values($1,$2)',[id,id+'@example.test'])
  await rows('insert into public.admin_users(user_id) values($1)',[owner])
  await db.exec("update private.settings set value='true' where key='trip_orders_enabled';update private.settings set value='1000' where key='demo_hotel_transfer_divisor';update private.settings set value='true' where key='demo_flight_bank'")
  const prop=(await rows("insert into public.properties(hotel_place_id,name,active,inventory_enabled) values('trip-stay','Trip partner',true,true) returning id"))[0].id
  await rows("insert into public.property_managers(property_id,user_id,role) values($1,$2,'owner')",[prop,owner])
  const room=(await rows("insert into public.room_inventory(property_id,name,capacity,quantity,nightly_price) values($1,'Room',3,20,1000000) returning id",[prop]))[0].id
  const op=(await rows("insert into public.tour_operators(applicant_id,name,contact,status,pay_online,terms_version) values($1,'Tour partner','0900000000','approved',true,3) returning id",[owner]))[0].id
  await rows("insert into public.tour_members(operator_id,user_id,role) values($1,$2,'owner')",[op,owner])
  await rows("insert into public.tour_operator_payouts(operator_id,bank_name,account_number,account_holder) values($1,'BIDV','123456789','TOUR PARTNER')",[op])
  const tour=(await rows("insert into public.tours(operator_id,title,destination,description,meeting_point,published) values($1,'Trip tour','Hà Nội','Sample guided tour programme','Meeting point',true) returning id",[op]))[0].id
  const dep=(await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()+interval '100 days',now()+interval '100 days 4 hours',20,200000) returning id",[tour]))[0].id
  const busop=(await rows("insert into public.bus_operators(applicant_id,name,phone,address,status) values($1,'Bus partner','0900000000','Office','approved') returning id",[owner]))[0].id
  await rows("insert into public.bus_members(operator_id,user_id,role) values($1,$2,'owner')",[busop,owner])
  const layout={decks:1,rows:1,cols:3,seats:['A1','A2','A3'].map((code,i)=>({code,deck:0,row:0,col:i}))}
  const vehicle=(await rows("insert into public.bus_vehicles(operator_id,name,kind,layout,seat_count) values($1,'Coach','seat',$2,3) returning id",[busop,layout]))[0].id
  const route=(await rows("insert into public.bus_routes(operator_id,from_stop,to_stop,from_name,to_name,pickup,dropoff,duration_minutes,published) values($1,'hanoi','sapa','Hà Nội','Sa Pa','Pickup','Dropoff',120,true) returning id",[busop]))[0].id
  const bus=(await rows("insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count) values($1,$2,now()+interval '101 days',500000,$3,3) returning id",[route,vehicle,layout]))[0].id
  const day=(await rows("select (current_date+102)::text as d"))[0].d
  const flight=(await rows("select public.flight_demo_search('SGN','DAD',$1) as s",[day]))[0].s[0]
  const dates=(await rows("select (current_date+100)::text as a,(current_date+101)::text as b"))[0]
  const hotel={kind:'hotel',title:'Stay',args:{room,checkIn:dates.a,checkOut:dates.b,guests:1,total:1000000}}
  const tourItem={kind:'tour',title:'Tour',args:{departure:dep,adults:1,children:0,infants:0,lodging:null,singles:0,total:200000}}
  const busItem=seat=>({kind:'bus',title:'Bus',args:{trip:bus,seats:[seat],total:500000}})
  const flightItem=seat=>({kind:'flight',title:'Demo flight',args:{out:flight.id,back:null,names:['Trip traveller'],outSeats:[seat],backSeats:[],total:flight.price}})
  const contact={name:'Trip traveller',phone:'0900000000',email:'trip@example.test'}
  const checkout=async(items,key=crypto.randomUUID())=>(await rows('select public.trip_order_checkout($1,$2,$3) as o',[items,contact,key]))[0].o
  const get=async(id)=>(await rows('select public.trip_order_get($1) as o',[id]))[0].o
  const pay=async(id,code,amount,account='TRIP-VA')=>{await as(null);await db.exec('set role service_role');return(await rows("select public.apply_sepay_transfer($1,'TRIP-VA',false) as p",[{id,transferType:'in',transferAmount:amount,accountNumber:account,content:code}]))[0].p}
  let order
  await t.test('all four services wait for tour confirmation, then hold together and settle once',async()=>{
   const itinerary={city:{id:'hanoi',name:'Hà Nội'},days:[[{placeId:'trip-stop',time:'09:00'}]],startDate:dates.a,people:1}
   await as(user);const key=crypto.randomUUID(),items=[{...tourItem,itinerary},hotel,busItem('A1'),flightItem(1)]
   order=await checkout(items,key)
   assert.deepEqual(order.source[0].itinerary,itinerary)
   assert.equal(order.state,'awaiting_confirmation');assert.equal(order.items.filter(i=>i.ref_id).length,1)
   assert.equal((await checkout(items,key)).id,order.id)
   await as(owner);await rows("select public.tour_set_reservation($1,'confirmed','')",[order.items[0].ref_id])
   await as(user);order=(await rows('select public.trip_order_prepare($1) as o',[order.id]))[0].o
   assert.deepEqual(order.source[0].itinerary,itinerary)
   assert.equal(order.state,'pending');assert.equal(order.items.length,4);assert.ok(order.items.every(i=>i.ref_id))
   assert.equal(order.transfer_total,200000+1000+500000+Math.ceil(flight.price/1000))
   assert.equal((await pay(998001,order.payment_code,20,'WRONG')).outcome,'wrong-account')
   assert.equal((await pay(998002,order.payment_code,1000)).outcome,'underpaid')
   await as(user);assert.equal((await get(order.id)).state,'pending')
   assert.equal((await pay(998003,order.payment_code,order.transfer_total-1000)).outcome,'paid')
   assert.equal((await pay(998003,order.payment_code,order.transfer_total-1000)).duplicate,true)
   await as(user);const paid=await get(order.id);assert.equal(paid.state,'paid');assert.ok(paid.items.every(i=>i.service.payment_status==='paid'))
   assert.equal(paid.items.find(i=>i.kind==='hotel').service.status,'awaiting')
   assert.deepEqual(paid.source[0].itinerary,itinerary)
   assert.ok(paid.saved_itinerary_id)
   await as(null)
   const saved=await rows('select id,city_id,is_public,days from public.itineraries where user_id=$1',[user])
   assert.equal(saved.length,1)
   assert.equal(saved[0].id,paid.saved_itinerary_id)
   assert.equal(saved[0].city_id,'hanoi')
   assert.equal(saved[0].is_public,false)
   assert.equal(saved[0].days[0][0].placeId,'trip-stop')
   assert.equal(saved[0].days[0][0]._tripServices.length,3)
   await as(user)
   assert.equal(paid.receipt_email_status,'pending')
   await assert.rejects(rows('select public.notification_email_trip_receipt($1,$2)',[order.id,order.id]),/permission denied/)
   await as(null)
   const notices=await rows("update public.notifications set email_claim_token=gen_random_uuid() where kind='trip.paid' and ref=$1 returning id,email_claim_token",[order.id])
   assert.equal(notices.length,1)
   const [notice]=notices
   const receiptSql='select public.notification_email_trip_receipt($1,$2) as receipt'
   await assert.rejects(rows(receiptSql,[notice.id,crypto.randomUUID()]),/receipt-unavailable/)
   const [{receipt}]=await rows(receiptSql,[notice.id,notice.email_claim_token])
   assert.equal(receipt.amount,order.transfer_total)
   assert.equal(receipt.items.length,4)
   assert.equal(receipt.items.reduce((sum,item)=>sum+item.amount,0),receipt.amount)
   await as(null);const ledger=(await rows('select count(*)::int as n,sum(amount)::bigint as total from public.payment_transactions where trip_order_item_id=any($1::uuid[])',[paid.items.map(i=>i.id)]))[0]
   assert.equal(ledger.n,4);assert.equal(ledger.total,order.transfer_total)
   const busRef=paid.items.find(i=>i.kind==='bus').ref_id
   assert.equal((await rows("select count(*)::int as n from public.notifications where user_id=$1 and kind='bus.confirmed' and ref=$2",[user,busRef]))[0].n,1)
   assert.equal((await rows("select count(*)::int as n from public.notifications where user_id=$1 and kind='bus.ticket' and ref=$2",[owner,busRef]))[0].n,1)
  })
  await t.test('ownership, RLS and webhook privileges cannot be bypassed',async()=>{
   await as(other);await assert.rejects(get(order.id),/not-your-order/)
   await assert.rejects(rows('select public.trip_order_prepare($1)',[order.id]),/not-your-order/)
   await assert.rejects(rows('select * from public.trip_orders'),/permission denied/)
   await assert.rejects(rows("select public.apply_sepay_transfer('{}','X',false)"),/permission denied/)
   await assert.rejects(rows('select public.trip_order_payment_snapshot($1)',[order.id]),/permission denied/)
  })
  await t.test('a stale seat rolls back every new reservation and order',async()=>{
   await as(null);const before=(await rows('select count(*)::int as n from public.bookings'))[0].n
   await as(user);await assert.rejects(checkout([hotel,busItem('A1')]),/seat-taken/)
   await as(null);assert.equal((await rows('select count(*)::int as n from public.bookings'))[0].n,before)
   const heldSeats=(await rows('select count(*)::int as n from public.bus_ticket_seats'))[0].n
   await as(user);await assert.rejects(checkout([busItem('A3'),{...hotel,args:{...hotel.args,total:1000001}}]),/price-changed/)
   await as(null);assert.equal((await rows('select count(*)::int as n from public.bus_ticket_seats'))[0].n,heldSeats)
  })
  await t.test('cancelled or late incoming transfers create an unallocated refund, never partial confirmations',async()=>{
   await as(user);const held=await checkout([hotel,busItem('A2'),flightItem(2)])
   assert.equal(held.state,'pending')
   await rows('select public.trip_order_cancel($1)',[held.id])
   assert.equal((await pay(998004,held.payment_code,1000)).outcome,'refund-review')
   await as(user);const state=await get(held.id);assert.equal(state.state,'cancelled');assert.equal(state.refund_due,1000)
   assert.ok(state.items.every(i=>i.service.payment_status!=='paid'))
   assert.equal(state.summary.cancelled_services,3)
   assert.equal(state.items[0].service.status,'cancelled')
   await rows("select public.trip_order_refund_account($1,'BIDV','123456789','TRIP TRAVELLER')",[held.id])
   await as(owner);const pending=(await rows('select public.admin_trip_orders() as p'))[0].p.find(o=>o.id===held.id)
   await rows("select public.admin_trip_order_refund($1,1000,$2,'BANK-REFUND-001')",[held.id,pending.refund_token])
   await rows("select public.admin_trip_order_refund($1,1000,$2,'BANK-REFUND-001')",[held.id,pending.refund_token])
   await as(null);assert.equal((await rows('select jsonb_array_length(refund_log) as n from public.trip_orders where id=$1',[held.id]))[0].n,1)
   assert.deepEqual((await rows("select kind from public.notifications where user_id=$1 and ref=$2 and kind like 'trip.refund%' order by kind",[user,held.id])).map(n=>n.kind),['trip.refund_pending','trip.refunded'])
   assert.equal((await rows("select private.notification_email_skip_reason(n) as reason from public.notifications n where n.ref=$1 and n.kind='trip.refund_pending'",[held.id]))[0].reason,'trip-state-superseded')
   await as(user);assert.equal((await get(held.id)).refund_due,0)
   await assert.rejects(rows("select public.trip_order_refund_account($1,'BIDV','123456789','TRIP TRAVELLER')",[held.id]),/no-pending-refund/)
  })
  await t.test('a later failure rolls back earlier seat holds too',async()=>{
   await as(null);const before=(await rows('select count(*)::int as n from public.bus_ticket_seats'))[0].n
   await as(user);await assert.rejects(checkout([busItem('A3'),flightItem(1)]),/seat-taken/)
   await as(null);assert.equal((await rows('select count(*)::int as n from public.bus_ticket_seats'))[0].n,before)
  })
  await t.test('a failure during settlement retains the receipt and rolls back every child payment',async()=>{
   await as(user);const held=await checkout([hotel,busItem('A3'),flightItem(3)])
   const flightRef=held.items.find(i=>i.kind==='flight').ref_id
   await as(null)
   await db.exec(`create function private.trip_test_fail_paid() returns trigger language plpgsql as $test$ begin raise exception 'test-settlement-conflict'; end $test$; create trigger trip_test_fail_paid before update on public.flight_demo_bookings for each row when(new.id='${flightRef}'::uuid and new.payment_status='paid') execute function private.trip_test_fail_paid();`)
   assert.equal((await pay(998006,held.payment_code,held.transfer_total)).outcome,'refund-review')
   await as(null);await db.exec('drop trigger trip_test_fail_paid on public.flight_demo_bookings;drop function private.trip_test_fail_paid()')
   await as(user);const failed=await get(held.id)
   assert.equal(failed.state,'expired');assert.equal(failed.refund_due,held.transfer_total)
   assert.ok(failed.items.every(i=>i.service.payment_status!=='paid'))
   await as(null);assert.equal((await rows('select count(*)::int as n from public.payment_transactions where trip_order_item_id=any($1::uuid[])',[failed.items.map(i=>i.id)]))[0].n,0)
   await as(user);await rows('select public.trip_order_cancel($1)',[held.id])
  })
  await t.test('partial funds expire into a visible refund and operations totals do not count allocations twice',async()=>{
   await as(user);const held=await checkout([hotel])
   assert.equal((await pay(998007,held.payment_code,500)).outcome,'underpaid')
   await as(null);await rows("update public.bookings set created_at=clock_timestamp()-interval '31 minutes' where id=$1",[held.items[0].ref_id])
   await rows('select public.refresh_trip_orders()')
   await as(user);const expired=await get(held.id);assert.equal(expired.state,'expired');assert.equal(expired.refund_due,500)
   await as(owner);const finance=(await rows('select public.admin_ecosystem_operations() as j'))[0].j.finance
   await as(null);const expected=(await rows('select sum(received_amount)::bigint as total from public.trip_orders'))[0].total
   assert.equal(Number(finance.received),expected);assert.equal(Number(finance.refunded),1000)
  })
  await t.test('extra incoming money after payment is refundable without paying children twice',async()=>{
   assert.equal((await pay(998005,order.payment_code,700)).outcome,'refund-review')
   await as(user);const state=await get(order.id);assert.equal(state.state,'paid');assert.equal(state.refund_due,700)
   assert.equal((await rows('select public.trip_order_list() as s'))[0].s.filter(o=>o.id===order.id).length,1)
  })
  await t.test('tour rejection releases the other confirmed tours in the same unpaid order',async()=>{
   await as(null)
   const departures=await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()+interval '105 days',now()+interval '105 days 4 hours',20,200000),($1,now()+interval '106 days',now()+interval '106 days 4 hours',20,200000) returning id",[tour])
   await as(user);const held=await checkout(departures.map(d=>({...tourItem,args:{...tourItem.args,departure:d.id}})).concat(hotel))
   await as(owner);await rows("select public.tour_set_reservation($1,'confirmed','')",[held.items[0].ref_id])
   await rows("select public.tour_set_reservation($1,'cancelled','Partner unavailable')",[held.items[1].ref_id])
   await as(user);const failed=await get(held.id)
   assert.equal(failed.state,'needs_changes')
   assert.ok(failed.items.filter(i=>i.kind==='tour').every(i=>i.service.status==='cancelled'))
   assert.equal(failed.items.find(i=>i.kind==='hotel').ref_id,null)
   await as(null)
   const legacyDep=(await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()+interval '110 days',now()+interval '110 days 4 hours',20,200000) returning id",[tour]))[0].id
   await as(user);const legacy=await checkout([{...tourItem,args:{...tourItem.args,departure:legacyDep}}])
   await as(owner);await rows("select public.tour_set_reservation($1,'confirmed','')",[legacy.items[0].ref_id])
   await as(null);await rows("update public.trip_orders set state='needs_changes' where id=$1",[legacy.id])
   await rows('select public.refresh_trip_orders()')
   assert.equal((await rows('select status from public.tour_reservations where id=$1',[legacy.items[0].ref_id]))[0].status,'cancelled')
  })
  await t.test('cancellation compares the current balance and remains idempotent after cancellation',async()=>{
   await as(user);const held=await checkout([hotel])
   assert.equal((await pay(998008,held.payment_code,500)).outcome,'underpaid')
   await as(user);await assert.rejects(rows('select public.trip_order_cancel_checked($1,$2)',[held.id,held.state_token]),/trip-order-changed/)
   const current=await get(held.id);assert.equal(current.state,'pending')
   const cancelled=(await rows('select public.trip_order_cancel_checked($1,$2) as o',[held.id,current.state_token]))[0].o
   assert.equal(cancelled.state,'cancelled');assert.equal(cancelled.refund_due,500)
   assert.equal((await rows('select public.trip_order_cancel_checked($1,$2) as o',[held.id,current.state_token]))[0].o.state,'cancelled')
  })
  await t.test('paid hotel, tour, bus and flight cancellations and completed refunds appear together without double-counting',async()=>{
   await as(user);const paid=await get(order.id)
   const refs=Object.fromEntries(paid.items.map(i=>[i.kind,i.ref_id]))
   const hotelQuote=(await rows('select public.booking_refund_quote($1) as q',[refs.hotel]))[0].q
   assert.equal(hotelQuote.refund_amount,1000)
   await rows("select public.guest_cancel_booking($1,'Trip change','BIDV','123456789','TRIP TRAVELLER')",[refs.hotel])
   await rows("select public.tour_set_reservation($1,'cancelled','Trip change','BIDV','123456789','TRIP TRAVELLER')",[refs.tour])
   const busQuote=(await rows('select public.bus_refund_quote($1) as q',[refs.bus]))[0].q
   await rows("select public.bus_cancel_ticket_checked($1,'Trip change','BIDV','123456789','TRIP TRAVELLER',$2)",[refs.bus,busQuote.quote_token])
   const flightState=(await rows('select public.flight_demo_ticket($1) as k',[refs.flight]))[0].k
   await rows("select public.flight_demo_cancel_bank($1,$2,'BIDV','123456789','TRIP TRAVELLER')",[refs.flight,flightState.state_token])
   const cancelled=await get(order.id)
   assert.equal(cancelled.summary.cancelled_services,4)
   assert.equal(cancelled.summary.refund_pending,order.transfer_total+700)
   assert.ok(cancelled.items.every(i=>i.service.refund_status==='pending'))
   await as(null)
   assert.equal((await rows('select count(*)::int as n from public.bus_ticket_seats where ticket_id=$1',[refs.bus]))[0].n,0)
   assert.equal((await rows('select count(*)::int as n from public.flight_demo_seats where booking_id=$1',[refs.flight]))[0].n,0)
   await as(owner)
   await rows("select public.admin_complete_refund($1,'QA-STAY-REFUND')",[refs.hotel])
   await rows("select public.admin_complete_tour_refund_checked($1,'QA-TOUR-REFUND',(select x->>'refund_token' from jsonb_array_elements(public.admin_tour_refunds()) x where x->>'id'=($1::uuid)::text))",[refs.tour])
   await rows("select public.admin_complete_bus_refund_checked($1,'QA-BUS-REFUND',(select x->>'refund_token' from jsonb_array_elements(public.admin_bus_refunds()) x where x->>'id'=($1::uuid)::text))",[refs.bus])
   await rows("select public.admin_complete_flight_demo_refund($1,'QA-FLIGHT-REFUND',(select x->>'refund_token' from jsonb_array_elements(public.admin_flight_demo_refunds()) x where x->>'id'=($1::uuid)::text))",[refs.flight])
   await as(user);const refunded=await get(order.id)
   assert.equal(refunded.summary.refund_pending,700)
   assert.equal(refunded.summary.refunded,order.transfer_total)
   assert.equal(refunded.refund_due,700)
  })
  await t.test('simulated tours confirm within capacity and settle and refund the scaled amount',async()=>{
   await as(null)
   await rows('insert into private.simulated_tour_operators(operator_id,applicant_id) values($1,$2)',[op,owner])
   const d=(await rows("insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price) values($1,now()+interval '115 days',now()+interval '115 days 4 hours',2,760000) returning id",[tour]))[0].id
   const items=[{...tourItem,args:{...tourItem.args,departure:d,adults:2,total:1520000}},hotel]
   await as(user)
   const key=crypto.randomUUID(),sim=await checkout(items,key)
   assert.equal(sim.state,'pending')
   assert.equal(sim.items[0].service.status,'confirmed')
   assert.equal(sim.items[0].total_price,1520000)
   assert.equal(sim.items[0].transfer_total,1520)
   assert.equal(sim.transfer_total,2520)
   assert.equal((await checkout(items,key)).id,sim.id)
   const ref=sim.items[0].ref_id
   await as(null)
   assert.deepEqual(await rows("select kind from public.notifications where user_id=$1 and ref=$2 and kind in ('tour.confirmed','tour.requested')",[user,ref]),[{kind:'tour.confirmed'}])
   await as(other)
   await assert.rejects(checkout(items),/tour-sold-out/)
   assert.equal((await pay(999998,sim.payment_code,2519)).outcome,'underpaid')
   assert.equal((await pay(999999,sim.payment_code,1)).outcome,'paid')
   await as(user)
   await rows("select public.tour_set_reservation($1,'cancelled','Trip change','BIDV','123456789','TRIP TRAVELLER')",[ref])
   assert.equal((await get(sim.id)).items[0].service.refund_amount,1520)
  })
  await t.test('simulated hotels verify each night and confirm only after sufficient payment or pay-on-arrival',async()=>{
   await as(null)
   await rows("insert into private.simulated_hotels values('trip-stay',$1)",[owner])
   await rows("update public.properties set pay_at_property=true where id=$1",[prop])
   const single=(await rows("insert into public.room_inventory(property_id,name,capacity,quantity,nightly_price) values($1,'Single',2,1,380000) returning id",[prop]))[0].id
   const stay={...hotel,args:{...hotel.args,room:single,total:380000}}
   await as(user)
   const sim=await checkout([stay]),ref=sim.items[0].ref_id
   assert.equal(sim.items[0].service.status,'awaiting')
   assert.equal(sim.transfer_total,380)
   assert.equal((await pay(999951,sim.payment_code,379)).outcome,'underpaid')
   await as(user)
   assert.equal((await get(sim.id)).items[0].service.status,'awaiting')
   assert.equal((await pay(999952,sim.payment_code,1)).outcome,'paid')
   await as(user)
   assert.equal((await get(sim.id)).items[0].service.status,'confirmed')
   await as(null)
   const notices=await rows("select kind,title from public.notifications where user_id=$1 and ref=$2 and kind in ('booking.paid','booking.confirmed') order by kind",[user,ref])
   assert.deepEqual(notices.map(n=>n.kind),['booking.confirmed','booking.paid'])
   assert.ok(notices.every(n=>!n.title.includes('chờ')))
   await as(other)
   const arrival=day=>rows("select fulfillment_status,payment_status from public.reserve_partner_room($1,current_date+$2::int,current_date+$2::int+2,1,'Trip traveller','0900000000',null,760000,gen_random_uuid(),'at_property')",[single,day])
   await assert.rejects(arrival(99),/room-sold-out/)
   assert.deepEqual(await arrival(101),[{fulfillment_status:'confirmed',payment_status:'pending'}])
   await as(user)
   await rows("select public.guest_cancel_booking($1,'Trip change','BIDV','123456789','TRIP TRAVELLER')",[ref])
   assert.equal((await get(sim.id)).items[0].service.refund_amount,380)
  })
  await t.test('one simulated itinerary settles all four scaled services and keeps other tickets valid after a partial refund',async()=>{
   await as(null)
   await rows("update auth.users set email='bus-demo-01@foodtrip.example.test',raw_user_meta_data=jsonb_build_object('foodtrip_bus_demo',true) where id=$1",[owner])
   await as(user)
   const itinerary={city:{id:'hanoi'},days:[[{placeId:'first-stop'}]],startDate:dates.a,people:1,tours:[{id:tour}]}
   const items=[{...tourItem,itinerary},hotel,busItem('A1'),flightItem(52)]
   const key=crypto.randomUUID(),held=await checkout(items,key)
   assert.equal(held.state,'pending')
   assert.deepEqual(held.items.map(i=>i.transfer_total),[200,1000,500,Math.ceil(flight.price/1000)])
   assert.equal(held.transfer_total,1700+Math.ceil(flight.price/1000))
   assert.equal((await pay(999961,held.payment_code,held.transfer_total)).outcome,'paid')
   await as(user)
   const paid=await get(held.id)
   assert.ok(paid.saved_itinerary_id)
   assert.ok(paid.items.every(i=>i.service.status==='confirmed'&&i.service.payment_status==='paid'))
   assert.equal((await checkout(items,key)).id,paid.id)
   const ref=paid.items[2].ref_id
   const quote=(await rows('select public.bus_refund_quote($1) as q',[ref]))[0].q
   assert.equal(quote.refund,500)
   await rows("select public.bus_cancel_ticket_checked($1,'Trip change','BIDV','123456789','TRIP TRAVELLER',$2)",[ref,quote.quote_token])
   const partial=await get(paid.id)
   assert.equal(partial.summary.refund_pending,500)
   assert.equal(partial.summary.cancelled_services,1)
   assert.ok(partial.items.filter(i=>i.kind!=='bus').every(i=>i.service.status==='confirmed'))
   await as(owner)
   await rows("select public.admin_complete_bus_refund_checked($1,'QA-BUS-PARTIAL',(select x->>'refund_token' from jsonb_array_elements(public.admin_bus_refunds()) x where x->>'id'=($1::uuid)::text))",[ref])
   await as(user)
   const final=await get(paid.id)
   assert.equal(final.summary.refund_pending,0)
   assert.equal(final.summary.refunded,500)
   assert.equal(final.saved_itinerary_id,paid.saved_itinerary_id)
   const links=async()=> (await rows('select public.my_trip_links($1,null) as data',[final.saved_itinerary_id]))[0].data
   const [linked]=await links()
   assert.equal(linked.id,paid.id)
   assert.equal(linked.items[2].status,'cancelled')
   assert.equal(linked.summary.refunded,500)
   assert.equal(linked.items.length,4)
   assert.ok(!JSON.stringify(linked).includes(contact.phone))
   const ticketLink='select public.my_trip_links(null,$1) as data'
   assert.equal((await rows(ticketLink,[ref]))[0].data[0].order_id,paid.id)
   await as(other)
   assert.deepEqual(await links(),[])
   assert.deepEqual((await rows(ticketLink,[ref]))[0].data,[])
  })
  await t.test('virtual seats confirm together without a bank transaction, mixed orders wait for full payment',async()=>{
   await as(null)
   await rows("update public.bus_operators set is_simulated=true,simulation_key='test-virtual' where id=$1",[busop])
   const back=(await rows("insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count) values($1,$2,now()+interval '105 days',500000,$3,3) returning id",[route,vehicle,layout]))[0].id
   const first=busItem('A1'),second={...busItem('A2'),args:{...busItem('A2').args,trip:back}}
   await as(user)
   const key=crypto.randomUUID(),free=await checkout([first,second],key)
   assert.equal(free.state,'paid')
   assert.equal(free.transfer_total,0)
   assert.ok(free.items.every(i=>i.service.status==='confirmed'))
   assert.equal((await checkout([first,second],key)).id,free.id)
   await as(other)
   await assert.rejects(checkout([busItem('A2'),second]),/seat-taken/)
   const mixed=await checkout([busItem('A2'),flightItem(53)])
   const due=Math.ceil(flight.price/1000)
   assert.equal(mixed.transfer_total,due)
   assert.ok(mixed.items.every(i=>i.service.status==='held'))
   await assert.rejects(rows('select public.bus_confirm_simulated_payment($1)',[mixed.items[0].ref_id]),/trip-order-pending/)
   assert.equal((await pay(999954,mixed.payment_code,due-1)).outcome,'underpaid')
   await as(other)
   assert.ok((await get(mixed.id)).items.every(i=>i.service.status==='held'))
   assert.equal((await pay(999955,mixed.payment_code,1)).outcome,'paid')
   await as(other)
   assert.ok((await get(mixed.id)).items.every(i=>i.service.status==='confirmed'))
   await as(null)
   assert.equal((await rows("select count(*)::int as n from public.payment_transactions where bus_ticket_id=any($1::uuid[])",[[...free.items.map(i=>i.ref_id),mixed.items[0].ref_id]]))[0].n,0)
   await db.exec("update private.settings set value='false' where key='demo_flight_bank'")
   const reverse=(await rows("select public.flight_demo_search('DAD','SGN',current_date+106) as s"))[0].s[0]
   await as(user)
   const virtual=await checkout([{...flightItem(54),args:{...flightItem(54).args,back:reverse.id,backSeats:[55],total:flight.price+reverse.price}}])
   assert.equal(virtual.state,'paid')
   assert.equal(virtual.transfer_total,0)
   assert.equal(virtual.items[0].service.status,'confirmed')
  })
 }finally{await db.close()}
})
