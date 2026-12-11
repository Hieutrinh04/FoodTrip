import { supabase, hasSupabase } from './supabaseClient.js'
import { announceBookingChange } from './bookingChanges.js'

const bookingWrites=new Set(['bus_reserve','bus_reserve_roundtrip','bus_confirm_simulated_payment','bus_confirm_simulated_roundtrip','bus_cancel_ticket_checked','bus_cancel_roundtrip_checked','bus_set_refund_account','bus_roundtrip_refund_account','bus_mark_ticket','bus_set_trip','admin_complete_bus_refund_checked','admin_complete_bus_roundtrip_refund_checked'])

// Bus tickets sold by FoodTrip's partner operators
// (supabase/migrations/20261210090000_bus_tickets.sql).

async function rpc(name, args = {}) {
  if (!hasSupabase) throw new Error('no-supabase')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  if(bookingWrites.has(name)||(name==='bus_roundtrip_for_request'&&data))announceBookingChange()
  return data
}

// Travellers
export const searchBusTrips = (from, to, date) => rpc('bus_search', { p_from: from, p_to: to, p_date: date })
export const busRoutePairs = () => rpc('bus_route_pairs')
export const busTripDetail = (trip) => rpc('bus_trip_detail', { p_trip: trip })
export const reserveBusSeats = ({ trip, seats, name, phone, method, key, total }) =>
  rpc('bus_reserve', { p_trip: trip, p_seats: seats, p_name: name, p_phone: phone, p_method: method, p_key: key, p_expected_total: total })
export const getBusTicket = (id) => rpc('bus_ticket', { p_ticket: id })
export const confirmSimulatedBusPayment = (id) => rpc('bus_confirm_simulated_payment', { p_ticket: id })
export const myBusTickets = () => rpc('bus_my_tickets')
export const myBusRoundtrips = () => rpc('bus_my_roundtrips')
export const busRoundtripForRequest = key => rpc('bus_roundtrip_for_request', { p_key:key })
export const getBusRoundtrip = id => rpc('bus_roundtrip_ticket', { p_order: id })
export const reserveBusRoundtrip = ({ out, back, outSeats, backSeats, name, phone, key, outTotal, backTotal }) => rpc('bus_reserve_roundtrip', { p_out: out, p_back: back, p_out_seats: outSeats, p_back_seats: backSeats, p_name: name, p_phone: phone, p_key: key, p_out_total: outTotal, p_back_total: backTotal })
export const confirmSimulatedRoundtrip = id => rpc('bus_confirm_simulated_roundtrip', { p_order: id })
export const busRoundtripQuote = id => rpc('bus_roundtrip_refund_quote', { p_order: id })
export const cancelBusRoundtrip = (id, { reason, bank, account, holder }, token) => rpc('bus_cancel_roundtrip_checked', { p_order: id, p_quote_token:token, p_reason: reason || null, p_bank: bank || null, p_account: account || null, p_holder: holder || null })
export const setBusRoundtripRefundAccount = (id, { bank, account, holder }) => rpc('bus_roundtrip_refund_account', { p_order: id, p_bank: bank, p_account: account, p_holder: holder })
export async function getBusRoundtripPayment(id) {
  const { data, error } = await supabase.functions.invoke('sepay-create-payment', { body: { busRoundtripId: id } })
  if (error) throw new Error(error.context?.status === 403 ? 'not-your-ticket' : 'failed')
  return data
}
export const busRefundQuote = (id) => rpc('bus_refund_quote', { p_ticket: id })
export const cancelBusTicket = (id, { reason, bank, account, holder }, token) =>
  rpc('bus_cancel_ticket_checked', { p_ticket: id, p_reason: reason || null, p_bank: bank || null, p_account: account || null, p_holder: holder || null, p_quote_token:token })
export const setBusRefundAccount = (id, { bank, account, holder }) => rpc('bus_set_refund_account', { p_ticket: id, p_bank: bank, p_account: account, p_holder: holder })

