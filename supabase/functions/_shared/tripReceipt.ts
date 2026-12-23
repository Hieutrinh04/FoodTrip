export type TripReceipt = {
  order_id: string
  paid_at: string
  amount: number
  items: {kind: 'bus'|'tour'|'flight'|'hotel'; name: string|null; amount: number}[]
}

export function tripReceiptMessage(receipt: TripReceipt) {
  const labels = {bus:'Vé xe', flight:'Vé máy bay', hotel:'Khách sạn', tour:'Tour'}
  const money = (amount: number) => amount.toLocaleString('vi-VN') + 'đ'
  const paid = new Date(receipt.paid_at).toLocaleString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh', hour12:false})
  const lines = receipt.items.map((item, index) => {
    const name = item.name?.replace(/\s+/g,' ').trim()
    return `${index+1}. ${labels[item.kind]}${name ? ' · '+name : ''} — ${money(item.amount)}`
  })
  return {
    title: 'FoodTrip · Biên nhận thanh toán ' + money(receipt.amount),
    link: '/checkout/order/' + receipt.order_id,
    body: [
      'Mã đơn ' + receipt.order_id,
      'Thanh toán lúc ' + paid + ' (giờ Việt Nam)',
      '', ...lines, '', 'Tổng đã thanh toán cho đơn ' + money(receipt.amount),
      '', 'Biên nhận ghi nhận khoản thanh toán ban đầu. Xem đơn để kiểm tra xác nhận của đối tác và các khoản hoàn tiền sau đó.',
      ...(receipt.items.some(i=>i.kind==='flight') ? ['Chuyến bay mô phỏng không có giá trị lên máy bay.'] : []),
      'Đây là biên nhận thanh toán, không thay thế hóa đơn VAT.'
    ].join('\n')
  }
}
