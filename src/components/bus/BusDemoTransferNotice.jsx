import {busMoney} from '../../lib/bus.js'

export default function BusDemoTransferNotice({ticket,lang='vi'}){
  if(ticket.transfer_total==null)return null
  return <aside role="note" className="my-5 rounded-2xl border border-lantern/40 bg-lantern/10 p-4 text-sm leading-relaxed">
    <p className="font-bold">{lang==='vi'?"Thanh toán thử nhà xe mô phỏng":"simulated bus test payment"}</p>
    <p>{lang==='vi'?`Giá minh hoạ ${busMoney(ticket.total_price)}. Mức thanh toán thử cho toàn bộ đơn chỉ ${busMoney(ticket.transfer_total)} (1/1.000, làm tròn lên theo từng vé). Không chuyển số tiền giá minh hoạ.`:`Illustrative fare ${busMoney(ticket.total_price)}. The test payment for this order is only ${busMoney(ticket.transfer_total)} (1/1,000, rounded up per ticket). Do not transfer the illustrative fare.`}</p>
    <p>{lang==='vi'?'Đây vẫn là chuyển khoản tiền thật. Hoàn tiền được tính theo mức thanh toán thử, không theo giá minh hoạ.':'This is still a real bank transfer. Refunds use the test payment amount, not the illustrative fare.'}</p>
  </aside>
}
