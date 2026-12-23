import {announceBookingChange} from './bookingChanges.js'
import {supabase} from './supabaseClient.js'
const writes=new Set(['trip_order_checkout','trip_order_prepare','trip_order_cancel','trip_order_cancel_checked','trip_order_refund_account','admin_trip_order_refund'])
export async function tripOrderRpc(name,args={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000)
 try{
  const {data,error}=await supabase.rpc(name,args).abortSignal(controller.signal)
  if(error)throw error
  if(writes.has(name))announceBookingChange()
  return data
 }finally{clearTimeout(timer)}
}
export function tripOrderError(error,lang='vi'){
 const text=error?.message??''
 const entries=[
  [/trip-order-changed|quote-changed|refund-changed/,'Trạng thái hoặc số tiền đã thay đổi. Hãy cập nhật đơn và kiểm tra lại trước khi xác nhận.','The order or amount changed. Refresh and review before confirming.'],
  [/cancel-services-separately/,'Đơn đã thanh toán. Hãy mở từng dịch vụ để xem điều kiện huỷ và khoản hoàn.','The order is paid. Open each service to review its cancellation and refund policy.'],
  [/not-your-order/,'Bạn không có quyền xem đơn này. Kiểm tra lại tài khoản đang đăng nhập.','This order belongs to another account. Check your signed-in account.'],
  [/price-changed/,'Giá đã thay đổi. Hãy quay lại dịch vụ để chọn giá mới.','The fare changed. Return to the service to select the new price.'],
  [/seat-taken|sold-out|unavailable|not-bookable|invalid-seats/,'Có dịch vụ hoặc ghế không còn mở bán. Kiểm tra lại lựa chọn và trạng thái thanh toán trong đơn.','A service or seat is unavailable. Recheck your selections and payment status.'],
  [/not-confirmed/,'Đang chờ nhà tour xác nhận. Chưa cần chuyển khoản.','Waiting for the tour operator. No transfer is needed yet.'],
  [/online-required|bank-required/,'Dịch vụ này chưa hỗ trợ thanh toán chung qua ngân hàng.','This service does not support combined bank payment.'],
  [/request-key-conflict/,'Yêu cầu trước đã được ghi nhận. Kiểm tra đơn đó trước khi thay đổi lựa chọn.','An earlier request was recorded. Check that order before changing selections.'],
  [/invalid-contact/,'Kiểm tra lại họ tên và số điện thoại liên hệ.','Check the contact name and phone number.'],
 ]
 const entry=entries.find(([pattern])=>pattern.test(text))
 return entry?entry[lang==='vi'?1:2]:lang==='vi'?'Chưa nhận được kết quả chắc chắn. Kiểm tra lại cùng yêu cầu hoặc cập nhật đơn để tránh tạo trùng.':'The result is uncertain. Recover the same request or refresh the order to avoid duplicates.'
}
export const tripMoney=n=>Number(n??0).toLocaleString('vi-VN')+'đ'
export function tripDate(value,lang='vi'){const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleString(lang==='vi'?'vi-VN':'en-GB',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}
