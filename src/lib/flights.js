import { supabase, hasSupabase } from './supabaseClient.js'
import { AIRPORTS } from './gettingThere.js'
import { announceBookingChange } from './bookingChanges.js'
export const FLIGHT_DEMO_WINDOW_DAYS=365
export const lastDemoFlightDate=()=>new Date(Date.now()+7*3600e3+FLIGHT_DEMO_WINDOW_DAYS*86400e3).toISOString().slice(0,10)

async function rpc(name, args = {}) {
  if (!hasSupabase) throw new Error('no-supabase')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}
function announceFlightChange(value){
  if(value)announceBookingChange()
  return value
}
const flightMutation=async(name,args)=>announceFlightChange(await rpc(name,args))
export const searchDemoFlights = (from, to, date) => rpc('flight_demo_search', { p_from: from, p_to: to, p_date: date })
export const reserveDemoFlight = ({ out, back, names, phone, key, total }) => flightMutation('flight_demo_reserve', { p_out: out, p_back: back || null, p_names: names, p_phone: phone, p_key: key, p_total: total })
export const getDemoFlightSeatmap=id=>rpc('flight_demo_seatmap',{p_flight:id})
export const demoFlightForRequest=key=>flightMutation('flight_demo_for_request',{p_key:key})
export const reserveDemoFlightSeats=({out,back,names,phone,key,total,outSeats,backSeats})=>flightMutation('flight_demo_reserve_seats',{p_out:out,p_back:back||null,p_names:names,p_phone:phone,p_key:key,p_total:total,p_out_seats:outSeats,p_back_seats:back?backSeats:null})
export const flightSeatLabel=seat=>`${Math.floor((seat-1)/6)+1}${'ABCDEF'[(seat-1)%6]}`
export const getDemoFlightTicket = id => rpc('flight_demo_ticket', { p_ticket: id })
export const myDemoFlightTickets = () => rpc('flight_demo_my_tickets')
export const confirmDemoFlight = id => flightMutation('flight_demo_confirm', { p_ticket: id })
export const cancelDemoFlight = id => flightMutation('flight_demo_cancel', { p_ticket: id })
export const cancelDemoFlightChecked=(id,token)=>flightMutation('flight_demo_cancel_checked',{p_ticket:id,p_token:token})
export const demoFlightNotifications=id=>rpc('flight_demo_notifications',{p_ticket:id})
export const cancelBankFlight=(id,token,form)=>flightMutation('flight_demo_cancel_bank',{p_ticket:id,p_token:token,p_bank:form.bank||null,p_account:form.account||null,p_holder:form.holder||null})
export const saveFlightRefundAccount=(id,form)=>flightMutation('flight_demo_refund_account',{p_ticket:id,p_bank:form.bank,p_account:form.account,p_holder:form.holder})
export async function getFlightBankPayment(id){const r=await supabase.functions.invoke('sepay-create-payment',{body:{flightDemoId:id}});if(r.error)throw r.error;return r.data}
export const stampFlightRead=ticket=>({...ticket,client_received_at:Date.now()})
export function flightServerNow(ticket,now=Date.now()){
  const server=Date.parse(ticket?.server_now),received=ticket?.client_received_at
  return Number.isFinite(server)&&Number.isFinite(received)?server+Math.max(0,now-received):now
}
export const airportName = (iata, lang = 'vi') => AIRPORTS.find(a => a.iata === iata)?.name[lang] || iata
export const flightDate = (date, lang = 'vi') => new Date(date).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh' })
export const flightTime = (date, lang = 'vi') => new Date(date).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })
export const flightMoney = amount => `${Number(amount).toLocaleString('vi-VN')}₫`
export function flightError(error, lang = 'vi') {
  const messages = {
    'bank-cancel-required':['Vé này dùng chuyển khoản thật. Hãy huỷ qua biểu mẫu nhận hoàn trên vé.','Use the bank refund form to cancel this ticket.'],
    'bank-payment-required':['Chờ ngân hàng ghi nhận tiền chuyển khoản.','Waiting for the bank transfer.'],
    'refund-account-required':['Nhập ngân hàng, số tài khoản và chủ tài khoản nhận hoàn.','Enter the receiving bank, account and holder.'],
    'refund-changed':['Khoản hoàn hoặc tài khoản nhận vừa thay đổi. Hãy tải lại.','Refund details changed. Reload and review.'],
    'invalid-airports': ['Chọn hai sân bay khác nhau.', 'Choose two different airports.'],
    'invalid-flight-date': ['Chọn ngày bay từ hôm nay đến 365 ngày tới.', 'Choose a date within the next 365 days.'],
    'flight-unavailable': ["Chuyến bay mô phỏng không còn phù hợp. Hãy tìm lại.", "This simulated flight is unavailable. Search again."],
    'seat-taken': ['Ghế vừa có người giữ. Hãy chọn ghế hoặc chuyến khác.', 'A seat was just taken. Choose another seat or flight.'],
    'invalid-seats': ['Chọn đủ ghế khác nhau cho từng hành khách ở mỗi lượt.', 'Choose one distinct seat per passenger on each leg.'],
    'request-key-conflict': ['Yêu cầu đã được lưu với thông tin khác. Kiểm tra Vé máy bay của tôi trước khi đặt lại.', 'This request was saved with different details. Check My flight tickets before booking again.'],
    'price-changed': ["Giá mô phỏng vừa thay đổi. Hãy tìm lại trước khi giữ chỗ.", "The simulated fare changed. Search again."],
    'invalid-name': ['Nhập họ tên từ 2 đến 100 ký tự cho từng hành khách.', 'Enter 2–100 characters for each passenger name.'],
    'invalid-phone': ['Số điện thoại cần từ 9 đến 15 chữ số.', 'Enter a phone number with 9–15 digits.'],
    'too-late': ['Vé này không còn đủ điều kiện huỷ.', 'This ticket can no longer be cancelled.'],
    'ticket-not-active': ['Vé không còn hiệu lực.', 'This ticket is no longer active.'],
    'flight-booking-changed': ['Vé vừa được cập nhật trên thiết bị khác. Hãy xem trạng thái mới trước khi xác nhận huỷ.', 'This booking changed on another device. Review its latest status before cancelling.'],
    'not-your-ticket': ['Bạn không có quyền xem hoặc thay đổi vé này.', 'You cannot access this ticket.'],
  }
  const code = Object.keys(messages).find(k => error?.message?.includes(k))
  return code ? messages[code][lang === 'vi' ? 0 : 1] : lang === 'vi' ? "Chưa kết nối được dịch vụ vé máy bay. Hãy thử lại." : "Could not connect to Flights. Please retry."
}
