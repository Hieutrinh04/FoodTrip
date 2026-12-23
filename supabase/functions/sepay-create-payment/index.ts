import { createClient } from 'npm:@supabase/supabase-js@2'
import { jsonResponse, handleOptions } from '../_shared/cors.ts'
import { sepayConfig, sepayQrUrl } from '../_shared/sepay.ts'
import { busTransferBalance } from '../_shared/busTransfer.ts'

/**
 * Transfer details for paying a booking through SePay.
 *
 *   { check: true }  → { status: 'ready' | 'no-key' }
 *   { bookingId }    → { status: 'ok', amount, content, bank, accountNumber,
 *                        accountName, qrUrl, booking } for the caller's own
 *                        pending booking; { status: 'paid' | 'cancelled' | … }
 *                        once it is no longer pending.
 *   { reservationId }    → the same for a confirmed, unpaid tour reservation,
 *                        with `tour` in place of `booking`.
 *
 * The amount and the transfer note come from the booking row, so what the QR
 * asks for is exactly what the webhook will check the transfer against.
 *
 * Deployed with --no-verify-jwt so the CORS preflight is answered; the
 * caller's identity is checked below.
 */
Deno.serve(async (req) => {
  const preflight = handleOptions(req)
  if (preflight) return preflight

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'invalid-body' }, { status: 400 })
  }

  const config = sepayConfig(Deno.env)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) return jsonResponse({ error: 'server-misconfigured' }, { status: 500 })
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  const {data:mock,error:modeError} = await admin.rpc('sepay_mock_enabled')
  if (modeError) return jsonResponse({error:'payment-mode-unavailable'},{status:503})
  if (body.check) return jsonResponse({ status: mock ? 'mock' : config ? 'ready' : 'no-key' })
  if (!mock && !config) return jsonResponse({ status: 'no-key' })

  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const { data: userData } = await admin.auth.getUser(token)
  const user = userData?.user
  if (!user) return jsonResponse({ error: 'auth-required' }, { status: 401 })

  // A combined order uses one balance and one bank reference for every service.
  if(body.tripOrderId){
    const id=String(body.tripOrderId)
    const {data:owner,error:ownerError}=await admin.from('trip_orders').select('user_id').eq('id',id).maybeSingle()
    if(ownerError||!owner)return jsonResponse({error:'order-not-found'},{status:404})
    if(owner.user_id!==user.id)return jsonResponse({error:'not-your-order'},{status:403})
    const {data:order,error}=await admin.rpc('trip_order_payment_snapshot',{p_order:id})
    if(error)return jsonResponse({error:'order-unavailable'},{status:503})
    if(order.state!=='pending')return jsonResponse({status:order.state,order})
    if(mock)return jsonResponse({status:'mock-unsupported',order})
    const amount=Math.max(0,Number(order.transfer_total)-Number(order.received_amount))
    if(!amount)return jsonResponse({status:'payment-review',order})
    return jsonResponse({status:'ok',amount,totalAmount:Number(order.transfer_total),receivedAmount:Number(order.received_amount),content:order.payment_code,
      bank:config!.bank,accountNumber:config!.accountNumber,accountName:config!.accountName,holdUntil:order.hold_until,
      qrUrl:sepayQrUrl({bank:config!.bank,accountNumber:config!.accountNumber,amount,content:order.payment_code}),order})
  }
  const childKind=body.bookingId?'hotel':body.reservationId?'tour':body.busTicketId?'bus':body.flightDemoId?'flight':null
  const childId=body.bookingId??body.reservationId??body.busTicketId??body.flightDemoId
  if(childKind&&childId){
    const {data:tripOrderId,error}=await admin.rpc('trip_order_for_service',{p_kind:childKind,p_ref:String(childId)})
    if(error)return jsonResponse({error:'payment-group-unavailable'},{status:503})
    if(tripOrderId){
      const {data:owner}=await admin.from('trip_orders').select('user_id').eq('id',tripOrderId).maybeSingle()
      if(owner?.user_id!==user.id)return jsonResponse({error:'not-your-order'},{status:403})
      return jsonResponse({status:'trip-order-only',tripOrderId})
    }
  }

  // A tour reservation, payable once the operator has confirmed it
  // (supabase/migrations/20261119090000_tour_payments.sql).
  if (body.reservationId) {
    const { data: r, error: tourError } = await admin
      .from('tour_reservations')
      .select('id, user_id, status, seats, total_price, payment_status, payment_method, payment_code, paid_at, refund_status, tour_snapshot, departure_id, tour_departures(starts_at, tours(title, operator_id))')
      .eq('id', String(body.reservationId))
      .maybeSingle()
    if (tourError || !r) return jsonResponse({ error: 'reservation-not-found' }, { status: 404 })
    if (r.user_id !== user.id) return jsonResponse({ error: 'not-your-reservation' }, { status: 403 })
    const dep = (r as Record<string, any>).tour_departures
    const tour = {
      id: r.id,
      title: (r.tour_snapshot as Record<string, any> | null)?.title || dep?.tours?.title || '',
      startsAt: dep?.starts_at ?? null,
      seats: r.seats,
      paidAt: r.paid_at,
    }
    if(r.refund_status==='pending')return jsonResponse({status:'refund-pending',tour})
    if(r.status==='cancelled' && r.payment_status!=='refunded')return jsonResponse({status:'cancelled',tour})
    if (r.payment_status !== 'unpaid') return jsonResponse({ status: r.payment_status, tour })
    if (r.status !== 'confirmed') return jsonResponse({ status: 'not-confirmed', tour })
    if(!dep?.starts_at || Date.parse(dep.starts_at)<=Date.now())return jsonResponse({status:'departure-started',tour})
    // The traveller chose to pay the operator directly, or the operator does
    // not take payment through FoodTrip (20261207090000_pay_at_venue.sql).
    if (r.payment_method === 'direct') return jsonResponse({ status: 'operator-collects', tour })
    const operatorId = dep?.tours?.operator_id
    const { data: options } = await admin.rpc('tour_payment_options', { p_operator: operatorId })
    if (!options?.online) return jsonResponse({ status: 'operator-collects', tour })
    // The simulator only knows room bookings; a tour is never shown a fake QR.
    if (mock) return jsonResponse({ status: 'mock-unsupported', tour })
    const {data:receipts,error:receiptError}=await admin.from('payment_transactions').select('amount')
      .eq('reservation_id',r.id).eq('provider','sepay').eq('outcome','underpaid')
    if(receiptError)return jsonResponse({error:'payment-balance-unavailable'},{status:503})
    const receivedAmount=(receipts??[]).reduce((sum,receipt)=>sum+Number(receipt.amount),0)
    const amount = Math.max(0,Number(r.total_price)-receivedAmount)
    if(amount===0)return jsonResponse({status:'payment-review',tour})
    return jsonResponse({
      status: 'ok', receivedAmount, totalAmount:Number(r.total_price),
      amount,
      content: r.payment_code,
      bank: config!.bank,
      accountNumber: config!.accountNumber,
      accountName: config!.accountName,
      qrUrl: sepayQrUrl({ bank: config!.bank, accountNumber: config!.accountNumber, amount, content: r.payment_code }),
      tour,
    })
  }

  // A round-trip order is payable only as a whole, never by a child code.
  if (body.busRoundtripId) {
    const { data: order, error } = await admin.from('bus_roundtrip_orders')
      .select('id,user_id,out_ticket,back_ticket,total_price,transfer_total,payment_code,is_simulated').eq('id', String(body.busRoundtripId)).maybeSingle()
    if (error || !order) return jsonResponse({ error: 'order-not-found' }, { status: 404 })
    if (order.user_id !== user.id) return jsonResponse({ error: 'not-your-ticket' }, { status: 403 })
    if (order.is_simulated) return jsonResponse({ status: 'simulation-only' })
    const { data: legs, error: legsError } = await admin.from('bus_tickets')
      .select('id,status,payment_status,payment_method,hold_until,total_price,transfer_total').in('id', [order.out_ticket, order.back_ticket])
    if (legsError || legs?.length !== 2 || legs.reduce((sum, leg) => sum + Number(leg.total_price), 0) !== Number(order.total_price)) return jsonResponse({ error: 'order-unavailable' }, { status: 409 })
    if (legs.every(leg => leg.payment_status === 'paid')) return jsonResponse({ status: 'paid' })
    if (legs.some(leg => leg.status !== 'held' || leg.payment_status !== 'unpaid' || leg.payment_method !== 'online' || !leg.hold_until || Date.parse(leg.hold_until) <= Date.now())) return jsonResponse({ status: 'expired' })
    if (mock) return jsonResponse({ status: 'mock-unsupported' })
    if(legs.reduce((sum,l)=>sum+Number(l.transfer_total??l.total_price),0)!==Number(order.transfer_total??order.total_price))return jsonResponse({error:'order-unavailable'},{status:409})
    const {data:receipts,error:receiptError}=await admin.from('payment_transactions').select('amount').eq('bus_roundtrip_id',order.id).eq('provider','sepay').eq('outcome','underpaid')
    if(receiptError)return jsonResponse({error:'payment-balance-unavailable'},{status:503})
    const balance=busTransferBalance(Number(order.total_price),order.transfer_total,receipts??[]),{amount}=balance
    if(amount===0)return jsonResponse({status:'payment-review'})
    return jsonResponse({ status: 'ok', ...balance, content: order.payment_code, bank: config!.bank,
      accountNumber: config!.accountNumber, accountName: config!.accountName,
      qrUrl: sepayQrUrl({ bank: config!.bank, accountNumber: config!.accountNumber, amount, content: order.payment_code }),
      holdUntil: legs.map(leg => leg.hold_until).sort()[0] })
  }

  // A bus ticket held for its transfer (20261210090000_bus_tickets.sql).
  if (body.busTicketId) {
    const { data: k, error: busError } = await admin
      .from('bus_tickets')
      .select('id, user_id, status, payment_method, payment_status, payment_code, total_price, transfer_total, hold_until, seats, snapshot, is_simulated, roundtrip_id')
      .eq('id', String(body.busTicketId))
      .maybeSingle()
    if (busError || !k) return jsonResponse({ error: 'ticket-not-found' }, { status: 404 })
    if (k.user_id !== user.id) return jsonResponse({ error: 'not-your-ticket' }, { status: 403 })
    if (k.roundtrip_id) return jsonResponse({ status: 'roundtrip-only', roundtripId: k.roundtrip_id })
    if (k.is_simulated) return jsonResponse({ status: 'simulation-only' })
    if (k.payment_method !== 'online') return jsonResponse({ status: 'operator-collects' })
    if (k.payment_status !== 'unpaid') return jsonResponse({ status: k.payment_status })
    if (k.status !== 'held' || (k.hold_until && Date.parse(k.hold_until) < Date.now())) return jsonResponse({ status: 'expired' })
    // The simulator only knows room bookings; a ticket is never shown a fake QR.
    if (mock) return jsonResponse({ status: 'mock-unsupported' })
    const {data:receipts,error:receiptError}=await admin.from('payment_transactions').select('amount').eq('bus_ticket_id',k.id).eq('provider','sepay').eq('outcome','underpaid')
    if(receiptError)return jsonResponse({error:'payment-balance-unavailable'},{status:503})
    const balance=busTransferBalance(Number(k.total_price),k.transfer_total,receipts??[]),{amount}=balance
    if(amount===0)return jsonResponse({status:'payment-review'})
    return jsonResponse({
      status: 'ok',
      ...balance,
      content: k.payment_code,
      bank: config!.bank,
      accountNumber: config!.accountNumber,
      accountName: config!.accountName,
      qrUrl: sepayQrUrl({ bank: config!.bank, accountNumber: config!.accountNumber, amount, content: k.payment_code }),
      holdUntil: k.hold_until,
    })
  }

  if(body.flightDemoId){
    const {data:k,error}=await admin.from('flight_demo_bookings').select('id,user_id,payment_mode,status,payment_status,payment_code,total_price,transfer_total,bank_received,refund_status,hold_until').eq('id',String(body.flightDemoId)).maybeSingle()
    if(error||!k)return jsonResponse({error:'ticket-not-found'},{status:404})
    if(k.user_id!==user.id)return jsonResponse({error:'not-your-ticket'},{status:403})
    if(k.payment_mode!=='bank_demo')return jsonResponse({status:'simulation-only'})
    if(k.payment_status==='paid')return jsonResponse({status:'paid'})
    if(k.status!=='held'||!k.hold_until||Date.parse(k.hold_until)<=Date.now())return jsonResponse({status:'expired'})
    if(mock)return jsonResponse({status:'mock-unsupported'})
    const balance=busTransferBalance(Number(k.total_price),k.transfer_total,Number(k.bank_received))
    if(balance.amount===0)return jsonResponse({status:'payment-review'})
    return jsonResponse({status:'ok',...balance,content:k.payment_code,bank:config!.bank,accountNumber:config!.accountNumber,accountName:config!.accountName,
      qrUrl:sepayQrUrl({bank:config!.bank,accountNumber:config!.accountNumber,amount:balance.amount,content:k.payment_code})})
  }
  const bookingId = String(body.bookingId ?? '')
  if (!bookingId) return jsonResponse({ error: 'missing-booking' }, { status: 400 })

  const { data: booking, error } = await admin
    .from('bookings')
    .select('id, user_id, total_price, transfer_total, payment_status, payment_method, payment_code, payment_txn_ref, paid_at, hotel_name, room_name, check_in, check_out, nights, guests, created_at, cancel_reason')
    .eq('id', bookingId)
    .maybeSingle()
  if (error || !booking) return jsonResponse({ error: 'booking-not-found' }, { status: 404 })
  if (booking.user_id !== user.id) return jsonResponse({ error: 'not-your-booking' }, { status: 403 })

  const summary = {
    id: booking.id,
    catalogueAmount:Number(booking.total_price),transferTotal:booking.transfer_total,
    hotelName: booking.hotel_name,
    roomName: booking.room_name,
    checkIn: booking.check_in,
    checkOut: booking.check_out,
    nights: booking.nights,
    guests: booking.guests,
    paidAt: booking.paid_at,
    // An unpaid booking holds its room for 30 minutes (expire_unpaid_bookings).
    holdUntil: new Date(Date.parse(booking.created_at) + 30 * 60 * 1000).toISOString(),
    cancelReason: booking.cancel_reason,
    mock: booking.payment_txn_ref === 'DEMO',
    payAtProperty: booking.payment_method === 'at_property',
  }
  // Paid at the hotel on arrival: FoodTrip shows no QR and takes no transfer.
  if (booking.payment_method === 'at_property') return jsonResponse({ status: booking.payment_status === 'pending' ? 'pay-at-property' : booking.payment_status, booking: summary })
  if (booking.payment_status !== 'pending') return jsonResponse({ status: booking.payment_status, booking: summary })

  const {data:receipts,error:receiptError}=await admin.from('payment_transactions').select('amount').eq('booking_id',booking.id).eq('provider','sepay').eq('outcome','underpaid')
  if(receiptError)return jsonResponse({error:'payment-balance-unavailable'},{status:503})
  const balance=busTransferBalance(Number(booking.total_price),booking.transfer_total,receipts??[]),{amount}=balance
  if(amount===0)return jsonResponse({status:'payment-review',booking:summary})
  // Explicit mock mode never returns real bank details or a scannable QR.
  if (mock) return jsonResponse({status:'ok',mock:true,...balance,content:booking.payment_code,booking:summary})
  return jsonResponse({
    status: 'ok',
    ...balance,
    content: booking.payment_code,
    bank: config!.bank,
    accountNumber: config!.accountNumber,
    accountName: config!.accountName,
    qrUrl: sepayQrUrl({ bank: config!.bank, accountNumber: config!.accountNumber, amount, content: booking.payment_code }),
    booking: summary,
  })
})