/** The QR and transfer details for a held ticket, or its status once it is not waiting. */
export async function getBusPayment(ticketId) {
  const { data, error } = await supabase.functions.invoke('sepay-create-payment', { body: { busTicketId: ticketId } })
  if (error) {
    const status = error.context?.status
    throw new Error(status === 401 ? 'auth-required' : status === 403 ? 'not-your-ticket' : status === 404 ? 'not-found' : 'failed')
  }
  return data
}

// Operators
export const submitBusApplication = (id, fields) => rpc('bus_submit_application', { p_operator: id ?? null, p: fields })
export const getBusApplication = (id) => rpc('bus_partner_application', { p_operator: id })
export const busOperatorDirectory = () => rpc('bus_operator_directory')
export const publicBusOperator = (id) => rpc('bus_operator_profile', { p_operator: id })
export const applyBusOperator = (f) => rpc('bus_apply', { p_name: f.name, p_phone: f.phone, p_address: f.address, p_license: f.license || null, p_description: f.description || '' })
export const myBusOperators = () => rpc('bus_my_operators')
export const busOperatorOverview = (op) => rpc('bus_operator_overview', { p_operator: op })
export const saveBusVehicle = (op, id, { name, kind, layout, active = true }) =>
  rpc('bus_save_vehicle', { p_operator: op, p_vehicle: id ?? null, p_name: name, p_kind: kind, p_layout: layout, p_active: active })
export const saveBusRoute = (op, id, fields) => rpc('bus_save_route', { p_operator: op, p_route: id ?? null, p: fields })
export const scheduleBusTrips = ({ route, vehicle, start, end, times, price }) =>
  rpc('bus_schedule_trips', { p_route: route, p_vehicle: vehicle, p_start: start, p_end: end, p_times: times, p_price: price })
export const setBusTrip = (trip, status, price = null) => rpc('bus_set_trip', { p_trip: trip, p_status: status, p_price: price })
export const busTripManifest = (trip) => rpc('bus_trip_manifest', { p_trip: trip })
export const markBusTicket = (ticket, status) => rpc('bus_mark_ticket', { p_ticket: ticket, p_status: status })
export const setBusPaymentOptions = (op, { online, direct }) => rpc('bus_set_payment_options', { p_operator: op, p_online: online, p_direct: direct })
export const setBusPayout = (op, { bank, account, holder }) => rpc('bus_set_payout', { p_operator: op, p_bank: bank, p_account: account, p_holder: holder })
export const busStatement = (op) => rpc('bus_operator_statement', { p_operator: op })
export const busTeam = (op) => rpc('bus_team', { p_operator: op })
export const setBusStaff = (op, email, add) => rpc('bus_set_staff', { p_operator: op, p_email: email, p_add: add })

// Admin
export const adminBusOperators = (status = null) => rpc('admin_list_bus_operators', { p_status: status })
export const refreshSimulatedBuses = () => rpc('admin_refresh_simulated_buses')
export const adminSetBusOperator = (id, status, note = '', commission = null) => rpc('admin_set_bus_operator', { p_operator: id, p_status: status, p_note: note, p_commission: commission })
export const adminBusSettlementCandidates = () => rpc('admin_bus_settlement_candidates')
export const adminCreateBusSettlement = (op, until) => rpc('admin_create_bus_settlement', { p_operator: op, p_until: until })
export const adminMarkBusSettlementPaid = (id, reference) => rpc('admin_mark_bus_settlement_paid', { p_settlement: id, p_reference: reference })
export const adminBusSettlements = () => rpc('admin_bus_settlements')
export const adminBusRefunds = () => rpc('admin_bus_refunds')
export const adminBusRoundtripRefunds = () => rpc('admin_bus_roundtrip_refunds')
export const adminCompleteBusRoundtripRefund = (id, reference, token) => rpc('admin_complete_bus_roundtrip_refund_checked', { p_order: id, p_reference: reference, p_refund_token:token })
export const adminCompleteBusRefund = (id, reference, token) => rpc('admin_complete_bus_refund_checked', { p_ticket: id, p_reference: reference, p_refund_token:token })

