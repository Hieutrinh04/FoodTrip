const labels={requested:['Chờ xác nhận','Awaiting confirmation'],awaiting:['Chờ khách sạn xác nhận','Awaiting property confirmation'],held:['Đang giữ chỗ','Held'],confirmed:['Đã xác nhận','Confirmed'],checked_in:['Đang lưu trú','Checked in'],in_house:['Đang lưu trú','Checked in'],checked_out:['Đã trả phòng','Checked out'],completed:['Đã hoàn thành','Completed'],boarded:['Đã lên xe','Boarded'],no_show:['Không sử dụng dịch vụ','No show'],expired:['Đã hết hạn','Expired'],cancelled:['Đã huỷ','Cancelled'],rejected:['Đối tác từ chối','Partner declined'],guest_cancelled:['Khách đã huỷ','Cancelled by guest'],unpaid:['Chưa thanh toán','Unpaid'],pending:['Đang chờ','Pending'],paid:['Đã thanh toán','Paid'],failed:['Thanh toán lỗi','Payment failed'],refunded:['Đã hoàn tiền','Refunded'],refund_pending:['Chờ hoàn tiền','Refund pending'],none:['Chưa có khoản hoàn','No refund']}
export function tripServiceLabel(status,lang='vi'){return labels[status]?.[lang==='vi'?0:1]??(lang==='vi'?'Đang cập nhật':'Updating')}
export function tripHoldLeft(order,now,observedAt){
 const until=Date.parse(order?.hold_until),server=Date.parse(order?.server_now)
 if(!Number.isFinite(until))return 0
 const current=Number.isFinite(server)?server+Math.max(0,now-observedAt):now
 return Math.max(0,Math.floor((until-current)/1000))
}

export function tripOrderLabel(order,lang='vi'){
 const t=(vi,en)=>lang==='vi'?vi:en
 const {state,items=[],summary={}}=order
 if(state==='awaiting_confirmation'){
  const tours=items.filter(i=>i.kind==='tour')
  return tours.length&&tours.every(i=>i.service?.status==='confirmed')
   ? t('Tour đã xác nhận','Tours confirmed')
   : t('Chờ nhà tour xác nhận','Waiting for tour confirmation')
 }
 if(state==='pending')return t('Chờ thanh toán chung','Awaiting combined payment')
 if(state==='needs_changes')return t('Có dịch vụ không được xác nhận','Service unavailable')
 const label=state==='expired'?t('Hết thời gian giữ chỗ','Hold expired')
  :state==='paid'&&Number(order.transfer_total)===0?t('Đã xác nhận vé mô phỏng','Simulated tickets confirmed')
  :tripServiceLabel(state,lang)
 const parts=[label]
 if(state==='paid'&&summary.cancelled_services>0){
  const all=summary.cancelled_services===summary.services
  if(all&&Number(order.transfer_total)===0)return t('Đã huỷ vé mô phỏng','Simulated tickets cancelled')
  parts.push(all?t('Đã huỷ toàn bộ','All services cancelled'):t('Đã huỷ một phần','Partially cancelled'))
 }
 if(summary.refund_pending>0)parts.push(t('Chờ hoàn tiền','Refund pending'))
 else if(summary.refunded>0)parts.push(t('Đã ghi nhận hoàn tiền','Refund recorded'))
 return parts.join(' · ')
}
