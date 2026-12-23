export function busPairProblem(out,back,people=1){
 if(!out||!back)return 'choose-both'
 if(!out.payment?.online||!back.payment?.online)return 'online-required'
 if(Boolean(out.operator?.is_simulated)!==Boolean(back.operator?.is_simulated))return 'mode-mismatch'
 if(!(Date.parse(back.departs_at)>Date.parse(out.arrives_at)))return 'return-too-early'
 if(out.seats_left<people||back.seats_left<people)return 'not-enough-seats'
 return null
}
export function busPairMessage(problem,lang='vi'){
 const messages={
  'online-required':['Chuyến này chưa hỗ trợ thanh toán QR cho vé khứ hồi. Hãy chọn chuyến khác hoặc tìm vé một chiều.','This departure does not support round-trip QR payment. Choose another departure or search one way.'],
  'mode-mismatch':['Hai lượt phải cùng chế độ thanh toán. Hãy chọn một chuyến về tương thích.','Both legs must use the same payment mode. Choose a compatible return.'],
  'return-too-early':['Chuyến về khởi hành trước khi lượt đi đến nơi. Chọn giờ về muộn hơn hoặc đổi ngày về.','The return leaves before outbound arrival. Choose a later departure or return date.'],
  'not-enough-seats':['Chuyến đã chọn không còn đủ ghế cho nhóm. Hãy chọn chuyến khác.','The selected departure no longer has enough seats. Choose another one.'],
  'choose-both':['Chọn chuyến đi, sau đó chọn chuyến về để tiếp tục chọn ghế.','Choose outbound, then return, to continue to seat selection.'],
 }
 return messages[problem]?.[lang==='vi'?0:1]??''
}