export const TICKET_STATUS = {
  held: { vi: 'Đang giữ ghế, chờ thanh toán', en: 'Held, awaiting payment' },
  confirmed: { vi: 'Đã xác nhận', en: 'Confirmed' },
  boarded: { vi: 'Đã lên xe', en: 'Boarded' },
  no_show: { vi: 'Không lên xe', en: 'No-show' },
  cancelled: { vi: 'Đã huỷ', en: 'Cancelled' },
  expired: { vi: 'Hết thời gian giữ ghế', en: 'Hold expired' },
  partial: { vi: 'Một lượt đã thay đổi', en: 'One leg changed' },
}

const ERRORS = {
  'payment-in-progress': ['Vé đã nhận một phần tiền chuyển khoản. Hãy hoàn tất thanh toán hoặc liên hệ FoodTrip đối chiếu khoản tiền trước khi huỷ.', 'A partial transfer was received. Complete payment or contact FoodTrip to reconcile the funds before cancelling.'],
  'quote-changed': ['Điều kiện huỷ hoặc số tiền hoàn vừa thay đổi. Kiểm tra thông tin mới rồi xác nhận lại.', 'Cancellation conditions or refund changed. Review the updated quote and confirm again.'],
  'refund-changed': ['Khoản hoàn hoặc tài khoản nhận vừa thay đổi. Đã tải lại dữ liệu; hãy đối chiếu trước khi xác nhận.', 'The refund or receiving account changed. Review the refreshed details before confirming.'],
  'invalid-roundtrip': ['Chuyến về phải đúng chiều ngược lại và khởi hành sau khi chuyến đi đến nơi.', 'Choose a return in the opposite direction after the outbound arrival.'],
  'roundtrip-payment-unavailable': ['Chọn hai chuyến cùng hỗ trợ thanh toán QR; không ghép chuyến thật với chuyến giả lập.', 'Both departures must support QR payment; real and simulated trips cannot be combined.'],
  'roundtrip-required': ['Vé này thuộc đơn khứ hồi. Hãy thanh toán hoặc huỷ từ đơn chung.', 'This ticket belongs to a round-trip order. Pay or cancel from the combined order.'],
  'read-timeout': ['Kết nối phản hồi quá lâu. Hãy thử lại.', 'The connection took too long. Please retry.'],
  'application-consent-required': ['Vui lòng xác nhận đồng ý gửi hồ sơ hợp tác.', 'Please confirm your partnership application consent.'],
  'invalid-application': ['Kiểm tra lại tên đơn vị, địa chỉ và khu vực hoạt động.', 'Check the business name, address and service area.'],
  'invalid-contact-email': ['Nhập email liên hệ hợp lệ.', 'Enter a valid contact email.'],
  'invalid-fleet-size': ['Số xe dự kiến từ 1 đến 10.000.', 'Expected fleet size must be between 1 and 10,000.'],
  'application-not-editable': ['Hồ sơ này đã được duyệt hoặc tạm khoá. Không thể gửi lại.', 'This application is approved or suspended and cannot be resubmitted.'],
  'operator-unavailable': ['Nhà xe này chưa hoạt động trên FoodTrip.', 'This operator is not available on FoodTrip.'],
  'hold-expired': ['Đã hết thời gian giữ ghế. Hãy chọn lại ghế.', 'The seat hold has expired. Pick your seats again.'],
  'not-simulated-ticket': ['Vé này không hỗ trợ thanh toán giả lập.', 'This ticket does not support simulated payment.'],
  'seat-taken': ['Có ghế vừa được người khác giữ. Hãy chọn ghế khác.', 'Someone just took one of those seats. Pick another.'],
  'trip-unavailable': ['Chuyến này không còn mở bán.', 'This departure is no longer on sale.'],
  'price-changed': ['Giá vé vừa thay đổi. Hãy tải lại.', 'The fare changed. Reload and try again.'],
  'invalid-seats': ['Chọn từ 1 đến 10 ghế còn trống.', 'Pick 1 to 10 free seats.'],
  'invalid-phone': ['Số điện thoại cần từ 9 đến 15 chữ số.', 'The phone number needs 9 to 15 digits.'],
  'invalid-name': ['Nhập tên hành khách.', 'Enter the passenger name.'],
  'payment-method-unavailable': ['Nhà xe không nhận cách thanh toán này.', 'The operator does not take that way of paying.'],
  'login-required': ['Đăng nhập để đặt vé.', 'Log in to book.'],
  'too-late': ['Xe đã chạy hoặc vé không còn huỷ được.', 'The coach has left or the ticket can no longer be cancelled.'],
  'refund-account-required': ['Nhập ngân hàng, số tài khoản và tên chủ tài khoản để nhận hoàn tiền.', 'Enter the bank, account number and holder for the refund.'],
  'application-pending': ['Bạn đã có một hồ sơ đang chờ duyệt.', 'You already have an application waiting.'],
  'invalid-layout': ['Sơ đồ ghế chưa hợp lệ: cần 1 đến 80 ghế, mỗi ô một ghế.', 'The seat map is not valid: 1 to 80 seats, one per cell.'],
  'invalid-dates': ['Khoảng ngày không hợp lệ (tối đa 62 ngày, từ hôm nay).', 'Invalid dates (up to 62 days, from today).'],
  'invalid-times': ['Giờ chạy dạng HH:MM, tối đa 24 giờ mỗi ngày.', 'Departure times as HH:MM, up to 24 a day.'],
  'vehicle-unavailable': ['Chọn một xe đang hoạt động.', 'Choose an active coach.'],
  'trip-has-tickets': ['Chuyến đã có khách nên không đổi giá được.', 'The trip has passengers, so its fare cannot change.'],
  'trip-cancelled': ['Chuyến đã huỷ.', 'The trip is cancelled.'],
  'too-early': ['Chỉ đánh dấu lên xe trong 3 giờ trước giờ chạy.', 'Check passengers in within 3 hours of departure.'],
  'ticket-not-active': ['Vé không còn hiệu lực.', 'The ticket is no longer active.'],
  'payment-option-required': ['Cần bật ít nhất một cách thanh toán.', 'Keep at least one way to pay.'],
  'invalid-payout': ['Nhập ngân hàng, số tài khoản (6 đến 20 chữ số) và chủ tài khoản.', 'Enter the bank, account number (6 to 20 digits) and holder.'],
  'account-not-found': ['Không có tài khoản FoodTrip với email này.', 'No FoodTrip account has that email.'],
  'owners-only': ['Chỉ chủ nhà xe làm được việc này.', 'Only the operator owner can do this.'],
  'not-your-operator': ['Bạn không quản lý nhà xe này.', 'You do not manage this operator.'],
  'nothing-to-settle': ['Không còn vé nào để đối soát.', 'Nothing left to settle.'],
  PGRST202: ['Tính năng vé xe chưa được bật trên máy chủ.', 'Bus tickets are not switched on on the server yet.'],
}

/** A traveller-facing message for an error from any of the calls above. */
export function busError(error, lang = 'vi') {
  const text = `${error?.message ?? ''} ${error?.code ?? ''}`
  const key = Object.keys(ERRORS).find((k) => text.includes(k))
  return key ? ERRORS[key][lang === 'vi' ? 0 : 1] : (lang === 'vi' ? 'Có lỗi xảy ra, thử lại sau.' : 'Something went wrong. Try again later.')
}

export const busMoney = (n) => `${Number(n ?? 0).toLocaleString('vi-VN')}đ`
export const busTime = (iso, lang = 'vi') => new Date(iso).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })
export const busDate = (iso, lang = 'vi') => new Date(iso).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short', day: 'numeric', month: 'numeric' })
export const busDuration = (minutes, lang = 'vi') => {
  const h = Math.floor(minutes / 60), m = minutes % 60
  return lang === 'vi' ? `${h ? `${h} giờ` : ''}${h && m ? ' ' : ''}${m ? `${m} phút` : ''}` : `${h ? `${h}h` : ''}${m ? ` ${m}m` : ''}`.trim()
}
