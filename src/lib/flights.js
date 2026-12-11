import { supabase, hasSupabase } from './supabaseClient.js'
import { AIRPORTS } from './gettingThere.js'
export const FLIGHT_DEMO_WINDOW_DAYS=365
export const lastDemoFlightDate=()=>new Date(Date.now()+7*3600e3+FLIGHT_DEMO_WINDOW_DAYS*86400e3).toISOString().slice(0,10)

async function rpc(name, args = {}) {
  if (!hasSupabase) throw new Error('no-supabase')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}
export const searchDemoFlights = (from, to, date) => rpc('flight_demo_search', { p_from: from, p_to: to, p_date: date })
export const reserveDemoFlight = ({ out, back, names, phone, key, total }) => rpc('flight_demo_reserve', { p_out: out, p_back: back || null, p_names: names, p_phone: phone, p_key: key, p_total: total })
export const getDemoFlightTicket = id => rpc('flight_demo_ticket', { p_ticket: id })
export const myDemoFlightTickets = () => rpc('flight_demo_my_tickets')
export const confirmDemoFlight = id => rpc('flight_demo_confirm', { p_ticket: id })
export const cancelDemoFlight = id => rpc('flight_demo_cancel', { p_ticket: id })
export const airportName = (iata, lang = 'vi') => AIRPORTS.find(a => a.iata === iata)?.name[lang] || iata
export const flightDate = (date, lang = 'vi') => new Date(date).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh' })
export const flightTime = (date, lang = 'vi') => new Date(date).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })
export const flightMoney = amount => `${Number(amount).toLocaleString('vi-VN')}₫`
export function flightError(error, lang = 'vi') {
  const messages = {
    'invalid-airports': ['Chọn hai sân bay khác nhau.', 'Choose two different airports.'],
    'invalid-flight-date': ['Chọn ngày bay từ hôm nay đến 365 ngày tới.', 'Choose a date within the next 365 days.'],
    'flight-unavailable': ['Chuyến bay Demo không còn phù hợp. Hãy tìm lại.', 'This Demo flight is unavailable. Search again.'],
    'seat-taken': ['Chuyến bay Demo không còn đủ chỗ. Hãy chọn chuyến khác.', 'Not enough Demo seats remain. Choose another flight.'],
    'price-changed': ['Giá Demo vừa thay đổi. Hãy tìm lại trước khi giữ chỗ.', 'The Demo fare changed. Search again.'],
    'invalid-name': ['Nhập họ tên từ 2 đến 100 ký tự cho từng hành khách.', 'Enter 2–100 characters for each passenger name.'],
    'invalid-phone': ['Số điện thoại cần từ 9 đến 15 chữ số.', 'Enter a phone number with 9–15 digits.'],
    'too-late': ['Vé này không còn đủ điều kiện huỷ.', 'This ticket can no longer be cancelled.'],
    'ticket-not-active': ['Vé không còn hiệu lực.', 'This ticket is no longer active.'],
    'not-your-ticket': ['Bạn không có quyền xem hoặc thay đổi vé này.', 'You cannot access this ticket.'],
  }
  const code = Object.keys(messages).find(k => error?.message?.includes(k))
  return code ? messages[code][lang === 'vi' ? 0 : 1] : lang === 'vi' ? 'Chưa kết nối được dịch vụ vé máy bay Demo. Hãy thử lại.' : 'Could not connect to Demo flights. Please retry.'
}
